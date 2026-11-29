// supabase-client.js — Supabase client + auth for web

(function () {
  const SUPABASE_URL = 'https://redfpvmnvqzlkpasjuax.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJlZGZwdm1udnF6bGtwYXNqdWF4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQxMDE0OTMsImV4cCI6MjA4OTY3NzQ5M30.KMsQ4qvypkJ-L1ILIQ6ZpIJJeuvZvqUI8W_4zA3p3TI';

  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    window._supabaseClient = null;
    window.getSupabaseClient = function () { return null; };
    window.isSupabaseConfigured = function () { return false; };
    window.supabaseSignIn = async function () {};
    window.supabaseSignOut = async function () {};
    window.getSupabaseUser = async function () { return null; };
    window.updateAuthUI = function () {};
    return;
  }

  // 1. Create client
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: true,
      autoRefreshToken: true,
      persistSession: true,
    },
  });

  // 2. Register auth listener IMMEDIATELY after createClient
  client.auth.onAuthStateChange((event, session) => {
    console.log('[auth] event:', event, session?.user?.email || 'no user');
    updateAuthUI(session?.user || null);
    if (event === 'SIGNED_IN' && session?.user) {
      if (window.loadFromCloud) window.loadFromCloud();
    }
  });

  // Expose globally
  window._supabaseClient = client;
  window.getSupabaseClient = function () { return client; };
  window.isSupabaseConfigured = function () { return true; };

  // Sign-in errors go to the app's in-app dialog (ui/dialogs.js sets
  // window.appDialogs once the modules load); native alert is the fallback.
  function showLoginError(message) {
    var d = window.appDialogs;
    if (d && typeof d.authError === 'function') d.authError(message);
    else alert('로그인 실패: ' + message);
  }

  // Auth functions
  window.supabaseSignIn = async function () {
    // Native app: open OAuth in Chrome Custom Tab instead of WebView redirect
    if (window.__nativeBridge?.isNative && window.ReactNativeWebView) {
      var nativeRedirect = 'com.meetingai.webview://auth/callback';
      const { data, error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: nativeRedirect,
          skipBrowserRedirect: true,
        },
      });
      if (error) { showLoginError(error.message); return; }
      if (data?.url) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'googleLogin', url: data.url, redirectUrl: nativeRedirect
        }));
      }
      return;
    }
    // Browser: normal OAuth redirect
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin + window.location.pathname,
      },
    });
    if (error) showLoginError(error.message);
  };

  window.supabaseSignOut = async function () {
    await client.auth.signOut();
    updateAuthUI(null);
  };

  window.getSupabaseUser = async function () {
    const { data: { user } } = await client.auth.getUser();
    return user;
  };

  // UI update (exposed globally for native bridge callback)
  window.updateAuthUI = updateAuthUI;
  // Classic script — cannot import from utils.js; this is the one permitted duplicate.
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }
  function safeHttpUrl(url) {
    if (typeof url !== 'string' || !url) return '';
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href;
    } catch { /* invalid or non-http URL */ }
    return '';
  }
  function updateAuthUI(user) {
    // Header button
    const btn = document.getElementById('btnAuth');
    if (btn) {
      if (user) {
        const name = escapeHtml(user.user_metadata?.full_name || user.email || '사용자');
        const avatar = safeHttpUrl(user.user_metadata?.avatar_url);
        btn.innerHTML = avatar
          ? `<img src="${escapeHtml(avatar).replace(/"/g, '&quot;')}" style="width:24px;height:24px;border-radius:50%;vertical-align:middle;margin-right:4px">${name}`
          : name;
        btn.onclick = window.supabaseSignOut;
        btn.title = '클릭하면 로그아웃';
      } else {
        btn.textContent = '로그인';
        btn.onclick = window.supabaseSignIn;
        btn.title = '로그인';
      }
    }

    // Settings Account tab
    const accountInfo = document.getElementById('accountInfo');
    const accountLoginBtn = document.getElementById('btnAccountLogin');
    if (accountInfo && accountLoginBtn) {
      if (user) {
        const name = escapeHtml(user.user_metadata?.full_name || user.email || '사용자');
        const avatar = safeHttpUrl(user.user_metadata?.avatar_url);
        accountInfo.innerHTML = `
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
            ${avatar ? `<img src="${escapeHtml(avatar).replace(/"/g, '&quot;')}" style="width:36px;height:36px;border-radius:50%;">` : ''}
            <div>
              <div style="font-weight:600;">${name}</div>
              <div class="text-muted" style="font-size:12px;">${escapeHtml(user.email || '')}</div>
            </div>
          </div>`;
        accountLoginBtn.textContent = '로그아웃';
        accountLoginBtn.onclick = window.supabaseSignOut;
      } else {
        accountInfo.innerHTML = '<p class="text-muted">Google 로그인하면 모바일 앱과 회의록이 자동 동기화됩니다.</p>';
        accountLoginBtn.textContent = 'Google로 로그인';
        accountLoginBtn.onclick = window.supabaseSignIn;
      }
    }
  }
})();
