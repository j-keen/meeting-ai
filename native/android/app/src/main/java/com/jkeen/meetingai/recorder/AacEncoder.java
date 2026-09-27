package com.jkeen.meetingai.recorder;

import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaCodecList;
import android.media.MediaFormat;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;

/**
 * PCM16 mono → AAC-LC (MediaCodec, synchronous) → fragmented MP4 file (Fmp4AacWriter).
 * Used from the capture thread only. Any codec failure disables recording for the run
 * (transcription keeps going).
 */
final class AacEncoder {
    private static final String TAG = "BgRecorder";
    private static final long TIMEOUT_US = 10_000;

    private final int sampleRate;
    private MediaCodec codec;
    private Fmp4AacWriter writer;
    private final MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
    private long samplesIn;
    private boolean failed;

    AacEncoder(File file, int sampleRate, int bitrate) throws IOException {
        this.sampleRate = sampleRate;
        MediaFormat format = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, sampleRate, 1);
        format.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
        format.setInteger(MediaFormat.KEY_BIT_RATE, bitrate);
        format.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
        String name = new MediaCodecList(MediaCodecList.REGULAR_CODECS).findEncoderForFormat(format);
        try {
            codec = name != null ? MediaCodec.createByCodecName(name) : MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
            codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            codec.start();
        } catch (RuntimeException e) {
            if (codec != null) codec.release();
            throw new IOException("AAC encoder unavailable: " + e.getMessage(), e);
        }
        writer = new Fmp4AacWriter(new FileOutputStream(file), sampleRate, 1, bitrate, 2.0);
    }

    void encode(byte[] pcm, int len) {
        if (failed) return;
        try {
            int off = 0;
            int misses = 0;
            while (off < len) {
                int idx = codec.dequeueInputBuffer(TIMEOUT_US);
                if (idx < 0) {
                    // A stuck codec must never stall the capture thread (it also feeds the STT).
                    if (++misses > 30) throw new IOException("encoder input stalled");
                    drain(false);
                    continue;
                }
                ByteBuffer in = codec.getInputBuffer(idx);
                if (in == null) continue;
                in.clear();
                int n = Math.min(in.remaining(), len - off);
                n -= n % 2;
                in.put(pcm, off, n);
                long ptsUs = samplesIn * 1_000_000L / sampleRate;
                codec.queueInputBuffer(idx, 0, n, ptsUs, 0);
                samplesIn += n / 2;
                off += n;
            }
            drain(false);
        } catch (RuntimeException | IOException e) {
            fail(e);
        }
    }

    /** Flush the codec and close the file. Safe to call more than once. */
    void finish() {
        if (codec == null) return;
        try {
            if (!failed) {
                int idx = codec.dequeueInputBuffer(TIMEOUT_US * 10);
                if (idx >= 0) {
                    codec.queueInputBuffer(idx, 0, 0, samplesIn * 1_000_000L / sampleRate, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                    drain(true);
                }
            }
        } catch (RuntimeException | IOException e) {
            Log.w(TAG, "encoder flush failed", e);
        }
        try { codec.stop(); } catch (RuntimeException ignored) { /* already broken */ }
        codec.release();
        codec = null;
        try { writer.close(); } catch (IOException e) { Log.w(TAG, "close failed", e); }
    }

    private void drain(boolean untilEos) throws IOException {
        long deadline = System.currentTimeMillis() + 2000;
        while (true) {
            int idx = codec.dequeueOutputBuffer(info, untilEos ? TIMEOUT_US : 0);
            if (idx == MediaCodec.INFO_TRY_AGAIN_LATER) {
                if (!untilEos || System.currentTimeMillis() > deadline) return;
                continue;
            }
            if (idx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                ByteBuffer csd = codec.getOutputFormat().getByteBuffer("csd-0");
                if (csd != null) {
                    byte[] asc = new byte[csd.remaining()];
                    csd.get(asc);
                    writer.setAudioSpecificConfig(asc);
                }
                continue;
            }
            if (idx < 0) continue;
            ByteBuffer out = codec.getOutputBuffer(idx);
            boolean eos = (info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0;
            if (out != null && info.size > 0) {
                byte[] b = new byte[info.size];
                out.position(info.offset);
                out.get(b, 0, info.size);
                if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) writer.setAudioSpecificConfig(b);
                else writer.addFrame(b);
            }
            codec.releaseOutputBuffer(idx, false);
            if (eos) return;
        }
    }

    private void fail(Exception e) {
        Log.w(TAG, "AAC encoding stopped for this run", e);
        failed = true;
    }
}
