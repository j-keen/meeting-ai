package com.jkeen.meetingai.recorder;

import static org.junit.Assert.assertEquals;

import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

public class FinalsLogTest {
    @Rule public TemporaryFolder tmp = new TemporaryFolder();

    @Test
    public void survivesReopenAndServesEverythingAfterASeq() throws IOException {
        File f = new File(tmp.newFolder("s1"), "finals.jsonl");
        FinalsLog log = new FinalsLog(f);
        log.append("하나", 1000, 2000);
        log.append("둘 \"quoted\"\nnewline", 3000, 4000);
        log.append("셋", 5000, 6000);

        FinalsLog again = new FinalsLog(f); // page reloaded / process restarted
        assertEquals(3, again.getLastSeq());
        List<FinalsLog.Entry> after1 = again.readAfter(1, 100);
        assertEquals(2, after1.size());
        assertEquals(2, after1.get(0).seq);
        assertEquals("둘 \"quoted\"\nnewline", after1.get(0).text);
        assertEquals(3000, after1.get(0).startedAt);
        assertEquals(0, again.readAfter(3, 100).size());
        assertEquals(4, again.append("넷", 7000, 8000).seq);
    }

    @Test
    public void ignoresATornLastLine() throws IOException {
        File f = new File(tmp.newFolder("s2"), "finals.jsonl");
        FinalsLog log = new FinalsLog(f);
        log.append("ok", 1, 2);
        try (FileOutputStream out = new FileOutputStream(f, true)) {
            out.write("{\"seq\":2,\"text\":\"tor".getBytes(StandardCharsets.UTF_8));
        }
        FinalsLog again = new FinalsLog(f);
        assertEquals(1, again.getLastSeq());
    }

    @Test
    public void seqFloorKeepsNewLinesAfterWhatThePageHas() throws IOException {
        File f = new File(tmp.newFolder("s3"), "finals.jsonl");
        FinalsLog log = new FinalsLog(f); // log file was cleaned up, the page still has seq ≤ 40
        log.ensureSeqAtLeast(40);
        assertEquals(41, log.append("new", 1, 2).seq);
        assertEquals(1, log.readAfter(40, 10).size());
    }

    @Test
    public void readAfterHonoursMax() throws IOException {
        File f = new File(tmp.newFolder("s4"), "finals.jsonl");
        FinalsLog log = new FinalsLog(f);
        for (int i = 0; i < 10; i++) log.append("l" + i, i, i);
        List<FinalsLog.Entry> page = log.readAfter(2, 3);
        assertEquals(3, page.size());
        assertEquals(3, page.get(0).seq);
        assertEquals(5, page.get(2).seq);
    }
}
