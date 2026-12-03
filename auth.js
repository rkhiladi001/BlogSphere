/* RK BlogSphere - standalone sign-in, sign-up, recovery and secure QR pairing */
(() => {
  'use strict';
  const cfg = window.BLOGSPHERE_CONFIG || {};
  const $ = id => document.getElementById(id);
  let db = null;
  let qrActive = false;
  let qrChallenge = null;
  let currentMode = 'login';
  let accessMode = 'password';

  function setMessage(id, text, kind = '') {
    const el = $(id); if (!el) return;
    el.textContent = text || '';
    el.className = el.className.replace(/\b(error|success)\b/g, '').trim();
    if (kind) el.classList.add(kind);
  }
  function client() {
    if (db) return db;
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) throw new Error('Supabase config missing. Check config.js.');
    db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    return db;
  }
  function nextPath() {
    const params = new URLSearchParams(location.search);
    const raw = params.get('next') || params.get('returnTo') || 'index.html';
    try {
      const url = new URL(raw, location.origin);
      if (url.origin !== location.origin || url.pathname.includes('..')) return 'index.html';
      const path = url.pathname.split('/').pop() || 'index.html';
      if (!/^[a-z0-9_ -]+\.html$/i.test(path)) return 'index.html';
      return path + url.search + url.hash;
    } catch { return 'index.html'; }
  }
  async function afterLogin(session) {
    let role = 'user';
    if (session?.user) {
      const { data } = await client().from('profiles').select('role').eq('id', session.user.id).maybeSingle();
      role = data?.role || 'user';
    }
    let destination = nextPath();
    if (destination.startsWith('phase5-admin.html') && role !== 'super_admin') destination = 'phase4-account.html';
    if (destination.startsWith('phase6-analytics.html') && role !== 'super_admin') destination = 'phase4-account.html';
    if (destination.startsWith('write.html') && !['contributor','author','editor','admin','super_admin'].includes(role)) destination = 'phase4-account.html';
    location.replace(destination);
  }
  function setMode(mode) {
    currentMode = mode === 'signup' ? 'signup' : 'login';
    $('loginTab').classList.toggle('active', currentMode === 'login');
    $('signupTab').classList.toggle('active', currentMode === 'signup');
    $('loginTab').setAttribute('aria-selected', String(currentMode === 'login'));
    $('signupTab').setAttribute('aria-selected', String(currentMode === 'signup'));
    $('nameField').hidden = currentMode !== 'signup';
    $('fullName').required = currentMode === 'signup';
    $('authTitle').textContent = currentMode === 'signup' ? 'Create Your Account' : 'Welcome Back!';
    $('authIntro').textContent = currentMode === 'signup' ? 'Join the RK BlogSphere community and start exploring.' : 'Sign in to continue to your RK BlogSphere account.';
    $('submitButton').textContent = currentMode === 'signup' ? 'Create Account' : 'Sign In';
    $('password').autocomplete = currentMode === 'signup' ? 'new-password' : 'current-password';
    setMessage('authMessage', '');
  }
  function setAccessMode(mode) {
    accessMode = mode === 'qr' ? 'qr' : 'password';
    $('passwordAuthPanel').hidden = accessMode !== 'password';
    $('qrLoginPanel').hidden = accessMode !== 'qr';
    $('passwordLoginMode').classList.toggle('selected', accessMode === 'password');
    $('qrLoginMode').classList.toggle('selected', accessMode === 'qr');
    if (accessMode !== 'qr') stopQr();
  }
  function showAux(panelId) {
    ['forgotPasswordPanel','forgotUserIdPanel','resetPasswordPanel'].forEach(id => { $(id).hidden = id !== panelId; });
    $('passwordAuthPanel').hidden = true;
    $('qrLoginPanel').hidden = true;
    $('authRecoveryLinks').hidden = true;
    $('authTitle').textContent = '';
    $('authIntro').textContent = '';
  }
  async function loadBrand() {
    try {
      const { data, error } = await client().from('site_settings').select('key,value').in('key',['site_name','site_logo_url']);
      if (error) return;
      const settings = Object.fromEntries((data || []).map(row => [row.key, row.value]));
      const logoValue = settings.site_logo_url;
      const logoUrl = typeof logoValue === 'string' ? logoValue : '';
      document.querySelectorAll('[data-rk-site-logo]').forEach(img => { if (logoUrl) img.src = logoUrl; });
      const brand = document.querySelector('.auth-brand strong');
      if (brand && typeof settings.site_name === 'string' && settings.site_name.trim()) brand.textContent = settings.site_name;
    } catch (e) { console.debug('Logo setting not loaded on auth page:', e); }
  }

  $('loginTab').addEventListener('click', () => setMode('login'));
  $('signupTab').addEventListener('click', () => setMode('signup'));
  $('passwordLoginMode').addEventListener('click', () => setAccessMode('password'));
  $('qrLoginMode').addEventListener('click', () => setAccessMode('qr'));
  $('forgotPasswordLink').addEventListener('click', () => showAux('forgotPasswordPanel'));
  $('forgotUserIdLink').addEventListener('click', () => showAux('forgotUserIdPanel'));
  document.querySelectorAll('[data-auth-back]').forEach(button => button.addEventListener('click', () => {
    ['forgotPasswordPanel','forgotUserIdPanel','resetPasswordPanel'].forEach(id => { $(id).hidden = true; });
    $('authRecoveryLinks').hidden = false;
    $('passwordAuthPanel').hidden = false;
    setAccessMode('password');
    setMode(currentMode);
  }));

  $('authForm').addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('submitButton');
    button.disabled = true;
    setMessage('authMessage','Connecting securely...');
    try {
      const email = $('email').value.trim();
      const password = $('password').value;
      let result;
      if (currentMode === 'signup') {
        const fullName = $('fullName').value.trim();
        if (fullName.length < 2) throw new Error('Please enter your full name.');
        result = await client().auth.signUp({ email, password, options: { data: { full_name: fullName }, emailRedirectTo: `${location.origin}/auth.html` } });
      } else {
        result = await client().auth.signInWithPassword({ email, password });
      }
      if (result.error) throw result.error;
      if (currentMode === 'signup' && !result.data.session) {
        setMessage('authMessage','Account created. Please verify your email, then return here to sign in.','success');
        setMode('login');
        return;
      }
      await afterLogin(result.data.session);
    } catch (error) {
      setMessage('authMessage', error.message || 'Authentication failed. Please try again.','error');
    } finally { button.disabled = false; }
  });

  $('forgotPasswordForm').addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('sendResetLink'); button.disabled = true;
    try {
      const email = $('recoveryEmail').value.trim();
      const { error } = await client().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth.html?mode=recovery` });
      if (error) throw error;
      setMessage('forgotPasswordMessage','If this email is registered, a secure reset link will be sent.','success');
    } catch (error) { setMessage('forgotPasswordMessage',error.message,'error'); }
    finally { button.disabled = false; }
  });

  $('resetPasswordForm').addEventListener('submit', async event => {
    event.preventDefault();
    const next = $('newPassword').value;
    if (next !== $('confirmNewPassword').value) { setMessage('resetPasswordMessage','Passwords do not match.','error'); return; }
    const button = $('saveNewPassword'); button.disabled = true;
    try {
      const { error } = await client().auth.updateUser({ password: next });
      if (error) throw error;
      setMessage('resetPasswordMessage','Your password has been updated. You can now continue.','success');
      setTimeout(() => location.replace('phase4-account.html'), 1200);
    } catch (error) { setMessage('resetPasswordMessage',error.message,'error'); }
    finally { button.disabled = false; }
  });

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  function stopQr() { qrActive = false; qrChallenge = null; if ($('qrCode')) $('qrCode').innerHTML = ''; }
  async function startQr() {
    stopQr();
    if (!window.QRCode) { setMessage('qrStatus','QR generator could not load. Check your internet connection.','error'); return; }
    const button = $('startQrButton'); button.disabled = true; button.textContent = 'Creating secure QR...';
    try {
      const { data, error } = await client().functions.invoke('qr-auth',{body:{action:'start'}});
      if (error) {
        let detail = error.message || 'Request failed';
        try {
          const response = error.context;
          if (response && typeof response.text === 'function') {
            const raw = await response.text();
            if (raw) {
              try { const parsed = JSON.parse(raw); detail = parsed.error || parsed.message || raw; }
              catch { detail = raw.slice(0, 260); }
            }
          }
        } catch (_) {}
        if (/Failed to send a request|fetch/i.test(detail)) {
          detail = 'QR service is unreachable. Confirm that the qr-auth Edge Function is deployed, its CORS SITE_URL/ALLOWED_ORIGINS include this website domain, and Supabase project URL/key in config.js are correct.';
        }
        throw new Error(detail);
      }
      if (!data?.challenge_token || !data?.approve_url) throw new Error(data?.error || 'QR login service is not configured yet.');
      qrChallenge = data.challenge_token;
      $('qrCode').innerHTML = '';
      new QRCode($('qrCode'), { text:data.approve_url, width:220, height:220, colorDark:'#172554', colorLight:'#ffffff', correctLevel:QRCode.CorrectLevel.H });
      setMessage('qrStatus','Scan this code with your phone camera. Sign in on the phone and approve the desktop login. Expires in about 2 minutes.','success');
      qrActive = true;
      pollQr(qrChallenge);
    } catch (error) {
      setMessage('qrStatus',error.message || 'Unable to create a QR code.','error');
    } finally { button.disabled = false; button.textContent = 'Generate New QR'; }
  }
  async function pollQr(token) {
    const stopAt = Date.now() + 125000;
    while (qrActive && qrChallenge === token && Date.now() < stopAt) {
      try {
        const { data, error } = await client().functions.invoke('qr-auth',{body:{action:'poll',challenge_token:token}});
        if (error) throw new Error('QR status check failed: ' + (error.message || 'Edge Function unavailable.'));
        if (data?.status === 'approved' && data?.token_hash) {
          qrActive = false;
          setMessage('qrStatus','Login approved. Signing you in...','success');
          const { data: verified, error: verifyError } = await client().auth.verifyOtp({ token_hash:data.token_hash, type:'magiclink' });
          if (verifyError) throw verifyError;
          await afterLogin(verified.session);
          return;
        }
        if (data?.status === 'expired' || data?.status === 'consumed') break;
      } catch (error) {
        setMessage('qrStatus',error.message || 'QR status check failed.','error');
        qrActive = false; return;
      }
      await sleep(2200);
    }
    if (qrActive && qrChallenge === token) {
      qrActive = false;
      setMessage('qrStatus','This QR code expired. Generate a new code to try again.','error');
    }
  }
  $('startQrButton').addEventListener('click', startQr);

  async function init() {
    try {
      const url = new URL(location.href);
      const mode = url.searchParams.get('mode');
      if (mode === 'signup') setMode('signup');
      if (mode === 'recovery' || /type=recovery/.test(location.hash)) showAux('resetPasswordPanel');
      const c = client();
      await loadBrand();
      c.auth.onAuthStateChange((event) => {
        if (event === 'PASSWORD_RECOVERY') showAux('resetPasswordPanel');
      });
      const { data } = await c.auth.getSession();
      if (data?.session && mode !== 'recovery') {
        setMessage('authMessage','You are already signed in. Opening your account...','success');
        await afterLogin(data.session);
      }
    } catch (error) { setMessage('authMessage',error.message,'error'); }
  }
  init();
})();
