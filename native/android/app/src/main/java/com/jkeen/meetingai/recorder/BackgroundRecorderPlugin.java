package com.jkeen.meetingai.recorder;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Base64;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * JS API (window.Capacitor.Plugins.BackgroundRecorder), used by stt-android.js:
 *
 *   ensurePermissions() → { microphone, notifications }
 *   start({ sessionId, language, model, tokenUrl, personalKey?, record, elapsedBaseMs, seqFloor })
 *   stop() → resolves after the run file is closed and pending transcripts arrived (≤ 3 s)
 *   getStatus() → { running, sessionId, state, lastSeq, activeRunId }
 *   getFinals({ sessionId, after }) → { finals: [{ seq, text, startedAt }], lastSeq }
 *   listRuns({ sessionId }) → { runs: [{ runId, startedAt, endedAt, size, mimeType, complete }] }
 *   readRun({ sessionId, runId, offset, length }) → { data (base64), size, eof }
 *   deleteRuns({ sessionId, runIds? })
 *   isIgnoringBatteryOptimizations() / requestIgnoreBatteryOptimizations()
 *
 * Events: final { sessionId, seq, text, startedAt } · interim { sessionId, text }
 *         state { sessionId, state, detail, code } · level { sessionId, level }
 * interim/level are only sent while the app is visible; finals always (and they stay pullable).
 */
@CapacitorPlugin(
    name = "BackgroundRecorder",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }),
    }
)
public class BackgroundRecorderPlugin extends Plugin implements RecorderHub.Sink {
    private static final int MAX_READ = 768 * 1024;
    private volatile boolean visible = true;

    @Override
    public void load() {
        RecorderHub.attach(this);
    }

    @Override
    protected void handleOnResume() {
        visible = true;
        RecorderHub.attach(this);
    }

    @Override
    protected void handleOnPause() {
        visible = false;
    }

    @Override
    protected void handleOnDestroy() {
        RecorderHub.detach(this);
    }

    // ===== Permissions =====

    @PluginMethod
    public void ensurePermissions(PluginCall call) {
        List<String> need = new ArrayList<>();
        if (getPermissionState("microphone") != PermissionState.GRANTED) need.add("microphone");
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) need.add("notifications");
        if (need.isEmpty()) {
            call.resolve(permissionResult());
            return;
        }
        requestPermissionForAliases(need.toArray(new String[0]), call, "permissionsDone");
    }

    @PermissionCallback
    private void permissionsDone(PluginCall call) {
        call.resolve(permissionResult());
    }

    private JSObject permissionResult() {
        JSObject r = new JSObject();
        r.put("microphone", hasMic());
        r.put("notifications", Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED);
        return r;
    }

    private boolean hasMic() {
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    // ===== Recording =====

    @PluginMethod
    public void start(PluginCall call) {
        String sessionId = call.getString("sessionId");
        if (sessionId == null || sessionId.isEmpty()) { call.reject("sessionId required", "bad_request"); return; }
        if (!hasMic()) { call.reject("microphone permission missing", "mic_permission"); return; }
        Context ctx = getContext();
        Intent i = new Intent(ctx, RecorderService.class).setAction(RecorderService.ACTION_START)
            .putExtra("sessionId", sessionId)
            .putExtra("language", call.getString("language", "ko"))
            .putExtra("model", call.getString("model", "gpt-4o-mini-transcribe"))
            .putExtra("tokenUrl", call.getString("tokenUrl", ""))
            .putExtra("personalKey", call.getString("personalKey", ""))
            .putExtra("record", Boolean.TRUE.equals(call.getBoolean("record", true)))
            .putExtra("elapsedBaseMs", longOf(call, "elapsedBaseMs"))
            .putExtra("seqFloor", longOf(call, "seqFloor"))
            .putExtra("sentAt", System.currentTimeMillis()); // a redelivered start adds the time since
        RecorderService s = RecorderService.get();
        boolean attached = s != null && s.isCapturing() && sessionId.equals(s.getSessionId());
        try {
            ContextCompat.startForegroundService(ctx, i);
        } catch (RuntimeException e) {
            // ForegroundServiceStartNotAllowedException: the app is not in the foreground.
            call.reject("cannot start the recording service now: " + e.getMessage(), "background_start");
            return;
        }
        JSObject r = new JSObject();
        r.put("ok", true);
        r.put("attached", attached);
        call.resolve(r);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        RecorderService s = RecorderService.get();
        if (s == null) { call.resolve(); return; }
        s.stopAll(call::resolve);
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        RecorderService s = RecorderService.get();
        JSObject r = new JSObject();
        boolean running = s != null && s.isCapturing();
        r.put("running", running);
        r.put("sessionId", running ? s.getSessionId() : null);
        r.put("state", running ? s.getConnState() : "stopped");
        FinalsLog log = running ? s.getFinals() : null;
        r.put("lastSeq", log != null ? log.getLastSeq() : 0);
        r.put("activeRunId", running ? s.getActiveRunId() : -1);
        call.resolve(r);
    }

    @PluginMethod
    public void getFinals(PluginCall call) {
        String sessionId = call.getString("sessionId");
        if (sessionId == null) { call.reject("sessionId required", "bad_request"); return; }
        long after = longOf(call, "after");
        FinalsLog log = logFor(sessionId);
        JSArray arr = new JSArray();
        for (FinalsLog.Entry e : log.readAfter(after, 500)) arr.put(entryJson(sessionId, e));
        JSObject r = new JSObject();
        r.put("finals", arr);
        r.put("lastSeq", log.getLastSeq());
        call.resolve(r);
    }

    private FinalsLog logFor(String sessionId) {
        RecorderService s = RecorderService.get();
        if (s != null && sessionId.equals(s.getSessionId()) && s.getFinals() != null) return s.getFinals();
        return new FinalsLog(new RunStore(new File(getContext().getFilesDir(), "bgrec")).finalsFile(sessionId));
    }

    @PluginMethod
    public void listRuns(PluginCall call) {
        String sessionId = call.getString("sessionId");
        if (sessionId == null) { call.reject("sessionId required", "bad_request"); return; }
        getBridge().execute(() -> {
            JSArray arr = new JSArray();
            for (RunStore.Run run : RecorderService.listRuns(getContext(), sessionId)) {
                JSObject o = new JSObject();
                o.put("runId", run.runId);
                o.put("startedAt", run.startedAt);
                o.put("endedAt", run.endedAt);
                o.put("size", run.size);
                o.put("mimeType", RunStore.MIME);
                o.put("complete", run.complete);
                arr.put(o);
            }
            JSObject r = new JSObject();
            r.put("runs", arr);
            call.resolve(r);
        });
    }

    @PluginMethod
    public void readRun(PluginCall call) {
        String sessionId = call.getString("sessionId");
        long runId = longOf(call, "runId");
        long offset = Math.max(0, longOf(call, "offset"));
        int length = Math.min(MAX_READ, Math.max(1, call.getInt("length", MAX_READ)));
        if (sessionId == null) { call.reject("sessionId required", "bad_request"); return; }
        getBridge().execute(() -> {
            File f = new File(new RunStore(new File(getContext().getFilesDir(), "bgrec")).sessionDir(sessionId), "run-" + runId + ".m4a");
            if (!f.exists()) { call.reject("run not found", "not_found"); return; }
            try {
                byte[] b = RunStore.read(f, offset, length);
                long size = f.length();
                JSObject r = new JSObject();
                r.put("data", Base64.encodeToString(b, Base64.NO_WRAP));
                r.put("size", size);
                r.put("eof", offset + b.length >= size);
                call.resolve(r);
            } catch (IOException e) {
                call.reject("read failed: " + e.getMessage(), "io");
            }
        });
    }

    @PluginMethod
    public void deleteRuns(PluginCall call) {
        String sessionId = call.getString("sessionId");
        if (sessionId == null) { call.reject("sessionId required", "bad_request"); return; }
        JSArray ids = call.getArray("runIds");
        RunStore store = new RunStore(new File(getContext().getFilesDir(), "bgrec"));
        RecorderService s = RecorderService.get();
        long active = s != null && sessionId.equals(s.getSessionId()) ? s.getActiveRunId() : -1;
        int n = 0;
        try {
            if (ids != null) {
                for (int i = 0; i < ids.length(); i++) {
                    long id = ids.getLong(i);
                    if (id != active && store.deleteRun(sessionId, id)) n++;
                }
            }
        } catch (org.json.JSONException e) {
            call.reject("bad runIds", "bad_request");
            return;
        }
        JSObject r = new JSObject();
        r.put("deleted", n);
        call.resolve(r);
    }

    // ===== Battery optimisation =====

    @PluginMethod
    public void isIgnoringBatteryOptimizations(PluginCall call) {
        JSObject r = new JSObject();
        r.put("value", ignoringBattery());
        call.resolve(r);
    }

    @SuppressLint("BatteryLife") // sideloaded recorder: the exemption is the point (Samsung kills the service otherwise)
    @PluginMethod
    public void requestIgnoreBatteryOptimizations(PluginCall call) {
        if (ignoringBattery()) {
            JSObject r = new JSObject();
            r.put("value", true);
            call.resolve(r);
            return;
        }
        try {
            Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (RuntimeException e) {
            try {
                Intent i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
            } catch (RuntimeException ignored) { /* no settings screen */ }
        }
        JSObject r = new JSObject();
        r.put("value", false);
        r.put("prompted", true);
        call.resolve(r);
    }

    private boolean ignoringBattery() {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        return pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
    }

    // ===== Events from the service =====

    @Override
    public void onInterim(String sessionId, String text) {
        if (!visible) return;
        JSObject o = new JSObject();
        o.put("sessionId", sessionId);
        o.put("text", text);
        notifyListeners("interim", o);
    }

    @Override
    public void onFinal(String sessionId, FinalsLog.Entry e) {
        notifyListeners("final", entryJson(sessionId, e));
    }

    @Override
    public void onState(String sessionId, String state, String detail, String code) {
        JSObject o = new JSObject();
        o.put("sessionId", sessionId);
        o.put("state", state);
        o.put("detail", detail);
        o.put("code", code);
        notifyListeners("state", o, "fatal".equals(state) || "stopped".equals(state));
    }

    @Override
    public void onLevel(String sessionId, float level) {
        if (!visible) return;
        JSObject o = new JSObject();
        o.put("sessionId", sessionId);
        o.put("level", level);
        notifyListeners("level", o);
    }

    private static JSObject entryJson(String sessionId, FinalsLog.Entry e) {
        JSObject o = new JSObject();
        o.put("sessionId", sessionId);
        o.put("seq", e.seq);
        o.put("text", e.text);
        o.put("startedAt", e.startedAt);
        o.put("deliveredAt", e.deliveredAt);
        return o;
    }

    private static long longOf(PluginCall call, String key) {
        Object v = call.getData().opt(key);
        if (v instanceof Number) return ((Number) v).longValue();
        if (v instanceof String) {
            try { return Long.parseLong((String) v); } catch (NumberFormatException ignored) { return 0; }
        }
        return 0;
    }
}
