package com.jkeen.meetingai.recorder;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public class RealtimeTranscriberTest {
    @Test
    public void timelineMapsSentAudioBackToCaptureTime() {
        RealtimeTranscriber.Timeline t = new RealtimeTranscriber.Timeline();
        // three 100 ms chunks captured at 10_000, 10_100, then a replayed one from 50_000
        t.add(100, 10_000);
        t.add(100, 10_100);
        t.add(100, 50_000);
        assertEquals(10_000, t.wallAt(0));
        assertEquals(10_050, t.wallAt(50));
        assertEquals(10_120, t.wallAt(120));
        assertEquals(50_030, t.wallAt(230));
        assertEquals(50_400, t.wallAt(600)); // past the end: extrapolate from the last chunk
        assertEquals(10_000, t.firstWall());
    }

    @Test
    public void timelineGrowsPastItsInitialCapacity() {
        RealtimeTranscriber.Timeline t = new RealtimeTranscriber.Timeline();
        for (int i = 0; i < 5000; i++) t.add(100, 1_000_000L + i * 100L);
        assertEquals(1_000_000L + 4321 * 100L + 7, t.wallAt(4321 * 100L + 7));
    }

    @Test
    public void reconnectBackoffSlowsDownWhenTheSocketKeepsFailing() {
        assertEquals(1000, RealtimeTranscriber.reconnectDelay(1, 0, 0));
        assertEquals(5000, RealtimeTranscriber.reconnectDelay(5, 4, 0));
        assertEquals(30_000, RealtimeTranscriber.reconnectDelay(6, 0, 0));
        assertEquals(RealtimeTranscriber.SLOW_RETRY_MS, RealtimeTranscriber.reconnectDelay(6, 5, 0));
        assertEquals(RealtimeTranscriber.SLOWEST_RETRY_MS, RealtimeTranscriber.reconnectDelay(12, 10, 0));
        // a rate-limit hold wins over everything shorter
        assertEquals(1_800_000, RealtimeTranscriber.reconnectDelay(1, 0, 1_800_000));
    }

    @Test
    public void secretExpiryIsNotMistakenForTheSessionLimit() {
        long opened = 1_000_000_000_000L;
        assertEquals(RealtimeTranscriber.NONE, RealtimeTranscriber.trustedExpiry(0, opened));
        assertEquals(RealtimeTranscriber.NONE, RealtimeTranscriber.trustedExpiry(opened / 1000 + 600, opened)); // 10 min: the ek_ secret
        assertEquals(opened + 3_600_000L, RealtimeTranscriber.trustedExpiry(opened / 1000 + 3600, opened));
    }

    /**
     * Live protocol check (costs a few cents): OPENAI_KEY_FILE=<key file> SPEECH_PCM=<24 kHz
     * PCM16 mono with two Korean sentences>. The socket is dropped mid-way to exercise the replay.
     */
    @Test
    public void transcribesLiveAndSurvivesADrop() throws Exception {
        runLive(false);
    }

    /** Same input, but the session is rotated every few seconds (normally ~50 min). */
    @Test
    public void rotatesSessionsLiveWithoutLosingLines() throws Exception {
        runLive(true);
    }

    private void runLive(boolean rotate) throws Exception {
        String keyFile = System.getenv("OPENAI_KEY_FILE");
        String pcmFile = System.getenv("SPEECH_PCM");
        if (keyFile == null || pcmFile == null) return;
        byte[] pcm = Files.readAllBytes(new File(pcmFile).toPath());
        RealtimeTranscriber.Config cfg = new RealtimeTranscriber.Config();
        cfg.personalKey = new String(Files.readAllBytes(new File(keyFile).toPath()), StandardCharsets.UTF_8).trim();
        if (rotate) cfg.rotateAfterMs = 3000;
        List<String> finals = Collections.synchronizedList(new ArrayList<>());
        List<Long> starts = Collections.synchronizedList(new ArrayList<>());
        List<String> states = Collections.synchronizedList(new ArrayList<>());
        CountDownLatch connected = new CountDownLatch(1);
        RealtimeTranscriber t = new RealtimeTranscriber(cfg, new RealtimeTranscriber.Listener() {
            @Override public void onInterim(String text) { }
            @Override public void onFinal(String text, long startedAt) { finals.add(text); starts.add(startedAt); }
            @Override public void onState(String state, String detail) {
                states.add(state + (detail.isEmpty() ? "" : ":" + detail));
                if ("connected".equals(state)) connected.countDown();
            }
            @Override public void onFatal(String code, String message) { states.add("FATAL " + code + " " + message); }
        });
        long wall0 = System.currentTimeMillis(); // capture clock: finals must map onto it
        t.start();
        int chunk = 4800;
        boolean dropped = false;
        for (int off = 0, i = 0; off < pcm.length; off += chunk, i++) {
            byte[] c = java.util.Arrays.copyOfRange(pcm, off, Math.min(pcm.length, off + chunk));
            t.sendAudio(c, wall0 + i * 100L);
            // Drop the socket in the middle of the second sentence (~7.5 s in).
            if (!rotate && !dropped && i == 75) { t.simulateDrop(); dropped = true; }
            Thread.sleep(100);
        }
        for (int i = 0; i < 30; i++) t.sendAudio(new byte[chunk], wall0 + (pcm.length / chunk + i) * 100L); // trailing silence
        Thread.sleep(8000);
        CountDownLatch stopped = new CountDownLatch(1);
        t.stop(3000, stopped::countDown);
        assertTrue(stopped.await(10, TimeUnit.SECONDS));
        System.out.println("states=" + states);
        System.out.println("finals=" + finals + " starts=" + starts);
        assertTrue(connected.getCount() == 0);
        String all = String.join(" ", finals);
        assertTrue(all, all.contains("안녕하세요"));
        assertTrue(all, all.contains("안드로이드"));
        assertEquals("each sentence exactly once: " + finals, 2, finals.size());
        long firstOffset = starts.get(0) - wall0;
        assertTrue("first sentence starts ~0.2-0.6 s in, got " + firstOffset, firstOffset >= 0 && firstOffset < 1500);
        long secondOffset = starts.get(1) - wall0;
        assertTrue("second sentence starts ~6 s in, got " + secondOffset, secondOffset > 5000 && secondOffset < 7500);
    }
}
