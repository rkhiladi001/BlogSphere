// Paste your Supabase Project URL and anon/public key below.
// Never put your service_role or secret key in this file.
window.BLOGSPHERE_CONFIG = {
  SUPABASE_URL: 'https://zyajlhvpccoftutarkot.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_NzOfoHbGssDe_xadSYFs_g_qLEnEuKv'
};


// One Supabase client per page: keeps auth/session state consistent across
// the shared header, article pages, account pages, and dashboard modules.
window.getRKSupabaseClient = function getRKSupabaseClient() {
  const config = window.BLOGSPHERE_CONFIG || {};
  if (!window.supabase || typeof window.supabase.createClient !== 'function' ||
      !config.SUPABASE_URL || !config.SUPABASE_ANON_KEY) return null;
  if (!window.RK_SUPABASE_CLIENT) {
    window.RK_SUPABASE_CLIENT = window.supabase.createClient(
      config.SUPABASE_URL, config.SUPABASE_ANON_KEY
    );
  }
  return window.RK_SUPABASE_CLIENT;
};
