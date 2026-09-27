package com.jkeen.meetingai.recorder;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Every final transcript line of a session, in delivery order, with a sequence number.
 *
 * Append-only JSON-lines file in the session folder, so lines survive a WebView that was
 * frozen for an hour, reloaded, or even a process restart. The web app remembers the highest
 * seq it has shown (transcript lines carry it) and pulls everything after it; nothing is
 * deleted on "ack", which makes a lost ack or a reloaded page harmless.
 */
public final class FinalsLog {
    public static final class Entry {
        public final long seq;
        public final String text;
        public final long startedAt;   // wall-clock ms when the utterance started
        public final long deliveredAt; // wall-clock ms when the transcript arrived

        public Entry(long seq, String text, long startedAt, long deliveredAt) {
            this.seq = seq;
            this.text = text;
            this.startedAt = startedAt;
            this.deliveredAt = deliveredAt;
        }
    }

    private final File file;
    private final List<Entry> entries = new ArrayList<>();
    private long lastSeq;

    public FinalsLog(File file) {
        this.file = file;
        load();
    }

    private void load() {
        if (!file.exists()) return;
        try (BufferedReader r = new BufferedReader(new InputStreamReader(new FileInputStream(file), StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null) {
                if (line.isEmpty()) continue;
                try {
                    JSONObject o = new JSONObject(line);
                    Entry e = new Entry(o.getLong("seq"), o.getString("text"), o.optLong("startedAt"), o.optLong("at"));
                    if (e.seq <= lastSeq) continue;
                    entries.add(e);
                    lastSeq = e.seq;
                } catch (JSONException ignored) {
                    // a torn last line after a crash
                }
            }
        } catch (IOException ignored) {
            // unreadable log: start empty (seq continues from the floor the page gives us)
        }
    }

    public synchronized long getLastSeq() { return lastSeq; }

    /** Never hand out a seq the page may already hold (e.g. the log file was cleaned up). */
    public synchronized void ensureSeqAtLeast(long floor) {
        if (floor > lastSeq) lastSeq = floor;
    }

    public synchronized Entry append(String text, long startedAt, long deliveredAt) {
        Entry e = new Entry(lastSeq + 1, text, startedAt, deliveredAt);
        lastSeq = e.seq;
        entries.add(e);
        try {
            JSONObject o = new JSONObject();
            o.put("seq", e.seq);
            o.put("text", e.text);
            o.put("startedAt", e.startedAt);
            o.put("at", e.deliveredAt);
            File dir = file.getParentFile();
            if (dir != null && !dir.exists()) dir.mkdirs();
            try (Writer w = new OutputStreamWriter(new FileOutputStream(file, true), StandardCharsets.UTF_8)) {
                w.write(o.toString());
                w.write('\n');
            }
        } catch (JSONException | IOException ignored) {
            // still in memory; the page gets it while this process lives
        }
        return e;
    }

    /** Entries with seq > after, oldest first, at most max. */
    public synchronized List<Entry> readAfter(long after, int max) {
        List<Entry> out = new ArrayList<>();
        for (Entry e : entries) {
            if (e.seq <= after) continue;
            out.add(e);
            if (out.size() >= max) break;
        }
        return out;
    }
}
