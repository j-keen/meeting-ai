package com.jkeen.meetingai.recorder;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okhttp3.ResponseBody;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

/**
 * Live transcription over the OpenAI Realtime API (transcription intent), the native twin of
 * stt-cloud.js: same session.update, same server VAD, same model.
 *
 * Differences that only a long-running service can afford:
 *  - Every final carries the wall-clock time its speech STARTED (speech_started.audio_start_ms
 *    mapped back through the capture times of the chunks we sent), so a line keeps its real
 *    time however late the page shows it.
 *  - The last 30 s of audio are kept; when a socket drops, everything from the start of the
 *    first unfinished utterance is replayed into the new socket, so a Wi-Fi ↔ LTE switch
 *    loses (almost) nothing.
 *  - Sessions are rotated before the server's max session length, at a quiet moment, with
 *    the old socket kept open until its pending transcripts arrive.
 *  - It never gives up while running: backoff 1-5 s, then every 30 s, and immediately when
 *    the network comes back; 2-5 min when the socket keeps failing although tokens are
 *    minted, and a hold after repeated 429s from the token endpoint. Only a missing server
 *    key / rejected personal key is fatal.
 *
 * Pure Java (OkHttp + org.json) so it runs in JVM tests. All state lives on one thread.
 */
public final class RealtimeTranscriber {
    public interface Listener {
        void onInterim(String text);
        void onFinal(String text, long startedAtWallMs);
        /** connecting | connected | reconnecting | warning */
        void onState(String state, String detail);
        /** no_key | unauthorized: retrying cannot help. */
        void onFatal(String code, String message);
        /** Diagnostics for logcat (session limits etc.). */
        default void onLog(String message) { }
    }

    public static final class Config {
        public String tokenUrl = "https://meeting-ai-seven.vercel.app/api/realtime-token";
        public String personalKey = "";
        public String model = "gpt-4o-mini-transcribe";
        public String language = "ko";
        public String wsUrl = "wss://api.openai.com/v1/realtime?intent=transcription";
        public int silenceMs = 700;
        public long rotateAfterMs = 50 * 60_000L;   // look for a quiet moment after this
        public long maxSessionMs = 60 * 60_000L;    // server limit when session.created omits it
        public long ringMs = 30_000L;
        public long connectTimeoutMs = 20_000L;
    }

    static final int BYTES_PER_MS = 48; // 24 kHz, 16-bit mono
    static final long NONE = Long.MIN_VALUE;
    // Frames stuck in the socket before we call the network stalled. A replay (<= MAX_REPLAY_MS,
    // ~1 MB as base64 JSON) plus new audio (~64 KB/s) must fit with room to drain on a slow
    // uplink; and it must stay above the limit for STALL_TICKS ticks in a row, not just once.
    static final long MAX_QUEUED_BYTES = 6L * 1024 * 1024;
    static final int STALL_TICKS = 3;
    static final long MAX_REPLAY_MS = 15_000L;
    // Reconnect pacing: once the socket keeps failing although tokens are minted fine (e.g. a
    // firewall blocking wss://api.openai.com), slow down so we do not burn the server's per-IP
    // token budget (60 / hour) for everyone behind the same NAT.
    static final int WS_FAILS_BEFORE_SLOW = 5;
    static final long SLOW_RETRY_MS = 2 * 60_000L;
    static final long SLOWEST_RETRY_MS = 5 * 60_000L;
    static final int RATE_LIMITS_BEFORE_HOLD = 3;
    static final long SECRET_REUSE_MS = 60_000L;   // an unused ek_ secret is valid ~10 min
    static final long MIN_TRUSTED_SESSION_MS = 20 * 60_000L; // shorter "expires_at" = the secret's, not the session's
    private static final MediaType JSON = MediaType.get("application/json; charset=utf-8");

    private final Config cfg;
    private final Listener listener;
    private final OkHttpClient http;
    private final ScheduledExecutorService exec;

    private Conn current;
    private Conn connecting;
    private final List<Conn> retiring = new ArrayList<>();
    private final ArrayDeque<Chunk> ring = new ArrayDeque<>();
    private long ringBytes;
    private long replayFromWall = NONE;
    private int attempts;
    private int authFailures;
    private int wsFailStreak;      // minted a secret but the socket never opened, in a row
    private int rateLimitStreak;   // token endpoint said 429, in a row
    private long holdUntil;        // no reconnect before this (rate limited)
    private String spareSecret;    // minted, never used for an open socket
    private long spareSecretAt;
    private int connIds;
    private boolean everConnected;
    private long nextRotationTry;
    private boolean started;
    private boolean stopped;
    private ScheduledFuture<?> reconnectTask;
    private ScheduledFuture<?> tickTask;

    public RealtimeTranscriber(Config cfg, Listener listener) {
        this.cfg = cfg;
        this.listener = listener;
        this.http = new OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(0, TimeUnit.MILLISECONDS)
            .writeTimeout(15, TimeUnit.SECONDS)
            .pingInterval(20, TimeUnit.SECONDS) // a dead socket (network gone) fails within ~20 s
            .build();
        this.exec = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "realtime-stt");
            t.setDaemon(true);
            return t;
        });
    }

    // ===== Public API (any thread) =====

    public void start() {
        post(() -> {
            if (started) return;
            started = true;
            replayFromWall = now() - 1000; // audio captured while the first socket opens is replayed
            connect(false);
            tickTask = exec.scheduleWithFixedDelay(this::tick, 1, 1, TimeUnit.SECONDS);
        });
    }

    /** A 100 ms PCM16 chunk captured at wallMs (its first sample). */
    public void sendAudio(byte[] pcm, long wallMs) {
        post(() -> onAudio(new Chunk(pcm, wallMs)));
    }

    /** The device got a network again: reconnect now instead of waiting for the backoff. */
    public void onNetworkAvailable() {
        post(() -> {
            if (stopped || current != null || connecting != null) return;
            if (now() < holdUntil) return; // rate limited: a new network does not change that
            if (reconnectTask != null) { reconnectTask.cancel(false); reconnectTask = null; }
            attempts = 0;
            connect(false);
        });
    }

    /**
     * Stop: commit a half-spoken utterance, wait up to flushMs for pending transcripts,
     * close everything, then run done (on the transcriber thread).
     */
    public void stop(long flushMs, Runnable done) {
        try {
            exec.execute(() -> {
                if (stopped) { finish(done); return; }
                stopped = true;
                if (reconnectTask != null) { reconnectTask.cancel(false); reconnectTask = null; }
                if (connecting != null) { connecting.cancel(); connecting = null; }
                Conn c = current;
                if (c != null && c.open && c.speaking) c.sendCommit();
                long deadline = now() + flushMs;
                awaitFlush(deadline, done);
            });
        } catch (Exception e) {
            if (done != null) done.run();
        }
    }

    /** Tests: kill the live socket as a network drop would. */
    void simulateDrop() {
        post(() -> { if (current != null && current.ws != null) current.ws.cancel(); });
    }

    private void awaitFlush(long deadline, Runnable done) {
        boolean busy = false;
        if (current != null && current.open && !current.pending.isEmpty()) busy = true;
        for (Conn r : retiring) if (r.open && !r.pending.isEmpty()) busy = true;
        if (busy && now() < deadline) {
            exec.schedule(() -> awaitFlush(deadline, done), 100, TimeUnit.MILLISECONDS);
            return;
        }
        if (current != null) { current.close(); current = null; }
        for (Conn r : retiring) r.close();
        retiring.clear();
        if (tickTask != null) tickTask.cancel(false);
        finish(done);
    }

    private void finish(Runnable done) {
        try { if (done != null) done.run(); } finally {
            exec.shutdown();
            http.dispatcher().executorService().shutdown();
            http.connectionPool().evictAll();
        }
    }

    // ===== Audio =====

    private void onAudio(Chunk chunk) {
        if (stopped) return;
        ring.addLast(chunk);
        ringBytes += chunk.pcm.length;
        while (ringBytes > cfg.ringMs * BYTES_PER_MS && ring.size() > 1) ringBytes -= ring.removeFirst().pcm.length;
        if (current != null && current.open) current.send(chunk);
    }

    // ===== Connection management =====

    private void connect(boolean rotation) {
        if (stopped || connecting != null) return;
        Conn c = new Conn(++connIds, rotation);
        connecting = c;
        if (!rotation) listener.onState(everConnected ? "reconnecting" : "connecting", "");
        fetchSecret(c);
    }

    private void fetchSecret(Conn c) {
        String personal = cfg.personalKey == null ? "" : cfg.personalKey.trim();
        if (!personal.isEmpty()) { openSocket(c, personal); return; }
        if (spareSecret != null && now() - spareSecretAt < SECRET_REUSE_MS) {
            // The last attempt failed at the WebSocket stage: its secret was never used.
            c.minted = true;
            c.secret = spareSecret;
            c.secretAt = spareSecretAt;
            spareSecret = null;
            openSocket(c, c.secret);
            return;
        }
        spareSecret = null;
        JSONObject body = new JSONObject();
        try {
            body.put("model", cfg.model);
            body.put("language", cfg.language);
        } catch (JSONException ignored) { /* constant keys */ }
        Request req = new Request.Builder().url(cfg.tokenUrl).post(RequestBody.create(body.toString(), JSON)).build();
        Call call = http.newCall(req);
        c.tokenCall = call;
        call.enqueue(new Callback() {
            @Override public void onFailure(Call call, IOException e) {
                post(() -> connectFailed(c, "token: " + e.getMessage(), false));
            }

            @Override public void onResponse(Call call, Response response) {
                String text = "";
                try (ResponseBody rb = response.body()) {
                    text = rb != null ? rb.string() : "";
                } catch (IOException ignored) { /* treated as a bad response below */ }
                final int code = response.code();
                final String raw = text;
                post(() -> onTokenResponse(c, code, raw));
            }
        });
    }

    private void onTokenResponse(Conn c, int code, String raw) {
        if (c != connecting) return;
        String value = null;
        String error = "";
        long retryAfterS = 0;
        try {
            JSONObject o = new JSONObject(raw);
            value = o.optString("value", null);
            error = o.optString("error", "");
            retryAfterS = o.optLong("retryAfter", 0);
        } catch (JSONException ignored) { /* html error page etc. */ }
        if (code >= 200 && code < 300 && value != null && !value.isEmpty()) {
            rateLimitStreak = 0;
            c.minted = true;
            c.secret = value;
            c.secretAt = now();
            openSocket(c, value);
            return;
        }
        if (code == 404 || error.toLowerCase(java.util.Locale.ROOT).contains("not configured")) {
            connecting = null;
            listener.onFatal("no_key", error.isEmpty() ? "realtime token not configured" : error);
            return;
        }
        if (code == 429) {
            listener.onState("warning", "rate_limited");
            if (++rateLimitStreak >= RATE_LIMITS_BEFORE_HOLD) {
                // Every further mint would only keep the per-IP counter above the limit.
                long hold = Math.min(60 * 60_000L, Math.max(SLOWEST_RETRY_MS, retryAfterS * 1000L));
                holdUntil = now() + hold;
                listener.onLog("token rate limited " + rateLimitStreak + "x: holding " + (hold / 1000) + " s");
            }
        } else {
            rateLimitStreak = 0;
        }
        connectFailed(c, "token HTTP " + code + (error.isEmpty() ? "" : ": " + error), false);
    }

    private void openSocket(Conn c, String secret) {
        if (c != connecting || stopped) return;
        Request req = new Request.Builder()
            .url(cfg.wsUrl)
            .header("Sec-WebSocket-Protocol", "realtime, openai-insecure-api-key." + secret)
            .build();
        c.ws = http.newWebSocket(req, new WebSocketListener() {
            @Override public void onOpen(WebSocket ws, Response response) { post(() -> onOpened(c)); }
            @Override public void onMessage(WebSocket ws, String text) { post(() -> onMessageFrom(c, text)); }
            @Override public void onClosing(WebSocket ws, int code, String reason) { ws.close(1000, null); }
            @Override public void onClosed(WebSocket ws, int code, String reason) { post(() -> onGone(c, "closed " + code + " " + reason, false)); }
            @Override public void onFailure(WebSocket ws, Throwable t, Response response) {
                boolean auth = response != null && (response.code() == 401 || response.code() == 403);
                post(() -> onGone(c, "failure " + t.getMessage(), auth));
            }
        });
    }

    private void onOpened(Conn c) {
        if (c != connecting || stopped) { c.close(); return; }
        connecting = null;
        c.open = true;
        c.openedAt = now();
        c.expiresAt = c.openedAt + cfg.maxSessionMs;
        attempts = 0;
        authFailures = 0;
        wsFailStreak = 0;
        rateLimitStreak = 0;
        holdUntil = 0;
        spareSecret = null; // the secret is spent on this session
        c.sendRaw(sessionUpdate());
        Conn old = current;
        current = c;
        if (old != null) {
            // Rotation: the old session finishes what it heard; audio goes to the new one now.
            if (old.speaking) old.sendCommit();
            old.retiredAt = now();
            retiring.add(old);
        } else if (replayFromWall != NONE) {
            // A long outage: only the most recent MAX_REPLAY_MS (a slow uplink must not choke
            // on a 30 s burst, which would stall the socket and start the same replay again).
            long from = Math.max(replayFromWall, now() - MAX_REPLAY_MS);
            for (Chunk ch : ring) if (ch.wall + ch.durationMs() > from) c.send(ch);
        }
        replayFromWall = NONE;
        everConnected = true;
        listener.onState("connected", c.rotation ? "rotated" : "");
    }

    private void onGone(Conn c, String why, boolean auth) {
        c.open = false;
        if (c == connecting) { connectFailed(c, why, auth); return; }
        if (c == current) {
            current = null;
            long from = c.replayPoint();
            if (from != NONE) replayFromWall = replayFromWall == NONE ? from : Math.min(replayFromWall, from);
            if (stopped) return;
            listener.onState("reconnecting", why);
            scheduleReconnect();
            return;
        }
        retiring.remove(c);
    }

    private void connectFailed(Conn c, String why, boolean auth) {
        if (c != connecting) return;
        connecting = null;
        c.cancel();
        if (stopped) return;
        if (auth && ++authFailures >= 3) {
            listener.onFatal("unauthorized", why);
            return;
        }
        if (c.minted && c.secret != null) {
            // Token fine, socket not: count it, and keep the unused secret for the next try.
            wsFailStreak++;
            if (!auth) { spareSecret = c.secret; spareSecretAt = c.secretAt; }
        }
        if (c.rotation && current != null) return; // the old session is still fine; tick retries later
        listener.onState("reconnecting", why);
        scheduleReconnect();
    }

    private void scheduleReconnect() {
        if (stopped || reconnectTask != null || connecting != null || current != null) return;
        attempts++;
        long delay = reconnectDelay(attempts, wsFailStreak, holdUntil - now());
        reconnectTask = exec.schedule(() -> {
            reconnectTask = null;
            connect(false);
        }, delay, TimeUnit.MILLISECONDS);
    }

    /** Backoff: 1-5 s, then 30 s; 2-5 min once the socket keeps failing; never inside a hold. */
    static long reconnectDelay(int attempts, int wsFailStreak, long holdLeftMs) {
        long delay = attempts <= 5 ? attempts * 1000L : 30_000L;
        if (wsFailStreak >= WS_FAILS_BEFORE_SLOW * 2) delay = Math.max(delay, SLOWEST_RETRY_MS);
        else if (wsFailStreak >= WS_FAILS_BEFORE_SLOW) delay = Math.max(delay, SLOW_RETRY_MS);
        return Math.max(delay, holdLeftMs);
    }

    private void tick() {
        if (stopped) return;
        long t = now();
        if (connecting != null && t - connecting.startedAt > cfg.connectTimeoutMs) {
            Conn c = connecting;
            connectFailed(c, "connect timeout", false);
        }
        Conn c = current;
        if (c == null) {
            if (connecting == null && reconnectTask == null) scheduleReconnect();
        } else if (c.open) {
            c.stalledTicks = c.ws != null && c.ws.queueSize() > MAX_QUEUED_BYTES ? c.stalledTicks + 1 : 0;
            if (c.stalledTicks >= STALL_TICKS) {
                c.ws.cancel(); // network stalled: frames pile up locally → onFailure → reconnect
            } else if (connecting == null) {
                boolean hardDeadline = t >= c.expiresAt - 90_000L;
                boolean quietRotate = t - c.openedAt >= cfg.rotateAfterMs && !c.speaking && c.pending.isEmpty();
                if ((hardDeadline || quietRotate) && t >= nextRotationTry) {
                    nextRotationTry = t + 30_000L; // a failed rotation is retried, not hammered
                    connect(true);
                }
            }
        }
        for (Iterator<Conn> it = retiring.iterator(); it.hasNext(); ) {
            Conn r = it.next();
            if (!r.open || (r.pending.isEmpty() && !r.speaking) || t - r.retiredAt > 15_000L) {
                r.close();
                it.remove();
            }
        }
    }

    // ===== Server events =====

    private void onMessageFrom(Conn c, String text) {
        JSONObject m;
        try { m = new JSONObject(text); } catch (JSONException e) { return; }
        String type = m.optString("type");
        String item = m.optString("item_id", "");
        switch (type) {
            case "session.created":
            case "session.updated": {
                JSONObject s = m.optJSONObject("session");
                long exp = s != null ? s.optLong("expires_at", 0) : 0;
                long trusted = trustedExpiry(exp, c.openedAt);
                if (!c.expiryLogged) {
                    c.expiryLogged = true;
                    listener.onLog("conn " + c.id + " " + type + " expires_at=" + exp
                        + (exp > 0 ? " (" + ((exp * 1000L - c.openedAt) / 1000) + " s after open)" : "")
                        + (trusted == NONE ? ", using maxSessionMs" : ""));
                }
                if (trusted != NONE) c.expiresAt = trusted;
                break;
            }
            case "input_audio_buffer.speech_started":
                c.speaking = true;
                c.itemStart.put(item, c.timeline.wallAt(m.optLong("audio_start_ms", 0)));
                c.pending.add(item);
                break;
            case "input_audio_buffer.speech_stopped":
                c.speaking = false;
                c.lastEndWall = c.timeline.wallAt(m.optLong("audio_end_ms", 0));
                break;
            case "input_audio_buffer.committed":
                if (!c.itemStart.containsKey(item)) c.itemStart.put(item, c.lastEndWall != NONE ? c.lastEndWall : now());
                c.pending.add(item);
                c.speaking = false;
                break;
            case "conversation.item.input_audio_transcription.delta": {
                StringBuilder sb = c.interim.get(item);
                if (sb == null) { sb = new StringBuilder(); c.interim.put(item, sb); }
                sb.append(m.optString("delta", ""));
                String s = sb.toString().trim();
                if (!s.isEmpty()) listener.onInterim(s);
                break;
            }
            case "conversation.item.input_audio_transcription.completed": {
                StringBuilder sb = c.interim.remove(item);
                String s = m.optString("transcript", "").trim();
                if (s.isEmpty() && sb != null) s = sb.toString().trim();
                Long start = c.itemStart.remove(item);
                c.pending.remove(item);
                if (!s.isEmpty()) listener.onFinal(s, start != null ? start : now());
                break;
            }
            case "conversation.item.input_audio_transcription.failed":
                c.interim.remove(item);
                c.itemStart.remove(item);
                c.pending.remove(item);
                break;
            case "error": {
                JSONObject e = m.optJSONObject("error");
                String code = e != null ? e.optString("code", "") : "";
                if ("input_audio_buffer_commit_empty".equals(code)) break;
                listener.onState("warning", e != null ? e.optString("message", code) : "unknown error");
                break;
            }
            default:
                break;
        }
    }

    private String sessionUpdate() {
        try {
            JSONObject input = new JSONObject()
                .put("format", new JSONObject().put("type", "audio/pcm").put("rate", 24000))
                .put("transcription", new JSONObject().put("model", cfg.model).put("language", cfg.language))
                .put("turn_detection", new JSONObject().put("type", "server_vad").put("silence_duration_ms", cfg.silenceMs));
            JSONObject session = new JSONObject()
                .put("type", "transcription")
                .put("audio", new JSONObject().put("input", input));
            return new JSONObject().put("type", "session.update").put("session", session).toString();
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    /**
     * The session's hard end from session.created/updated expires_at (seconds), or NONE when
     * absent or too close to be the session limit (then it is the client secret's expiry, and
     * the configured maxSessionMs stays in force).
     */
    static long trustedExpiry(long expiresAtSec, long openedAtMs) {
        if (expiresAtSec <= 0) return NONE;
        long ms = expiresAtSec * 1000L;
        return ms - openedAtMs < MIN_TRUSTED_SESSION_MS ? NONE : ms;
    }

    // ===== Helpers =====

    private void post(Runnable r) {
        try { exec.execute(r); } catch (Exception ignored) { /* shut down */ }
    }

    long now() { return System.currentTimeMillis(); }

    static final class Chunk {
        final byte[] pcm;
        final long wall;
        Chunk(byte[] pcm, long wall) { this.pcm = pcm; this.wall = wall; }
        long durationMs() { return pcm.length / BYTES_PER_MS; }
    }

    /** Maps "ms of audio sent on this socket" back to capture wall-clock time. */
    static final class Timeline {
        private long[] offs = new long[1024];
        private long[] walls = new long[1024];
        private int n;
        private long sentMs;

        void add(long durationMs, long wall) {
            if (n == offs.length) {
                offs = java.util.Arrays.copyOf(offs, n * 2);
                walls = java.util.Arrays.copyOf(walls, n * 2);
            }
            offs[n] = sentMs;
            walls[n] = wall;
            n++;
            sentMs += durationMs;
        }

        long firstWall() { return n > 0 ? walls[0] : NONE; }

        long wallAt(long ms) {
            if (n == 0) return System.currentTimeMillis();
            int lo = 0, hi = n - 1;
            while (lo < hi) {
                int mid = (lo + hi + 1) >>> 1;
                if (offs[mid] <= ms) lo = mid; else hi = mid - 1;
            }
            return walls[lo] + Math.max(0, ms - offs[lo]);
        }
    }

    private final class Conn {
        final int id;
        final boolean rotation;
        final long startedAt = now();
        WebSocket ws;
        Call tokenCall;
        boolean minted;          // secret came from the token endpoint
        String secret;
        long secretAt;
        int stalledTicks;
        boolean expiryLogged;
        boolean open;
        long openedAt;
        long expiresAt = Long.MAX_VALUE;
        long retiredAt;
        boolean speaking;
        long lastEndWall = NONE;
        final Timeline timeline = new Timeline();
        final Map<String, Long> itemStart = new HashMap<>();
        final Map<String, StringBuilder> interim = new HashMap<>();
        final Set<String> pending = new HashSet<>();

        Conn(int id, boolean rotation) { this.id = id; this.rotation = rotation; }

        void send(Chunk ch) {
            if (ws == null) return;
            String json = "{\"type\":\"input_audio_buffer.append\",\"audio\":\"" + ByteString.of(ch.pcm).base64() + "\"}";
            if (ws.send(json)) timeline.add(ch.durationMs(), ch.wall);
        }

        void sendRaw(String json) { if (ws != null) ws.send(json); }

        void sendCommit() { sendRaw("{\"type\":\"input_audio_buffer.commit\"}"); }

        /** Where to resume audio after this socket died: the first unfinished utterance. */
        long replayPoint() {
            long from = NONE;
            for (String id : pending) {
                Long w = itemStart.get(id);
                if (w != null && (from == NONE || w < from)) from = w;
            }
            if (from == NONE) from = lastEndWall != NONE ? lastEndWall : timeline.firstWall();
            return from == NONE ? NONE : from - 300;
        }

        void cancel() {
            if (tokenCall != null) tokenCall.cancel();
            if (ws != null) ws.cancel();
            open = false;
        }

        void close() {
            if (ws != null && open) ws.close(1000, "done");
            else if (ws != null) ws.cancel();
            open = false;
        }
    }
}
