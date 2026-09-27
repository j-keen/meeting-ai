package com.jkeen.meetingai.recorder;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

public class Fmp4AacWriterTest {
    @Rule public TemporaryFolder tmp = new TemporaryFolder();

    static final class Box {
        final String type; final int start; final int size;
        Box(String type, int start, int size) { this.type = type; this.start = start; this.size = size; }
    }

    static List<Box> topBoxes(byte[] b) {
        List<Box> out = new ArrayList<>();
        int pos = 0;
        while (pos + 8 <= b.length) {
            int size = u32(b, pos);
            out.add(new Box(new String(b, pos + 4, 4), pos, size));
            pos += size;
        }
        return out;
    }

    static int u32(byte[] b, int p) {
        return ((b[p] & 0xFF) << 24) | ((b[p + 1] & 0xFF) << 16) | ((b[p + 2] & 0xFF) << 8) | (b[p + 3] & 0xFF);
    }

    static int indexOf(byte[] b, String type, int from) {
        byte[] t = type.getBytes();
        for (int i = from; i + 4 <= b.length; i++) {
            if (b[i] == t[0] && b[i + 1] == t[1] && b[i + 2] == t[2] && b[i + 3] == t[3]) return i - 4;
        }
        return -1;
    }

    @Test
    public void writesHeaderThenOneFragmentPerTwoSeconds() throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        Fmp4AacWriter w = new Fmp4AacWriter(bos, 24000, 1, 32000, 2.0);
        w.setAudioSpecificConfig(new byte[] { 0x13, 0x08 });
        Random r = new Random(1);
        int frames = 120; // 47 frames per fragment at 24 kHz → 3 fragments
        List<byte[]> sent = new ArrayList<>();
        for (int i = 0; i < frames; i++) {
            byte[] f = new byte[50 + r.nextInt(100)];
            r.nextBytes(f);
            sent.add(f);
            w.addFrame(f);
        }
        w.close();
        byte[] b = bos.toByteArray();
        List<Box> top = topBoxes(b);
        assertEquals("ftyp", top.get(0).type);
        assertEquals("moov", top.get(1).type);
        int moofs = 0;
        int total = 0;
        for (Box x : top) total += x.size;
        assertEquals(b.length, total);
        for (int i = 2; i < top.size(); i += 2) {
            assertEquals("moof", top.get(i).type);
            assertEquals("mdat", top.get(i + 1).type);
            moofs++;
        }
        assertEquals(3, moofs);

        // trun data_offset lands on the first byte of the mdat payload, first frame intact.
        Box moof = top.get(2);
        int trun = indexOf(b, "trun", moof.start);
        int dataOffset = u32(b, trun + 16);
        assertEquals(moof.size + 8, dataOffset);
        byte[] first = sent.get(0);
        byte[] got = new byte[first.length];
        System.arraycopy(b, moof.start + dataOffset, got, 0, first.length);
        assertArrayEquals(first, got);

        // tfdt of the second fragment = frames in the first × 1024
        Box moof2 = top.get(4);
        int tfdt = indexOf(b, "tfdt", moof2.start);
        long base = ((long) u32(b, tfdt + 12) << 32) | (u32(b, tfdt + 16) & 0xFFFFFFFFL);
        assertEquals(47L * 1024, base);
        // mdhd timescale = sample rate (audio-split.js reads it)
        int mdhd = indexOf(b, "mdhd", 0);
        assertEquals(24000, u32(b, mdhd + 20));
    }

    @Test
    public void validPrefixDropsATornFragment() throws IOException {
        File f = tmp.newFile("run.m4a");
        Fmp4AacWriter w = new Fmp4AacWriter(new FileOutputStream(f), 24000, 1, 32000, 1.0);
        for (int i = 0; i < 70; i++) w.addFrame(new byte[80]);
        w.close();
        byte[] whole = Files.readAllBytes(f.toPath());
        List<Box> top = topBoxes(whole);
        Box lastMdat = top.get(top.size() - 1);
        // Tear inside the last mdat.
        try (RandomAccessFile raf = new RandomAccessFile(f, "rw")) { raf.setLength(lastMdat.start + 20); }
        RunStore.repair(f);
        assertEquals(top.get(top.size() - 2).start, f.length()); // back to the end of the previous fragment
        // Tear inside a moof header.
        try (RandomAccessFile raf = new RandomAccessFile(f, "rw")) { raf.setLength(top.get(2).start + 5); }
        RunStore.repair(f);
        assertEquals(top.get(2).start, f.length());
    }

    @Test
    public void defaultAscIsAacLc24kMono() {
        assertArrayEquals(new byte[] { 0x13, 0x08 }, Fmp4AacWriter.defaultAsc(24000, 1));
    }

    /**
     * Manual check with real AAC: AAC_ADTS=<file.aac from ffmpeg -f adts> FMP4_OUT=<out.m4a>.
     * The output is then checked with ffprobe and audio-split.js (see native/README.md).
     */
    @Test
    public void remuxesAdtsWhenGiven() throws IOException {
        String in = System.getenv("AAC_ADTS");
        String outPath = System.getenv("FMP4_OUT");
        if (in == null || outPath == null) return;
        byte[] adts = Files.readAllBytes(new File(in).toPath());
        Fmp4AacWriter w = new Fmp4AacWriter(new FileOutputStream(outPath), 24000, 1, 32000, 2.0);
        int pos = 0;
        int frames = 0;
        while (pos + 7 <= adts.length) {
            assertTrue((adts[pos] & 0xFF) == 0xFF && (adts[pos + 1] & 0xF0) == 0xF0);
            boolean noCrc = (adts[pos + 1] & 1) == 1;
            int len = ((adts[pos + 3] & 0x03) << 11) | ((adts[pos + 4] & 0xFF) << 3) | ((adts[pos + 5] & 0xE0) >> 5);
            int hdr = noCrc ? 7 : 9;
            byte[] frame = new byte[len - hdr];
            System.arraycopy(adts, pos + hdr, frame, 0, frame.length);
            w.addFrame(frame);
            frames++;
            pos += len;
        }
        w.close();
        assertTrue(frames > 10);
    }
}
