package com.jkeen.meetingai.recorder;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Writes AAC frames as a fragmented MP4 (ftyp + moov, then moof+mdat every ~2 s).
 *
 * Why fragmented: the file is valid up to the last fragment even if the process dies mid
 * recording, and audio-split.js (diarize) can cut it into upload pieces without decoding.
 * Pure Java so it can be unit-tested on the JVM.
 */
public final class Fmp4AacWriter {
    public static final int SAMPLES_PER_FRAME = 1024;

    private final OutputStream out;
    private final int sampleRate;
    private final int channels;
    private final int bitrate;
    private final int framesPerFragment;
    private byte[] asc;
    private boolean headerWritten;
    private final List<byte[]> pending = new ArrayList<>();
    private long decodeTime;      // in samples (timescale = sampleRate)
    private int sequence;
    private long bytesWritten;

    public Fmp4AacWriter(OutputStream out, int sampleRate, int channels, int bitrate, double fragmentSec) {
        this.out = out;
        this.sampleRate = sampleRate;
        this.channels = channels;
        this.bitrate = bitrate;
        this.framesPerFragment = Math.max(1, (int) Math.round(fragmentSec * sampleRate / SAMPLES_PER_FRAME));
    }

    /** AudioSpecificConfig (MediaCodec csd-0). Should come before the first frame. */
    public void setAudioSpecificConfig(byte[] asc) {
        if (!headerWritten) this.asc = asc.clone();
    }

    public void addFrame(byte[] frame) throws IOException {
        if (asc == null) asc = defaultAsc(sampleRate, channels);
        pending.add(frame);
        if (pending.size() >= framesPerFragment) flushFragment();
    }

    public long getBytesWritten() { return bytesWritten; }

    public double getDurationSec() {
        return (decodeTime + (long) pending.size() * SAMPLES_PER_FRAME) / (double) sampleRate;
    }

    /** Writes buffered frames and closes the stream. */
    public void close() throws IOException {
        try {
            if (!pending.isEmpty()) flushFragment();
            out.flush();
        } finally {
            out.close();
        }
    }

    private void flushFragment() throws IOException {
        if (!headerWritten) {
            write(concat(ftyp(), moov()));
            headerWritten = true;
        }
        if (pending.isEmpty()) return;
        sequence++;
        int n = pending.size();
        int payload = 0;
        for (byte[] f : pending) payload += f.length;

        // moof: mfhd + traf(tfhd, tfdt, trun). trun data_offset points past the mdat header.
        byte[] mfhd = fullBox("mfhd", 0, 0, u32(sequence));
        byte[] tfhd = fullBox("tfhd", 0, 0x020000 /* default-base-is-moof */, u32(1));
        byte[] tfdt = fullBox("tfdt", 1, 0, u64(decodeTime));
        int trunSize = 12 + 4 + 4 + n * 8;
        int moofSize = 8 + mfhd.length + 8 + tfhd.length + tfdt.length + trunSize;
        ByteArrayOutputStream trunBody = new ByteArrayOutputStream(trunSize);
        trunBody.write(u32(n));
        trunBody.write(u32(moofSize + 8)); // data_offset: first sample byte, from the moof start
        for (byte[] f : pending) {
            trunBody.write(u32(SAMPLES_PER_FRAME));
            trunBody.write(u32(f.length));
        }
        byte[] trun = fullBox("trun", 0, 0x000001 | 0x000100 | 0x000200, trunBody.toByteArray());
        byte[] traf = box("traf", tfhd, tfdt, trun);
        byte[] moof = box("moof", mfhd, traf);
        if (moof.length != moofSize) throw new IllegalStateException("moof size mismatch");

        ByteArrayOutputStream frag = new ByteArrayOutputStream(moof.length + 8 + payload);
        frag.write(moof);
        frag.write(u32(8 + payload));
        frag.write(ascii("mdat"));
        for (byte[] f : pending) frag.write(f);
        write(frag.toByteArray()); // one write per fragment: a crash tears at most the last one
        decodeTime += (long) n * SAMPLES_PER_FRAME;
        pending.clear();
    }

    private void write(byte[] b) throws IOException {
        out.write(b);
        out.flush();
        bytesWritten += b.length;
    }

    // ===== Header boxes =====

    private byte[] ftyp() {
        return box("ftyp", ascii("iso5"), u32(512), ascii("iso5"), ascii("iso6"), ascii("mp41"), ascii("isom"));
    }

    private byte[] moov() {
        byte[] matrix = concat(u32(0x00010000), u32(0), u32(0), u32(0), u32(0x00010000), u32(0), u32(0), u32(0), u32(0x40000000));
        byte[] mvhd = fullBox("mvhd", 0, 0, concat(u32(0), u32(0), u32(1000), u32(0), u32(0x00010000), u16(0x0100), u16(0),
            u32(0), u32(0), matrix, new byte[24], u32(2)));
        byte[] tkhd = fullBox("tkhd", 0, 3, concat(u32(0), u32(0), u32(1), u32(0), u32(0), u32(0), u32(0),
            u16(0), u16(0), u16(0x0100), u16(0), matrix, u32(0), u32(0)));
        byte[] mdhd = fullBox("mdhd", 0, 0, concat(u32(0), u32(0), u32(sampleRate), u32(0), u16(0x55C4 /* und */), u16(0)));
        byte[] hdlr = fullBox("hdlr", 0, 0, concat(u32(0), ascii("soun"), u32(0), u32(0), u32(0), ascii("SoundHandler\0")));
        byte[] smhd = fullBox("smhd", 0, 0, concat(u16(0), u16(0)));
        byte[] dref = fullBox("dref", 0, 0, concat(u32(1), fullBox("url ", 0, 1, new byte[0])));
        byte[] dinf = box("dinf", dref);
        byte[] mp4a = box("mp4a", new byte[6], u16(1), new byte[8], u16(channels), u16(16), u16(0), u16(0),
            u32((long) sampleRate << 16), esds());
        byte[] stsd = fullBox("stsd", 0, 0, concat(u32(1), mp4a));
        byte[] stts = fullBox("stts", 0, 0, u32(0));
        byte[] stsc = fullBox("stsc", 0, 0, u32(0));
        byte[] stsz = fullBox("stsz", 0, 0, concat(u32(0), u32(0)));
        byte[] stco = fullBox("stco", 0, 0, u32(0));
        byte[] stbl = box("stbl", stsd, stts, stsc, stsz, stco);
        byte[] minf = box("minf", smhd, dinf, stbl);
        byte[] mdia = box("mdia", mdhd, hdlr, minf);
        byte[] trak = box("trak", tkhd, mdia);
        byte[] trex = fullBox("trex", 0, 0, concat(u32(1), u32(1), u32(SAMPLES_PER_FRAME), u32(0), u32(0)));
        byte[] mvex = box("mvex", trex);
        return box("moov", mvhd, trak, mvex);
    }

    private byte[] esds() {
        byte[] dsi = descriptor(0x05, asc);
        byte[] dcd = descriptor(0x04, concat(new byte[] { 0x40, 0x15, 0, 0, 0 }, u32(bitrate), u32(bitrate), dsi));
        byte[] sl = descriptor(0x06, new byte[] { 0x02 });
        byte[] es = descriptor(0x03, concat(u16(1), new byte[] { 0 }, dcd, sl));
        return fullBox("esds", 0, 0, es);
    }

    /** AAC-LC AudioSpecificConfig for a rate/channel count (used only if the codec gave none). */
    static byte[] defaultAsc(int rate, int channels) {
        int[] rates = { 96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350 };
        int idx = 6;
        for (int i = 0; i < rates.length; i++) if (rates[i] == rate) idx = i;
        int v = (2 << 11) | (idx << 7) | (channels << 3);
        return new byte[] { (byte) (v >> 8), (byte) v };
    }

    // ===== Byte helpers =====

    private static byte[] descriptor(int tag, byte[] body) {
        int len = body.length;
        byte[] out = new byte[5 + len];
        out[0] = (byte) tag;
        out[1] = (byte) (0x80 | ((len >> 21) & 0x7F));
        out[2] = (byte) (0x80 | ((len >> 14) & 0x7F));
        out[3] = (byte) (0x80 | ((len >> 7) & 0x7F));
        out[4] = (byte) (len & 0x7F);
        System.arraycopy(body, 0, out, 5, len);
        return out;
    }

    static byte[] box(String type, byte[]... parts) {
        byte[] body = concat(parts);
        return concat(u32(8 + body.length), ascii(type), body);
    }

    static byte[] fullBox(String type, int version, int flags, byte[] body) {
        return box(type, new byte[] { (byte) version, (byte) (flags >> 16), (byte) (flags >> 8), (byte) flags }, body);
    }

    static byte[] concat(byte[]... parts) {
        int n = 0;
        for (byte[] p : parts) n += p.length;
        byte[] out = new byte[n];
        int o = 0;
        for (byte[] p : parts) { System.arraycopy(p, 0, out, o, p.length); o += p.length; }
        return out;
    }

    static byte[] ascii(String s) { return s.getBytes(StandardCharsets.US_ASCII); }
    static byte[] u16(int v) { return new byte[] { (byte) (v >> 8), (byte) v }; }
    static byte[] u32(long v) { return new byte[] { (byte) (v >> 24), (byte) (v >> 16), (byte) (v >> 8), (byte) v }; }
    static byte[] u64(long v) { return concat(u32(v >>> 32), u32(v & 0xFFFFFFFFL)); }

    /**
     * Length of the valid prefix of a (possibly torn) fragmented MP4: top-level boxes are
     * walked and the first one that runs past the end is dropped, together with a moof whose
     * mdat is missing.
     */
    public static long validPrefixLength(long fileLength, BoxReader reader) throws IOException {
        long pos = 0;
        long lastGood = 0;
        byte[] hdr = new byte[8];
        while (pos + 8 <= fileLength) {
            reader.read(pos, hdr);
            long size = ((hdr[0] & 0xFFL) << 24) | ((hdr[1] & 0xFFL) << 16) | ((hdr[2] & 0xFFL) << 8) | (hdr[3] & 0xFFL);
            String type = new String(hdr, 4, 4, StandardCharsets.US_ASCII);
            if (size < 8 || pos + size > fileLength) break;
            pos += size;
            if (!"moof".equals(type)) lastGood = pos; // a moof only counts once its mdat is whole
        }
        return lastGood;
    }

    /** Random access for {@link #validPrefixLength}. */
    public interface BoxReader {
        void read(long pos, byte[] into) throws IOException;
    }
}
