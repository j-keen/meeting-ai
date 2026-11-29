// pcm-worklet.js - AudioWorkletProcessor that batches mono Float32 input into ~100 ms
// Int16 PCM chunks at 24 kHz (resampling when the device opens at 48 kHz / 44.1 kHz).
// Runs on the audio rendering thread, so capture keeps flowing while the page is in
// the background (main-thread timers are throttled there).

const TARGET_RATE = 24000;

class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetRate = TARGET_RATE;
    this.ratio = sampleRate / this.targetRate;
    this.chunkSize = Math.round(this.targetRate / 10); // 100 ms at 24 kHz (2400 samples)
    this.buffer = new Int16Array(this.chunkSize);
    this.offset = 0;
    this.phase = 0;
    this.lastSample = 0;
    this.enabled = true;
    this.port.onmessage = (e) => {
      if (e.data === 'pause') this.enabled = false;
      else if (e.data === 'resume') this.enabled = true;
    };
  }

  _pushSample(s) {
    const clamped = Math.max(-1, Math.min(1, s));
    this.buffer[this.offset++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    if (this.offset >= this.chunkSize) {
      this.port.postMessage(this.buffer.buffer.slice(0));
      this.offset = 0;
    }
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || !this.enabled) return true;
    const channel = input[0];
    if (Math.abs(this.ratio - 1) < 1e-4) {
      for (let i = 0; i < channel.length; i++) {
        this._pushSample(channel[i]);
      }
      return true;
    }
    // Linear resampling from device sampleRate (e.g. 48000 / 44100) to 24000 Hz
    const len = channel.length;
    let pos = this.phase;
    while (pos < len) {
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = idx === 0 && pos < 0 ? this.lastSample : channel[idx];
      const s1 = idx + 1 < len ? channel[idx + 1] : channel[len - 1];
      this._pushSample(s0 + (s1 - s0) * frac);
      pos += this.ratio;
    }
    this.phase = pos - len;
    if (len > 0) this.lastSample = channel[len - 1];
    return true;
  }
}

registerProcessor('pcm-capture', PcmCaptureProcessor);
