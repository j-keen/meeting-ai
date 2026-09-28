package com.jkeen.meetingai.recorder;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * On-disk layout of the background recorder (app-private files dir):
 *
 *   bgrec/<sessionId>/finals.jsonl          every final line (FinalsLog)
 *   bgrec/<sessionId>/run-<startedAt>.m4a    one fragmented-MP4 AAC file per recording run
 *   bgrec/<sessionId>/run-<startedAt>.json   { startedAt, endedAt, complete }
 *
 * A run is the audio between a start and a pause/stop — the same unit audio-recorder.js stores
 * as a "part". Pure Java.
 */
public final class RunStore {
    public static final String MIME = "audio/mp4";

    public static final class Run {
        public final long runId;
        public final File file;
        public final long startedAt;
        public final long endedAt;
        public final long size;
        public final boolean complete;

        Run(long runId, File file, long startedAt, long endedAt, long size, boolean complete) {
            this.runId = runId;
            this.file = file;
            this.startedAt = startedAt;
            this.endedAt = endedAt;
            this.size = size;
            this.complete = complete;
        }
    }

    private final File root;

    public RunStore(File root) {
        this.root = root;
    }

    /** Session ids come from the page: keep them to a safe file name. */
    public static String safeId(String sessionId) {
        String s = sessionId == null ? "" : sessionId.replaceAll("[^A-Za-z0-9_-]", "_");
        if (s.isEmpty()) s = "session";
        return s.length() > 80 ? s.substring(0, 80) : s;
    }

    public File sessionDir(String sessionId) {
        return new File(root, safeId(sessionId));
    }

    public File finalsFile(String sessionId) {
        return new File(sessionDir(sessionId), "finals.jsonl");
    }

    public File newRunFile(String sessionId, long startedAt) {
        File dir = sessionDir(sessionId);
        if (!dir.exists()) dir.mkdirs();
        writeMeta(new File(dir, "run-" + startedAt + ".json"), startedAt, 0, false);
        return new File(dir, "run-" + startedAt + ".m4a");
    }

    public void finishRun(String sessionId, long runId, long endedAt) {
        writeMeta(new File(sessionDir(sessionId), "run-" + runId + ".json"), runId, endedAt, true);
    }

    /**
     * Runs of a session, oldest first. activeRunId (or -1) is the run still being written;
     * it is reported but never repaired. A run cut off by a crash is trimmed to its last
     * whole fragment and marked complete.
     */
    public List<Run> listRuns(String sessionId, long activeRunId) {
        File dir = sessionDir(sessionId);
        File[] files = dir.listFiles((d, name) -> name.startsWith("run-") && name.endsWith(".m4a"));
        List<Run> out = new ArrayList<>();
        if (files == null) return out;
        Arrays.sort(files, (a, b) -> Long.compare(runIdOf(a), runIdOf(b)));
        for (File f : files) {
            long id = runIdOf(f);
            if (id <= 0) continue;
            File metaFile = new File(dir, "run-" + id + ".json");
            JSONObject meta = readMeta(metaFile);
            long endedAt = meta != null ? meta.optLong("endedAt", 0) : 0;
            boolean complete = meta != null && meta.optBoolean("complete", false);
            if (id != activeRunId && !complete) {
                repair(f);
                endedAt = Math.max(id, f.lastModified());
                complete = true;
                writeMeta(metaFile, id, endedAt, true);
            }
            out.add(new Run(id, f, id, endedAt, f.length(), complete && id != activeRunId));
        }
        return out;
    }

    public Run findRun(String sessionId, long runId, long activeRunId) {
        for (Run r : listRuns(sessionId, activeRunId)) if (r.runId == runId) return r;
        return null;
    }

    public boolean deleteRun(String sessionId, long runId) {
        File dir = sessionDir(sessionId);
        boolean a = new File(dir, "run-" + runId + ".m4a").delete();
        new File(dir, "run-" + runId + ".json").delete();
        return a;
    }

    /** Remove sessions untouched for maxAgeMs (except keep). */
    public void cleanup(long maxAgeMs, String keepSessionId, long now) {
        File[] dirs = root.listFiles(File::isDirectory);
        if (dirs == null) return;
        String keep = keepSessionId == null ? null : safeId(keepSessionId);
        for (File d : dirs) {
            if (d.getName().equals(keep)) continue;
            long newest = d.lastModified();
            File[] kids = d.listFiles();
            if (kids != null) for (File k : kids) newest = Math.max(newest, k.lastModified());
            if (now - newest < maxAgeMs) continue;
            if (kids != null) for (File k : kids) k.delete();
            d.delete();
        }
    }

    /** Read a byte range of a run (for the page, which stores it in IndexedDB). */
    public static byte[] read(File f, long offset, int length) throws IOException {
        try (RandomAccessFile raf = new RandomAccessFile(f, "r")) {
            long size = raf.length();
            if (offset >= size) return new byte[0];
            int n = (int) Math.min(length, size - offset);
            byte[] buf = new byte[n];
            raf.seek(offset);
            raf.readFully(buf);
            return buf;
        }
    }

    static long runIdOf(File f) {
        String n = f.getName();
        try {
            return Long.parseLong(n.substring(4, n.lastIndexOf('.')));
        } catch (RuntimeException e) {
            return -1;
        }
    }

    /** Trim a torn file to its last whole fragment. */
    static void repair(File f) {
        try (RandomAccessFile raf = new RandomAccessFile(f, "rw")) {
            long len = raf.length();
            long good = Fmp4AacWriter.validPrefixLength(len, (pos, into) -> {
                raf.seek(pos);
                raf.readFully(into);
            });
            if (good < len) raf.setLength(good);
        } catch (IOException ignored) {
            // leave it; the page's decode fallback may still manage
        }
    }

    private static void writeMeta(File f, long startedAt, long endedAt, boolean complete) {
        try {
            JSONObject o = new JSONObject().put("startedAt", startedAt).put("endedAt", endedAt).put("complete", complete);
            try (FileOutputStream out = new FileOutputStream(f)) {
                out.write(o.toString().getBytes(StandardCharsets.UTF_8));
            }
        } catch (JSONException | IOException ignored) {
            // metadata is best effort; listRuns falls back to the file itself
        }
    }

    private static JSONObject readMeta(File f) {
        if (!f.exists()) return null;
        try (FileInputStream in = new FileInputStream(f)) {
            byte[] b = new byte[(int) Math.min(f.length(), 4096)];
            int n = in.read(b);
            return new JSONObject(new String(b, 0, Math.max(0, n), StandardCharsets.UTF_8));
        } catch (IOException | JSONException e) {
            return null;
        }
    }
}
