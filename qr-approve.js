/* Mobile-side confirmation for RK BlogSphere QR desktop login. */
(() => {
  'use strict';
  const cfg = window.BLOGSPHERE_CONFIG || {};
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const token = params.get('token') || '';
  let db;
  function msg(text, kind='') { $('approvalMessage').textContent=text; $('approvalMessage').className='auth-message '+kind; }
  async function init() {
    if (!/^[a-f0-9]{64}$/.test(token)) { $('approvalIntro').textContent='This QR login link is invalid or incomplete.'; return; }
    try {
      if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) throw new Error('Supabase configuration is missing.');
      db = window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
      try {
        const { data } = await db.from('site_settings').select('value').eq('key','site_logo_url').maybeSingle();
        if (typeof data?.value === 'string' && data.value) document.querySelectorAll('[data-rk-site-logo]').forEach(img=>img.src=data.value);
      } catch (_) {}
      const { data, error } = await db.auth.getUser();
      if (error || !data?.user) {
        $('approvalIntro').textContent='Sign in on this phone first. After signing in, return to this QR approval link.';
        const returnTo = `qr-approve.html?token=${encodeURIComponent(token)}`;
        $('signInLink').href = `auth.html?next=${encodeURIComponent(returnTo)}`;
        return;
      }
      $('approvalIntro').textContent='A desktop browser is requesting access to your RK BlogSphere account.';
      $('approvalUser').textContent=`You are signed in as ${data.user.email}.`;
      $('approveButton').hidden=false;
    } catch (error) { $('approvalIntro').textContent=error.message || 'Unable to check account session.'; }
  }
  $('approveButton').addEventListener('click',async()=>{
    const button=$('approveButton');button.disabled=true;button.textContent='Approving…';
    try {
      const { data: sessionData, error: sessionError } = await db.auth.getSession();
      if (sessionError) throw sessionError;
      const accessToken = sessionData?.session?.access_token;
      if (!accessToken) throw new Error('Your phone session has expired. Sign in again, then approve the QR code.');
      if (!window.RKQR?.request) throw new Error('QR service helper is missing. Deploy qr-service.js and refresh.');
      const data = await window.RKQR.request({action:'approve',challenge_token:token}, accessToken);
      if(data?.status!=='approved')throw new Error(data?.error || 'This request is no longer available. Generate a fresh QR code on your computer.');
      $('approvalIntro').textContent='Desktop login approved.';
      msg('You can now return to your computer. The computer will sign in automatically.','success');
      button.textContent='Approved ✓';
    } catch(error) { msg(error.message || 'Could not approve this login.','error');button.disabled=false;button.textContent='Try Again'; }
  });
  init();
})();
