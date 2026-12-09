(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  let mode = params.get('mode') === 'signup' ? 'signup' : 'login';
  let db = null;
  let alreadySignedIn = false;

  function getClient() {
    const cfg = window.BLOGSPHERE_CONFIG || {};
    if (typeof window.getRKSupabaseClient === 'function') return window.getRKSupabaseClient();
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return null;
    window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    return window.RK_SUPABASE_CLIENT;
  }

  function setMessage(text, kind = '') {
    const node = $('authMessage');
    if (!node) return;
    node.textContent = text || '';
    node.className = `auth-message${kind ? ` is-${kind}` : ''}`;
  }

  function setMode(nextMode, updateUrl = true) {
    mode = nextMode === 'signup' ? 'signup' : 'login';
    const signup = mode === 'signup';
    $('fullNameField').hidden = !signup;
    $('fullName').required = signup;
    $('password').autocomplete = signup ? 'new-password' : 'current-password';
    $('loginTab').classList.toggle('is-active', !signup);
    $('signupTab').classList.toggle('is-active', signup);
    $('loginTab').setAttribute('aria-selected', String(!signup));
    $('signupTab').setAttribute('aria-selected', String(signup));
    $('authTitle').textContent = signup ? 'Join the conversation.' : 'Welcome back.';
    $('authSubtitle').textContent = signup
      ? 'Create your free account and become part of the BlogSphere community.'
      : 'Sign in to continue your reading journey.';
    $('authSubmit').innerHTML = signup ? 'Create my account <span aria-hidden="true">→</span>' : 'Sign In <span aria-hidden="true">→</span>';
    $('authSwitchCopy').innerHTML = signup
      ? 'Already part of RK BlogSphere? <button id="switchMode" type="button">Sign In</button>'
      : 'New to RK BlogSphere? <button id="switchMode" type="button">Create an account</button>';
    setMessage('');
    if (updateUrl) history.replaceState({}, '', `${location.pathname}?mode=${mode}`);
    document.title = `${signup ? 'Create Account' : 'Sign In'} | RK BlogSphere`;
  }

  function safeReturnPath() {
    let value = '';
    try {
      value = localStorage.getItem('rkb_after_login') || '';
    } catch (_) {}
    if (!value || value === 'auth.html' || value.startsWith('/') || value.includes('..') || value.includes('://')) return 'index.html';
    if (!/^[a-z0-9_./-]+\.html(?:[?#][^\s]*)?$/i.test(value)) return 'index.html';
    return value;
  }

  function finishSignIn() {
    const destination = safeReturnPath();
    try { localStorage.removeItem('rkb_after_login'); } catch (_) {}
    location.replace(destination);
  }

  async function submit(event) {
    event.preventDefault();
    if (alreadySignedIn) {
      finishSignIn();
      return;
    }
    setMessage('');

    const email = $('email').value.trim();
    const password = $('password').value;
    const fullName = $('fullName').value.trim();

    if (!email || !password) {
      setMessage('Please enter your email address and password.', 'error');
      return;
    }
    if (mode === 'signup' && fullName.length < 2) {
      setMessage('Please enter your full name.', 'error');
      $('fullName').focus();
      return;
    }

    if (!db) {
      setMessage('Supabase connection is unavailable. Check config.js and reload this page. The sign-in screen is open, but authentication cannot continue until the connection is restored.', 'error');
      return;
    }

    const button = $('authSubmit');
    button.disabled = true;
    button.textContent = mode === 'signup' ? 'Creating account…' : 'Signing in…';

    try {
      let result;
      if (mode === 'signup') {
        result = await db.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } }
        });
      } else {
        result = await db.auth.signInWithPassword({ email, password });
      }

      if (result.error) throw result.error;

      const session = result.data?.session;
      if (mode === 'signup' && !session) {
        setMode('login', true);
        $('email').value = email;
        $('password').value = '';
        setMessage('Your account has been created. Please verify your email using the message sent to your inbox, then sign in.', 'success');
        return;
      }
      if (!session?.user) throw new Error('No active session was returned. Verify your email address and try again.');

      setMessage('Signed in successfully. Opening your page…', 'success');
      finishSignIn();
    } catch (error) {
      console.error('RK BlogSphere authentication error:', error);
      setMessage(error?.message || 'Authentication failed. Please try again.', 'error');
    } finally {
      button.disabled = false;
      button.innerHTML = mode === 'signup' ? 'Create my account <span aria-hidden="true">→</span>' : 'Sign In <span aria-hidden="true">→</span>';
    }
  }

  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest('#loginTab')) setMode('login');
    else if (target.closest('#signupTab')) setMode('signup');
    else if (target.closest('#switchMode')) setMode(mode === 'signup' ? 'login' : 'signup');
  });

  $('rkAuthForm').addEventListener('submit', submit);
  $('authYear').textContent = new Date().getFullYear();
  setMode(mode, false);

  try {
    db = getClient();
    if (!db) setMessage('The sign-in form is ready, but the Supabase client could not be initialized. Check config.js and the Supabase script connection.', 'error');
    else {
      db.auth.getSession().then(({ data, error }) => {
        if (error) console.warn('Could not check existing session:', error.message);
        if (data?.session?.user) {
          alreadySignedIn = true;
          $('email').disabled = true;
          $('password').disabled = true;
          $('fullName').disabled = true;
          $('authSubmit').textContent = 'Continue to BlogSphere →';
          setMessage('You are already signed in. Continue to your requested page.', 'success');
        }
      }).catch(error => console.warn('Session check failed:', error));
    }
  } catch (error) {
    console.error('Supabase client initialization failed:', error);
    setMessage(error?.message || 'Unable to initialize Supabase. Check config.js.', 'error');
  }
})();
