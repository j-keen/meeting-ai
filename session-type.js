// session-type.js - "Is this a 1:1 conversation?" for the pocket mode and the live-analysis gate.
//
// The preset owner (quick-presets.js) exposes getActivePresetType(). Until that helper exists
// (or if it throws), fall back to the quick preset last applied (settings.activeQuickPreset,
// valid only while its prompt is still the active one) and then to settings.meetingPreset.

import * as quickPresets from './quick-presets.js';
import { state } from './event-bus.js';
import { loadSettings } from './storage.js';

/** Preset ids / types that mean "1:1 대화" (record now, read later). */
export const ONE_ON_ONE_TYPES = new Set(['one_on_one', 'oneonone', '1on1', 'conversation']);

function fallbackType() {
  const s = state.settings || {};
  // settings.js rebuilds state.settings from a key whitelist on load, so also check storage.
  let a = s.activeQuickPreset;
  if (a === undefined) { try { a = loadSettings().activeQuickPreset; } catch { a = null; } }
  if (a && a.id && (!a.prompt || a.prompt === s.customPrompt)) return a.id;
  return s.meetingPreset || null;
}

/** The current session type id (preset id or style id), or null. */
export function currentSessionType() {
  let helper = null;
  try { helper = /** @type {any} */ (quickPresets).getActivePresetType; } catch { helper = null; } // strict test mocks throw
  if (typeof helper === 'function') {
    try {
      const v = helper();
      if (v) return typeof v === 'string' ? v : (v.type || v.id || null);
    } catch { /* fall back */ }
  }
  return fallbackType();
}

export function isOneOnOneType(type) {
  return !!type && ONE_ON_ONE_TYPES.has(String(type));
}

/** 1:1 sessions record only: no live analysis, no whispers, pocket-mode overlay. */
export function isOneOnOneSession() {
  return isOneOnOneType(currentSessionType());
}
