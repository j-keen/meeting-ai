package com.jkeen.meetingai.recorder;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.util.List;

public class RunStoreTest {
    @Rule public TemporaryFolder tmp = new TemporaryFolder();

    private static void writeRun(File f, int frames) throws IOException {
        Fmp4AacWriter w = new Fmp4AacWriter(new FileOutputStream(f), 24000, 1, 32000, 1.0);
        for (int i = 0; i < frames; i++) w.addFrame(new byte[60]);
        w.close();
    }

    @Test
    public void listsRunsOldestFirstAndRepairsACrashedOne() throws IOException {
        RunStore store = new RunStore(tmp.newFolder("bgrec"));
        File a = store.newRunFile("m1", 2000);
        writeRun(a, 100);
        store.finishRun("m1", 2000, 9000);
        File b = store.newRunFile("m1", 1000); // older run, never finished (process died)
        writeRun(b, 100);
        long full = b.length();
        try (RandomAccessFile raf = new RandomAccessFile(b, "rw")) { raf.setLength(full - 10); }

        List<RunStore.Run> runs = store.listRuns("m1", -1);
        assertEquals(2, runs.size());
        assertEquals(1000, runs.get(0).runId);
        assertTrue(runs.get(0).complete);
        assertTrue(runs.get(0).size < full - 10); // trimmed to the last whole fragment
        assertEquals(2000, runs.get(1).runId);
        assertEquals(9000, runs.get(1).endedAt);
    }

    @Test
    public void activeRunIsListedButNotComplete() throws IOException {
        RunStore store = new RunStore(tmp.newFolder("bgrec"));
        File a = store.newRunFile("m2", 5000);
        writeRun(a, 10);
        List<RunStore.Run> runs = store.listRuns("m2", 5000);
        assertEquals(1, runs.size());
        assertFalse(runs.get(0).complete);
        assertTrue(store.deleteRun("m2", 5000));
        assertEquals(0, store.listRuns("m2", -1).size());
    }

    @Test
    public void sessionIdsAreSanitised() {
        assertEquals("abc____x", RunStore.safeId("abc/../x"));
        assertFalse(RunStore.safeId("../../etc").contains("/"));
        assertEquals("session", RunStore.safeId(""));
    }

    @Test
    public void cleanupKeepsCurrentAndRecentSessions() throws IOException {
        File root = tmp.newFolder("bgrec");
        RunStore store = new RunStore(root);
        File old = store.newRunFile("old", 1);
        File cur = store.newRunFile("cur", 2);
        long now = System.currentTimeMillis();
        long ancient = now - 30L * 86400000L;
        old.setLastModified(ancient);
        new File(old.getParentFile(), "run-1.json").setLastModified(ancient);
        old.getParentFile().setLastModified(ancient);
        store.cleanup(14L * 86400000L, "cur", now);
        assertFalse(old.getParentFile().exists());
        assertTrue(cur.getParentFile().exists());
    }
}
