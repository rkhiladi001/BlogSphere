/* RK BlogSphere dashboard auth bridge.
   Keeps the dashboard content in sync with the same Supabase browser session
   used by the shared header, even if the legacy dashboard initializer races. */
(() => {
  'use strict';
  const cfg = window.BLOGSPHERE_CONFIG || {};
  const $ = id => document.getElementById(id);
  const ROLE_NAMES = {
    user: 'Reader', reader: 'Reader', contributor: 'Contributor', author: 'Author',
    editor: 'Editor', admin: 'Admin', super_admin: 'Super Admin'
  };
  const CARDS = {
    user: [
      ['📚','Browse Articles','Explore published articles.','phase2-articles.html'],
      ['📖','Reader Hub','Open your reading workspace.','phase3-reader.html'],
      ['🔖','Saved Articles','Manage your saved reading list.','phase4-account.html#p4-bookmarks'],
      ['💬','My Comments','Review your comments.','phase4-account.html#p4-comments'],
      ['👤','My Account','Update your profile and settings.','phase4-account.html']
    ],
    contributor: [
      ['✍️','Write Article','Create and save article drafts.','dashboard.html#write-section'],
      ['📝','My Drafts','Continue editing saved drafts.','dashboard.html#my-posts-section'],
      ['📤','Submitted Articles','Check submitted article status.','dashboard.html#my-posts-section'],
      ['📋','Writing Editor','Open the advanced editor.','phase2-write.html'],
      ['👤','My Account','Manage your account.','phase4-account.html']
    ],
    author: [
      ['✍️','Write Article','Create and submit articles.','dashboard.html#write-section'],
      ['🧰','Advanced Editor','Use the full writing editor.','phase2-write.html'],
      ['📚','My Articles','Manage your drafts and submissions.','dashboard.html#my-posts-section'],
      ['🔔','Notifications','Check editorial feedback.','phase4-account.html#p4-notifications'],
      ['👤','My Account','Manage your account.','phase4-account.html']
    ],
    editor: [
      ['✅','Pending Review','Review submitted articles.','dashboard.html#review-section'],
      ['🏷️','Category Management','Manage article categories.','dashboard.html#category-section'],
      ['📚','All Articles','Browse published articles.','phase2-articles.html'],
      ['✍️','My Articles','Manage your own articles.','dashboard.html#my-posts-section'],
      ['👤','My Account','Manage your account.','phase4-account.html']
    ],
    admin: [
      ['🛡️','Content Moderation','Review and moderate articles.','dashboard.html#review-section'],
      ['🏷️','Manage Categories','Maintain website categories.','dashboard.html#category-section'],
      ['📚','All Articles','Browse the article collection.','phase2-articles.html'],
      ['✍️','Article Editor','Open the article editor.','phase2-write.html'],
      ['👤','My Account','Manage your account.','phase4-account.html']
    ],
    super_admin: [
      ['👑','Super Admin Center','Manage users, roles and website settings.','phase5-admin.html'],
      ['📊','Website Analytics','Review site-wide statistics.','phase6-analytics.html'],
      ['🗂️','Gallery Management','Manage private media and folders.','gallery.html'],
      ['👥','User & Role Management','Manage member access.','phase5-admin.html'],
      ['🛡️','Article Moderation','Review pending articles.','dashboard.html#review-section'],
      ['🏷️','Category Management','Maintain website categories.','dashboard.html#category-section'],
      ['👤','My Account','Manage your account.','phase4-account.html']
    ]
  };
  let db;

  function getClient() {
    if (db) return db;
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return null;
    db = window.RK_SUPABASE_CLIENT || window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    window.RK_SUPABASE_CLIENT = db;
    return db;
  }

  function render(session, profile) {
    const welcome = $('dashboardWelcome');
    const panel = $('rolePanel');
    if (!welcome || !panel) return;
    if (!session?.user) {
      welcome.hidden = false;
      panel.hidden = true;
      panel.innerHTML = '';
      return;
    }
    const roleRaw = profile?.role || window.RK_HEADER?.role || 'user';
    const role = roleRaw === 'reader' ? 'user' : roleRaw;
    const roleName = ROLE_NAMES[role] || 'Reader';
    const name = profile?.full_name || profile?.username || session.user.email || 'Member';
    const cards = CARDS[role] || CARDS.user;
    welcome.hidden = true;
    panel.hidden = false;
    panel.innerHTML = `
      <div class="rk-role-panel-head">
        <div><span class="rk-role-eyebrow">PERSONAL WORKSPACE</span><h2>Welcome, ${escapeHTML(name)}</h2><p>Your ${roleName} panel. Available tools are based on your account role.</p></div>
        <span class="rk-role-badge">${roleName}</span>
      </div>
      <div class="rk-role-card-grid">${cards.map(c => `<a class="rk-role-card" href="${c[3]}"><span class="rk-role-card-icon">${c[0]}</span><span class="rk-role-card-title">${c[1]}</span><span class="rk-role-card-text">${c[2]}</span><span class="rk-role-card-open">Open →</span></a>`).join('')}</div>`;
  }
  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }
  async function sync() {
    const client = getClient();
    if (!client) return;
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    const session = data?.session || null;
    let profile = null;
    if (session?.user) {
      const result = await client.from('profiles').select('role,full_name,username').eq('id', session.user.id).maybeSingle();
      if (!result.error) profile = result.data;
    }
    render(session, profile);
  }
  async function init() {
    try {
      await sync();
      const client = getClient();
      client?.auth.onAuthStateChange(() => { setTimeout(() => sync().catch(err => console.error('Dashboard session sync:', err)), 0); });
    } catch (error) {
      console.error('Dashboard session sync failed:', error);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
