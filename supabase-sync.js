// supabase-sync.js — Data sync between localStorage and Supabase

(function () {
  const STORAGE_KEY = 'meeting-ai-data';

  function loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : { meetings: [], settings: {} };
      if (!parsed || typeof parsed !== 'object') return { meetings: [], settings: {} };
      if (!Array.isArray(parsed.meetings)) parsed.meetings = [];
      return parsed;
    } catch {
      return { meetings: [], settings: {} };
    }
  }

  function saveLocal(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (err) {
      console.warn('[sync] Local save failed:', err?.message || err);
    }
  }

  function parseDurationSeconds(dur) {
    if (typeof dur === 'number' && Number.isFinite(dur)) return Math.max(0, Math.floor(dur));
    if (typeof dur !== 'string') return 0;
    const trimmed = dur.trim();
    if (!trimmed) return 0;
    if (/^\d+:\d{1,2}(:\d{1,2})?$/.test(trimmed)) {
      const parts = trimmed.split(':').map((n) => parseInt(n, 10) || 0);
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      return parts[0] * 60 + parts[1];
    }
    const minMatch = trimmed.match(/^(\d+)\s*m$/i);
    if (minMatch) return parseInt(minMatch[1], 10) * 60;
    const sec = parseInt(trimmed, 10);
    return Number.isFinite(sec) && sec > 0 ? sec : 0;
  }

  function formatDurationFromSeconds(totalSeconds) {
    const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    if (!sec) return '';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  // Speaker diarization (diarize.js): the meetings table has no speakers column, so each
  // labelled line carries its speaker's display name inside the transcript JSON and the pull
  // rebuilds meeting.speakers from it (otherwise another device shows raw 'S1' / 'S2').
  function withSpeakerNames(m) {
    const lines = Array.isArray(m && m.transcript) ? m.transcript : [];
    const sp = Array.isArray(m && m.speakers) ? m.speakers : [];
    if (!sp.length) return lines.map(function (l) { if (!l || !l.speaker) return l; const c = Object.assign({}, l); delete c.speaker; delete c.speakerName; return c; });
    const names = new Map(sp.filter(Boolean).map(function (x) { return [x.id, x.name || x.id]; }));
    return lines.map(function (l) {
      return l && l.speaker ? Object.assign({}, l, { speakerName: names.get(l.speaker) || l.speaker }) : l;
    });
  }

  function speakersFromLines(lines) {
    const seen = new Map();
    (Array.isArray(lines) ? lines : []).forEach(function (l) {
      if (l && l.speaker && !seen.has(l.speaker)) seen.set(l.speaker, l.speakerName || l.speaker);
    });
    if (!seen.size) return {};
    return { speakers: Array.from(seen, function (e) { return { id: e[0], name: e[1] }; }) };
  }

  /**
   * Save meeting to Supabase cloud
   */
  window.saveMeetingWithSync = async function (meetingData) {
    const client = window.getSupabaseClient && window.getSupabaseClient();
    if (!client) return;

    const user = window.getSupabaseUser ? await window.getSupabaseUser() : null;
    if (!user) return;

    try {
      // Settings (including the user's personal Gemini API key) are never synced to
      // Supabase — only meeting data is uploaded here. Defensive delete in case a caller
      // ever merges settings fields into meetingData before calling this.
      const payload = {
        id: meetingData.id,
        user_id: user.id,
        title: meetingData.title,
        transcript: withSpeakerNames(meetingData),
        analysis: meetingData.analysisHistory || [],
        tags: meetingData.tags || [],
        meeting_type: meetingData.meetingType || '',
        language: meetingData.language || 'ko',
        duration: parseDurationSeconds(meetingData.duration),
        star_rating: meetingData.starRating || 0,
        memos: meetingData.memos || [],
        chat_history: meetingData.chatHistory || [],
        updated_at: new Date().toISOString(),
      };
      delete payload.geminiApiKey;

      const { error } = await client.from('meetings').upsert(payload);

      if (error) {
        console.error('[sync] Upload failed:', error.message);
      } else {
        console.log('[sync] Meeting uploaded');
      }
    } catch (err) {
      console.error('[sync] Upload error:', err);
    }
  };

  /**
   * Load meetings from Supabase cloud and merge into local storage
   */
  // Delete a meeting remotely (used when the user discards a meeting that was already autosaved).
  window.deleteMeetingWithSync = async function (meetingId) {
    try {
      const client = window.getSupabaseClient && window.getSupabaseClient();
      const user = window.getSupabaseUser ? await window.getSupabaseUser() : null;
      if (!client || !user || !meetingId) return;
      await client.from('meetings').delete().eq('id', meetingId).eq('user_id', user.id);
    } catch (err) {
      console.warn('[Sync] delete failed:', err.message);
    }
  };

  window.loadFromCloud = async function () {
    const client = window.getSupabaseClient && window.getSupabaseClient();
    if (!client) return;

    const user = window.getSupabaseUser ? await window.getSupabaseUser() : null;
    if (!user) return;

    const syncStatus = document.getElementById('syncStatus');
    if (syncStatus) syncStatus.textContent = '동기화 중...';

    try {
      const { data, error } = await client
        .from('meetings')
        .select('*')
        .eq('user_id', user.id)
        .is('deleted_at', null)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('[sync] Cloud load failed:', error.message);
        if (syncStatus) syncStatus.textContent = '동기화 실패: ' + error.message;
        return;
      }

      if (!data || data.length === 0) {
        if (syncStatus) syncStatus.textContent = '클라우드에 회의 데이터가 없습니다.';
        return;
      }

      // Merge with local data using meeting-ai-data structure
      const local = loadLocal();
      const localIds = new Set(local.meetings.map((m) => m.id));

      let added = 0;
      for (const remote of data) {
        if (!localIds.has(remote.id)) {
          local.meetings.push({
            id: remote.id,
            title: remote.title,
            startTime: new Date(remote.created_at).getTime(),
            duration: formatDurationFromSeconds(remote.duration),
            transcript: remote.transcript || [],
            ...speakersFromLines(remote.transcript),
            analysisHistory: remote.analysis || [],
            tags: remote.tags || [],
            meetingType: remote.meeting_type || '',
            language: remote.language || 'ko',
            starRating: remote.star_rating || 0,
            memos: remote.memos || [],
            chatHistory: remote.chat_history || [],
            createdAt: new Date(remote.created_at).getTime(),
            updatedAt: remote.updated_at ? new Date(remote.updated_at).getTime() : Date.now(),
          });
          added++;
        }
      }

      if (added > 0) {
        saveLocal(local);
        console.log(`[sync] Added ${added} meetings from cloud`);
        if (syncStatus) syncStatus.textContent = `${added}개 회의를 클라우드에서 불러왔습니다.`;
        // Refresh history if available
        window.dispatchEvent(new CustomEvent('meetingai:cloud-sync'));
      } else {
        if (syncStatus) syncStatus.textContent = `클라우드와 동기화 완료 (${data.length}개 회의, 모두 로컬에 있음)`;
      }
    } catch (err) {
      console.error('[sync] Cloud load error:', err);
      if (syncStatus) syncStatus.textContent = '동기화 오류: ' + err.message;
    }
  };

  /**
   * Subscribe to realtime changes
   */
  let realtimeSyncTimer = null;

  function subscribeToChanges() {
    const client = window.getSupabaseClient && window.getSupabaseClient();
    if (!client) return;

    client
      .channel('web-meetings')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'meetings' },
        (payload) => {
          console.log('[sync] Realtime change:', payload.eventType);
          clearTimeout(realtimeSyncTimer);
          realtimeSyncTimer = setTimeout(() => {
            if (window.loadFromCloud) window.loadFromCloud();
            else window.dispatchEvent(new CustomEvent('meetingai:cloud-sync'));
          }, 500);
        }
      )
      .subscribe();
  }

  // Auto-subscribe on load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', subscribeToChanges);
  } else {
    subscribeToChanges();
  }
})();
