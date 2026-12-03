// Paste your Supabase Project URL and anon/public key below.
// Never put your service_role or secret key in this file.
window.BLOGSPHERE_CONFIG = {
  SUPABASE_URL: 'https://zyajlhvpccoftutarkot.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_NzOfoHbGssDe_xadSYFs_g_qLEnEuKv'
};


// Shared Supabase client: one auth session across header, dashboard and feature pages.
// Uses the public anon/publishable key only; never put a service-role key here.
window.getRKSupabaseClient = function () {
  const cfg = window.BLOGSPHERE_CONFIG || {};
  if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
    throw new Error('Supabase URL or public anon key is missing.');
  }
  if (!window.RK_SUPABASE_CLIENT) {
    window.RK_SUPABASE_CLIENT = window.supabase.createClient(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY,
      { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
    );
  }
  return window.RK_SUPABASE_CLIENT;
};
