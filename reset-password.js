/* RK BlogSphere - Supabase password recovery completion */
(() => {
  'use strict';
  const cfg = window.BLOGSPHERE_CONFIG || {};
  const form = document.getElementById('resetPasswordForm');
  const message = document.getElementById('resetMessage');
  const submit = document.getElementById('resetSubmit');
  if (!form || !message || !submit) return;
  let client = null;
  let recoveryReady = false;
  function show(text, error = false) {
    message.textContent = text;
    message.style.color = error ? '#b91c1c' : '#047857';
  }
  try {
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) throw new Error('Supabase configuration is unavailable.');
    client = window.RK_SUPABASE_CLIENT || window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    window.RK_SUPABASE_CLIENT = client;
  } catch (error) { show(error.message, true); return; }
  async function checkRecoverySession() {
    const { data, error } = await client.auth.getSession();
    if (error) { show('The reset link could not be verified. Request a new password reset link.', true); return; }
    recoveryReady = !!data?.session;
    submit.disabled = !recoveryReady;
    show(recoveryReady ? 'Your reset link is valid. Enter a new password.' : 'This reset link is expired or invalid. Return to Sign In and request a new link.', !recoveryReady);
  }
  client.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') setTimeout(checkRecoverySession, 0);
  });
  checkRecoverySession();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!recoveryReady) { show('Request a new reset link before setting a password.', true); return; }
    const password = document.getElementById('newPassword').value;
    const confirm = document.getElementById('confirmPassword').value;
    if (password.length < 8) { show('Use at least 8 characters for your password.', true); return; }
    if (password !== confirm) { show('The passwords do not match.', true); return; }
    submit.disabled = true;
    submit.textContent = 'Updating…';
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      show('Password updated successfully. Redirecting to Sign In…');
      await client.auth.signOut();
      setTimeout(() => { location.assign('index.html?auth=login'); }, 900);
    } catch (error) {
      show(error.message || 'Password update failed. Request a new reset link.', true);
      submit.disabled = false;
      submit.textContent = 'Update Password';
    }
  });
})();
