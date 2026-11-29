import { describe, it, expect, vi, beforeEach } from 'vitest';
import { escapeHtml, formatTime } from '../utils.js';
import { applyBackup } from '../backup.js';
import { loadCategories } from '../storage.js';
import { createKeyboardEngine } from '../stt-keyboard.js';
import * as wakeLock from '../wake-lock.js';

describe('bugfix regressions', () => {
  describe('utils.js', () => {
    it('escapeHtml escapes quotes and handles null/undefined', () => {
      expect(escapeHtml(`"a" 'b' <c> &`)).toBe('&quot;a&quot; &#39;b&#39; &lt;c&gt; &amp;');
      expect(escapeHtml(null)).toBe('');
      expect(escapeHtml(undefined)).toBe('');
    });

    it('formatTime clamps negative values to 00:00', () => {
      expect(formatTime(-5000)).toBe('00:00');
      expect(formatTime(NaN)).toBe('00:00');
      expect(formatTime(65000)).toBe('01:05');
    });
  });

  describe('backup.js', () => {
    it('applyBackup rolls back previous data if setItem throws mid-restore', () => {
      const backing = new Map([
        ['meeting-ai-data', '{"meetings":[{"id":"old"}]}'],
        ['meeting-custom', 'keep-me'],
      ]);
      let writes = 0;
      const flakyStore = {
        get length() { return backing.size; },
        key(i) { return Array.from(backing.keys())[i] ?? null; },
        getItem(k) { return backing.has(k) ? backing.get(k) : null; },
        removeItem(k) { backing.delete(k); },
        setItem(k, v) {
          writes++;
          if (writes === 2) {
            const err = new Error('Quota exceeded');
            err.name = 'QuotaExceededError';
            throw err;
          }
          backing.set(k, v);
        },
      };

      expect(() => applyBackup({
        'meeting-ai-data': '{"meetings":[{"id":"new"}]}',
        'meeting-extra': 'boom',
      }, flakyStore)).toThrow('Quota exceeded');

      expect(backing.get('meeting-ai-data')).toBe('{"meetings":[{"id":"old"}]}');
      expect(backing.get('meeting-custom')).toBe('keep-me');
      expect(backing.has('meeting-extra')).toBe(false);
    });
  });

  describe('storage.js', () => {
    beforeEach(() => {
      localStorage.clear();
    });

    it('loadCategories returns cloned default objects', () => {
      const first = loadCategories();
      first[0].name = 'MUTATED';
      const second = loadCategories();
      expect(second[0].name).not.toBe('MUTATED');
    });
  });

  describe('stt-keyboard.js', () => {
    it('re-enables textarea and send button after pause() -> stop() -> start()', () => {
      document.body.innerHTML = `
        <div id="kbSttBar" hidden>
          <textarea id="kbSttInput"></textarea>
          <button id="kbSttSend">Send</button>
        </div>
      `;
      const engine = createKeyboardEngine();
      engine.start(() => {}, () => {}, () => {});
      engine.pause();
      const input = document.getElementById('kbSttInput');
      const btn = document.getElementById('kbSttSend');
      expect(input.disabled).toBe(true);
      expect(btn.disabled).toBe(true);

      engine.stop();
      expect(input.disabled).toBe(false);
      expect(btn.disabled).toBe(false);

      engine.start(() => {}, () => {}, () => {});
      expect(input.disabled).toBe(false);
      expect(btn.disabled).toBe(false);
      engine.stop();
    });
  });

  describe('wake-lock.js', () => {
    it('releases sentinel immediately if release() was called while acquire() was pending', async () => {
      let resolveReq;
      const mockSentinel = {
        release: vi.fn().mockResolvedValue(undefined),
        addEventListener: vi.fn(),
      };
      Object.defineProperty(navigator, 'wakeLock', {
        configurable: true,
        value: {
          request: vi.fn(() => new Promise((r) => { resolveReq = r; })),
        },
      });

      const acquirePromise = wakeLock.acquire();
      await wakeLock.release();
      resolveReq(mockSentinel);
      const acquired = await acquirePromise;

      expect(acquired).toBe(false);
      expect(mockSentinel.release).toHaveBeenCalledTimes(1);
      expect(wakeLock.isHeld()).toBe(false);
    });
  });
});
