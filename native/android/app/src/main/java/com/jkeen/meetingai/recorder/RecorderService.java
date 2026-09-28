package com.jkeen.meetingai.recorder;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

import com.jkeen.meetingai.MainActivity;
import com.jkeen.meetingai.R;

import java.io.File;
import java.io.IOException;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Foreground service (type microphone) that keeps recording + live transcription running with
 * the screen off or another app in front:
 *
 *   AudioRecord 24 kHz mono PCM16, 100 ms chunks ─┬─▶ RealtimeTranscriber (OpenAI Realtime WS)
 *                                                  └─▶ AacEncoder → run-<t>.m4a (fragmented MP4)
 *
 * Finals go to the session's FinalsLog first, then to the page (RecorderHub). One capture
 * run per start; pause on the page = stop here (the session folder stays), resume = start.
 * Must be started while the app is in the foreground (Android 14 while-in-use rule).
 *
 * If the OS kills the process mid-meeting (Samsung "sleeping apps", low memory), the START
 * intent is redelivered (START_REDELIVER_INTENT) and the same session resumes; where Android
 * refuses a background restart of a microphone service, a high-priority "recording stopped"
 * notification tells the owner instead of the meeting silently ending.
 */
public class RecorderService extends Service {
    private static final String TAG = "BgRecorder";
    static final String ACTION_START = "com.jkeen.meetingai.recorder.START";
    static final String ACTION_STOP = "com.jkeen.meetingai.recorder.STOP"; // notification "Stop"
    private static final String CHANNEL_ID = "recording";
    private static final String ALERT_CHANNEL_ID = "recording_alert";
    private static final int NOTIFICATION_ID = 4201;
    private static final int ALERT_NOTIFICATION_ID = 4202;
    static final int SAMPLE_RATE = 24000;
    private static final int CHUNK_BYTES = SAMPLE_RATE * 2 / 10; // 100 ms
    private static final int AAC_BITRATE = 32000;
    private static final long KEEP_SESSIONS_MS = 14L * 24 * 60 * 60 * 1000;

    private static volatile RecorderService instance;

    static RecorderService get() { return instance; }

    /** What the page asked for (intent extras). */
    static final class Params {
        String sessionId;
        String language = "ko";
        String model = "gpt-4o-mini-transcribe";
        String tokenUrl;
        String personalKey = "";
        boolean record = true;
        long elapsedBaseMs;
        long seqFloor;
    }

    private final ExecutorService control = Executors.newSingleThreadExecutor(r -> new Thread(r, "recorder-control"));
    private Handler main;
    private RunStore store;

    // Current session (control thread writes; others read)
    private volatile String sessionId;
    private volatile boolean capturing;
    private volatile String connState = "stopped";
    private volatile long activeRunId = -1;
    private volatile long captureStartedAt;
    private volatile long elapsedBaseMs;
    private volatile FinalsLog finals;
    private Params params;
    private Thread audioThread;
    private volatile RealtimeTranscriber stt;
    private PowerManager.WakeLock wakeLock;
    private ConnectivityManager.NetworkCallback netCallback;
    private final AtomicInteger pendingStarts = new AtomicInteger(); // start intents not yet begun
    private int lastStartId;

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        main = new Handler(Looper.getMainLooper());
        store = new RunStore(new File(getFilesDir(), "bgrec"));
        createChannel();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            lastStartId = startId;
            stopAll(null, "user"); // the page (if any) pauses the meeting when it hears this
            return START_NOT_STICKY;
        }
        // The process was killed while this start was live: the system hands it back.
        boolean redelivered = (flags & START_FLAG_REDELIVERY) != 0;
        if (intent == null || !ACTION_START.equals(intent.getAction())) {
            // Restarted by the system without the page: we have no session to continue.
            if (!capturing) stopSelf();
            return START_NOT_STICKY;
        }
        Params p = new Params();
        p.sessionId = intent.getStringExtra("sessionId");
        p.language = orDefault(intent.getStringExtra("language"), "ko");
        p.model = orDefault(intent.getStringExtra("model"), "gpt-4o-mini-transcribe");
        p.tokenUrl = intent.getStringExtra("tokenUrl");
        p.personalKey = orDefault(intent.getStringExtra("personalKey"), "");
        p.record = intent.getBooleanExtra("record", true);
        p.elapsedBaseMs = intent.getLongExtra("elapsedBaseMs", 0);
        p.seqFloor = intent.getLongExtra("seqFloor", 0);
        if (redelivered) {
            long sentAt = intent.getLongExtra("sentAt", 0);
            if (sentAt > 0) p.elapsedBaseMs += Math.max(0, System.currentTimeMillis() - sentAt);
            Log.w(TAG, "process was killed during session " + p.sessionId + "; resuming");
        }
        try {
            int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0;
            ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(System.currentTimeMillis() - p.elapsedBaseMs, "connecting", false), type);
        } catch (RuntimeException e) {
            // Android 12+/14+: not started from the foreground (ForegroundServiceStartNotAllowed-
            // Exception), or no while-in-use mic access (SecurityException).
            Log.w(TAG, "startForeground refused" + (redelivered ? " on restart" : ""), e);
            if (redelivered) postInterrupted();
            else RecorderHub.state(p.sessionId, "fatal", String.valueOf(e.getMessage()), "fgs_denied");
            if (!capturing) stopSelf();
            return START_NOT_STICKY;
        }
        if (redelivered) cancelInterrupted();
        lastStartId = startId;
        pendingStarts.incrementAndGet();
        control.execute(() -> {
            pendingStarts.decrementAndGet();
            begin(p);
        });
        // Redelivered after a process death until stopSelfResult() retires it (page pause/stop,
        // notification Stop, fatal error).
        return START_REDELIVER_INTENT;
    }

    @Override
    public void onDestroy() {
        capturing = false;
        RealtimeTranscriber s = stt;
        if (s != null) s.stop(0, null);
        stt = null;
        releaseWakeLock();
        unregisterNetwork();
        control.shutdown();
        if (instance == this) instance = null;
        super.onDestroy();
    }

    // ===== Session control (control thread) =====

    private void begin(Params p) {
        if (capturing && p.sessionId != null && p.sessionId.equals(sessionId)) {
            // The page re-attached (reload, or start while already running): just report.
            RecorderHub.state(sessionId, connState, "attached", "");
            return;
        }
        if (capturing) endCapture(3000);

        params = p;
        sessionId = p.sessionId;
        elapsedBaseMs = p.elapsedBaseMs;
        FinalsLog log = new FinalsLog(store.finalsFile(p.sessionId));
        log.ensureSeqAtLeast(p.seqFloor);
        finals = log;
        store.cleanup(KEEP_SESSIONS_MS, p.sessionId, System.currentTimeMillis());

        acquireWakeLock();
        RealtimeTranscriber.Config cfg = new RealtimeTranscriber.Config();
        if (p.tokenUrl != null && !p.tokenUrl.isEmpty()) cfg.tokenUrl = p.tokenUrl;
        cfg.personalKey = p.personalKey;
        cfg.model = p.model;
        cfg.language = p.language;
        final String sid = p.sessionId;
        RealtimeTranscriber t = new RealtimeTranscriber(cfg, new RealtimeTranscriber.Listener() {
            @Override public void onInterim(String text) { RecorderHub.interim(sid, text); }

            @Override public void onFinal(String text, long startedAt) {
                FinalsLog.Entry e = log.append(text, startedAt, System.currentTimeMillis());
                RecorderHub.fin(sid, e);
            }

            @Override public void onState(String state, String detail) {
                if (!"warning".equals(state)) connState = state;
                RecorderHub.state(sid, state, detail, "");
                main.post(RecorderService.this::tickNotificationOnce);
            }

            @Override public void onFatal(String code, String message) {
                RecorderHub.state(sid, "fatal", message, code);
                stopAll(null, code);
            }

            @Override public void onLog(String message) { Log.i(TAG, message); }
        });
        stt = t;
        connState = "connecting";
        capturing = true;
        captureStartedAt = System.currentTimeMillis();
        t.start();
        audioThread = new Thread(() -> captureLoop(t, p), "recorder-capture");
        audioThread.setPriority(Thread.MAX_PRIORITY);
        audioThread.start();
        registerNetwork();
        main.post(this::tickNotificationOnce);
    }

    /** Stop capture, flush transcripts (≤ flushMs), finish the run file. */
    private void endCapture(long flushMs) {
        capturing = false;
        Thread th = audioThread;
        if (th != null) {
            try { th.join(4000); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); }
        }
        audioThread = null;
        RealtimeTranscriber t = stt;
        stt = null;
        if (t != null) {
            CountDownLatch done = new CountDownLatch(1);
            t.stop(flushMs, done::countDown);
            try { done.await(flushMs + 2000, TimeUnit.MILLISECONDS); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); }
        }
        unregisterNetwork();
        releaseWakeLock();
        connState = "stopped";
    }

    /** Page pause/stop, or a fatal error: end the run and leave the foreground. */
    void stopAll(Runnable done) {
        stopAll(done, "");
    }

    /** @param code why, for the page: "" (page asked), "user" (notification), or a fatal code */
    void stopAll(Runnable done, String code) {
        try {
            control.execute(() -> {
                String sid = sessionId;
                boolean was = capturing;
                endCapture(3000);
                // On the main thread, like onStartCommand: a resume that arrived meanwhile keeps
                // the service (and its foreground state) alive.
                main.post(() -> {
                    if (pendingStarts.get() > 0 || capturing) return;
                    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
                    stopSelfResult(lastStartId);
                });
                if (was) RecorderHub.state(sid, "stopped", "", code);
                if (done != null) done.run();
            });
        } catch (RuntimeException e) {
            if (done != null) done.run();
        }
    }

    boolean isCapturing() { return capturing; }
    String getSessionId() { return sessionId; }
    String getConnState() { return connState; }
    long getActiveRunId() { return activeRunId; }
    FinalsLog getFinals() { return finals; }
    RunStore getStore() { return store; }

    // ===== Capture (capture thread) =====

    private void captureLoop(RealtimeTranscriber t, Params p) {
        android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_URGENT_AUDIO);
        byte[] buf = new byte[CHUNK_BYTES];
        AudioRecord rec = null;
        AacEncoder enc = null;
        boolean encoderBroken = !p.record;
        long runId = -1;
        long lastWall = 0;
        long lastLevelAt = 0;
        int micFailures = 0;
        try {
            while (capturing) {
                if (rec == null) {
                    rec = openRecord();
                    if (rec == null) {
                        if (++micFailures == 3) RecorderHub.state(p.sessionId, "warning", "microphone unavailable", "mic");
                        sleep(1000);
                        continue;
                    }
                    micFailures = 0;
                }
                int n = readFully(rec, buf);
                if (n <= 0) {
                    // ERROR_DEAD_OBJECT etc.: the audio server restarted or another app took the mic.
                    releaseRecord(rec);
                    rec = null;
                    sleep(300);
                    continue;
                }
                long now = System.currentTimeMillis();
                long wall = now - n / RealtimeTranscriber.BYTES_PER_MS;
                byte[] chunk = n == buf.length ? buf.clone() : Arrays.copyOf(buf, n);
                t.sendAudio(chunk, wall);
                lastWall = now;

                if (!encoderBroken) {
                    if (enc == null) {
                        try {
                            File f = store.newRunFile(p.sessionId, wall);
                            enc = new AacEncoder(f, SAMPLE_RATE, AAC_BITRATE);
                            runId = wall;
                            activeRunId = wall;
                        } catch (IOException | RuntimeException e) {
                            Log.w(TAG, "recording unavailable", e);
                            encoderBroken = true;
                        }
                    }
                    if (enc != null) enc.encode(chunk, chunk.length);
                }

                if (now - lastLevelAt >= 200) {
                    lastLevelAt = now;
                    RecorderHub.level(p.sessionId, rms(chunk));
                }
            }
        } finally {
            releaseRecord(rec);
            if (enc != null) {
                enc.finish();
                store.finishRun(p.sessionId, runId, lastWall > 0 ? lastWall : System.currentTimeMillis());
            }
            activeRunId = -1;
        }
    }

    private AudioRecord openRecord() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return null;
        int min = AudioRecord.getMinBufferSize(SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        int size = Math.max(min, CHUNK_BYTES * 4);
        for (int source : new int[] { MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.MIC }) {
            AudioRecord r = null;
            try {
                r = new AudioRecord(source, SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, size);
                if (r.getState() != AudioRecord.STATE_INITIALIZED) { r.release(); continue; }
                r.startRecording();
                if (r.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) return r;
                r.release();
            } catch (RuntimeException e) {
                Log.w(TAG, "AudioRecord source " + source + " failed", e);
                if (r != null) r.release();
            }
        }
        return null;
    }

    private static int readFully(AudioRecord rec, byte[] buf) {
        int off = 0;
        while (off < buf.length) {
            int n = rec.read(buf, off, buf.length - off);
            if (n < 0) return n;
            if (n == 0) break;
            off += n;
        }
        return off;
    }

    private static void releaseRecord(AudioRecord r) {
        if (r == null) return;
        try { r.stop(); } catch (RuntimeException ignored) { /* not recording */ }
        r.release();
    }

    static float rms(byte[] pcm) {
        long sum = 0;
        int n = pcm.length / 2;
        for (int i = 0; i < n; i++) {
            int s = (short) ((pcm[2 * i] & 0xFF) | (pcm[2 * i + 1] << 8));
            sum += (long) s * s;
        }
        return n == 0 ? 0f : (float) (Math.sqrt(sum / (double) n) / 32768.0);
    }

    private static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); }
    }

    // ===== Wake lock / network =====

    private void acquireWakeLock() {
        if (wakeLock == null) {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MeetingAI:recorder");
            wakeLock.setReferenceCounted(false);
        }
        wakeLock.acquire(7L * 60 * 60 * 1000); // > the web app's 6 h meeting cap
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
    }

    private void registerNetwork() {
        if (netCallback != null) return;
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return;
        netCallback = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network network) {
                RealtimeTranscriber t = stt;
                if (t != null) t.onNetworkAvailable();
            }
        };
        try { cm.registerDefaultNetworkCallback(netCallback); } catch (RuntimeException e) { netCallback = null; }
    }

    private void unregisterNetwork() {
        if (netCallback == null) return;
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        try { if (cm != null) cm.unregisterNetworkCallback(netCallback); } catch (RuntimeException ignored) { /* not registered */ }
        netCallback = null;
    }

    // ===== Notification =====

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, getString(R.string.bg_channel_name), NotificationManager.IMPORTANCE_LOW);
        ch.setShowBadge(false);
        ch.setSound(null, null);
        NotificationChannel alert = new NotificationChannel(ALERT_CHANNEL_ID, getString(R.string.bg_alert_channel_name), NotificationManager.IMPORTANCE_HIGH);
        alert.setShowBadge(true);
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.createNotificationChannel(ch);
            nm.createNotificationChannel(alert);
        }
    }

    /**
     * Re-post the ongoing notification: only on a state change (connected / reconnecting) and
     * on start. The elapsed time is a chronometer that SystemUI counts by itself.
     */
    private void tickNotificationOnce() {
        if (!capturing) return;
        long base = captureStartedAt - elapsedBaseMs;
        NotificationManager nm = getSystemService(NotificationManager.class);
        try {
            if (nm != null) nm.notify(NOTIFICATION_ID, buildNotification(base, connState, true));
        } catch (RuntimeException ignored) { /* notifications blocked: the service still runs */ }
    }

    private PendingIntent openAppIntent() {
        Intent open = new Intent(this, MainActivity.class)
            .setAction(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** The OS killed us and refused the restart: tell the owner loudly (not an ongoing notice). */
    private void postInterrupted() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null) return;
        Notification n = new NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_mic)
            .setContentTitle(getString(R.string.bg_interrupted_title))
            .setContentText(getString(R.string.bg_interrupted_text))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(getString(R.string.bg_interrupted_text)))
            .setContentIntent(openAppIntent())
            .setAutoCancel(true)
            .setCategory(NotificationCompat.CATEGORY_ERROR)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setShowWhen(true)
            .build();
        try { nm.notify(ALERT_NOTIFICATION_ID, n); } catch (RuntimeException e) { Log.w(TAG, "cannot post the interruption notice", e); }
    }

    private void cancelInterrupted() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        try { if (nm != null) nm.cancel(ALERT_NOTIFICATION_ID); } catch (RuntimeException ignored) { /* nothing posted */ }
    }

    /** @param baseWallMs wall time the meeting's elapsed clock counts from (chronometer base) */
    private Notification buildNotification(long baseWallMs, String state, boolean silent) {
        PendingIntent pi = openAppIntent();
        String title = getString(R.string.app_name) + " · " + getString(R.string.bg_recording);
        int textRes;
        switch (state) {
            case "connected": textRes = R.string.bg_state_connected; break;
            case "reconnecting": textRes = R.string.bg_state_reconnecting; break;
            default: textRes = R.string.bg_state_connecting; break;
        }
        Intent stop = new Intent(this, RecorderService.class).setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 1, stop, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_mic)
            .setContentTitle(title)
            .setContentText(getString(textRes))
            .setContentIntent(pi)
            .addAction(0, getString(R.string.bg_action_stop), stopPi)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(silent)
            .setWhen(baseWallMs)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build();
    }

    private static String orDefault(String v, String d) {
        return v == null || v.isEmpty() ? d : v;
    }

    /** Runs of a session for the plugin (repairs torn runs of dead processes). */
    static List<RunStore.Run> listRuns(Context ctx, String sessionId) {
        RecorderService s = instance;
        RunStore st = s != null ? s.store : new RunStore(new File(ctx.getFilesDir(), "bgrec"));
        long active = s != null && sessionId != null && sessionId.equals(s.sessionId) ? s.activeRunId : -1;
        return st.listRuns(sessionId, active);
    }
}
