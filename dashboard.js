/* RK BlogSphere Dashboard v2 — standalone session + role workspace.
   Does not depend on app.js. Database access remains protected by Supabase RLS. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const state = { db: null, session: null, profile: null, role: 'guest', loading: false, authListener: false };
  const ROLE_LABELS = { user: 'Reader', contributor: 'Contributor', author: 'Author', editor: 'Editor', admin: 'Admin', super_admin: 'Super Admin' };
  const ROLE_ORDER = ['user','contributor','author','editor','admin','super_admin'];
  const normalizeRole = (value) => {
    const role = String(value || 'user').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (role === 'reader' || role === 'member') return 'user';
    if (role === 'superadmin') return 'super_admin';
    return ROLE_ORDER.includes(role) ? role : 'user';
  };
  const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[ch]));
  const dateLabel = (value) => value ? new Date(value).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}) : 'Date unavailable';
  const isWriter = () => ['contributor','author','editor','admin','super_admin'].includes(state.role);
  const canModerate = () => ['editor','admin','super_admin'].includes(state.role);
  const canManageCategories = () => ['editor','admin','super_admin'].includes(state.role);
  const isAdminOrSuper = () => ['admin','super_admin'].includes(state.role);
  const isSuperAdmin = () => state.role === 'super_admin';

  function getClient() {
    if (state.db) return state.db;
    if (window.RK_SUPABASE_CLIENT) state.db = window.RK_SUPABASE_CLIENT;
    else if (typeof window.getRKSupabaseClient === 'function') state.db = window.getRKSupabaseClient();
    else {
      const cfg = window.BLOGSPHERE_CONFIG || {};
      if (window.supabase?.createClient && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
        state.db = window.RK_SUPABASE_CLIENT = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
      }
    }
    if (!state.db) throw new Error('Supabase client is unavailable. Check the Supabase CDN script and config.js.');
    return state.db;
  }

  function showState(name) {
    $('dbLoading').hidden = name !== 'loading';
    $('dbGuest').hidden = name !== 'guest';
    $('dbError').hidden = name !== 'error';
    $('dbWorkspace').hidden = name !== 'workspace';
  }
  function setStatus(text, online = false) {
    const pill = $('dbSessionPill');
    if (!pill) return;
    pill.textContent = text;
    pill.classList.toggle('is-online', Boolean(online));
  }

  async function readRoleFallback(db) {
    try {
      const { data, error } = await db.rpc('current_user_role');
      if (error) throw error;
      if (typeof data === 'string') return data;
      if (Array.isArray(data)) return data[0]?.role || data[0]?.current_user_role || null;
      return data?.role || data?.current_user_role || null;
    } catch (error) {
      console.warn('Dashboard role RPC fallback:', error.message || error);
      return null;
    }
  }

  async function loadProfile(db, user) {
    let profile = null;
    try {
      const { data, error } = await db.from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (error) throw error;
      profile = data || null;
    } catch (error) {
      console.warn('Dashboard profile lookup:', error.message || error);
    }
    const fallbackRole = profile?.role ? null : await readRoleFallback(db);
    const role = normalizeRole(profile?.role || fallbackRole || user.user_metadata?.role || 'user');
    return {
      ...(profile || {}),
      id: profile?.id || user.id,
      email: profile?.email || user.email || '',
      full_name: profile?.full_name || profile?.username || user.user_metadata?.full_name || user.user_metadata?.name || user.email || 'Member',
      username: profile?.username || user.user_metadata?.username || '',
      avatar_url: profile?.avatar_url || user.user_metadata?.avatar_url || '',
      role
    };
  }

  function setAccount(session, profile) {
    const user = session.user;
    const name = profile.full_name || profile.username || user.email || 'Member';
    $('dbName').textContent = name;
    $('dbEmail').textContent = user.email || '';
    $('dbRole').textContent = ROLE_LABELS[state.role] || 'Member';
    const avatar = $('dbAvatar');
    if (profile.avatar_url) avatar.innerHTML = `<img src="${escapeHTML(profile.avatar_url)}" alt="">`;
    else avatar.textContent = String(name).trim().split(/\s+/).slice(0,2).map(x => x[0] || '').join('').toUpperCase() || 'R';
    $('dbWelcomeTitle').textContent = `Welcome, ${name.split(' ')[0] || 'Member'}`;
    $('dbWelcomeText').textContent = `${ROLE_LABELS[state.role] || 'Member'} workspace · Your available features are shown below.`;
  }

  function featureCard(icon, title, description, href) {
    return `<a class="db-feature-card" href="${href}"><span class="db-feature-icon" aria-hidden="true">${icon}</span><span class="db-feature-text"><strong>${escapeHTML(title)}</strong><span>${escapeHTML(description)}</span></span><span class="db-feature-arrow" aria-hidden="true">↗</span></a>`;
  }
  function renderRoleFeatures() {
    const features = [
      ['▤','Explore Articles','Read the latest published stories.','phase2-articles.html'],
      ['◉','Reader Workspace','Continue reading and use reader tools.','phase3-reader.html'],
      ['♙','My Account','Update your profile and account details.','phase4-account.html']
    ];
    if (isWriter()) {
      features.unshift(['✍','Write an Article','Open the writing studio and submit a story.','write.html']);
      features.push(['▣','My Writing','Review your drafts and submissions.','#dbMyArticlesPanel']);
    }
    if (canModerate()) features.push(['✓','Article Moderation','Approve, publish or reject pending articles.','#dbModerationPanel']);
    if (canManageCategories()) features.push(['▦','Category Manager','Create and manage website article categories.','#dbCategoriesPanel']);
    if (isAdminOrSuper()) {
      features.push(['▤','All Articles & Studio','Write, edit and publish stories in the studio.','write.html']);
      features.push(['▥','Website Analytics','View site traffic, engagement and activity.','phase6-analytics.html']);
    }
    if (isSuperAdmin()) {
      features.push(['👑','Super Admin Control Center','Full site management, security, ads, themes & users.','phase5-admin.html']);
      features.push(['🖼️','Media Gallery (Super Admin)','Browse & manage photos, videos, audio and PDF book folders.','gallery.html']);
      features.push(['♙','User Management','Manage user accounts and assigned roles.','phase5-admin.html#p5-users']);
      features.push(['🔐','Private Website Vault','Open encrypted website credentials and source archives.','phase5-admin.html#p5-vault']);
      features.push(['⚙','Website Settings','Manage website configuration and announcements.','phase5-admin.html#p5-settings']);
    }
    $('dbFeatureGrid').innerHTML = features.map(item => featureCard(...item)).join('');
    const nav = [['⌂','Overview','#dashboardPage'],['▤','Articles','phase2-articles.html'],['◉','Reader','phase3-reader.html'],['♙','My Account','phase4-account.html']];
    if (isWriter()) nav.splice(1,0,['✍','Write Article','write.html']);
    if (canModerate()) nav.push(['✓','Moderation','#dbModerationPanel']);
    if (canManageCategories()) nav.push(['▦','Categories','#dbCategoriesPanel']);
    if (isAdminOrSuper()) nav.push(['▥','Analytics','phase6-analytics.html']);
    if (isSuperAdmin()) nav.push(['👑','Super Admin','phase5-admin.html'],['🖼️','Gallery','gallery.html'],['🔐','Private Vault','phase5-admin.html#p5-vault']);
    $('dbQuickNav').innerHTML = nav.map(([icon,label,href]) => `<a class="db-quick-link" href="${href}"><span class="db-quick-icon">${icon}</span>${escapeHTML(label)}</a>`).join('');
  }

  function setCount(id, value) {
    const el = $(id);
    if (el) el.textContent = Number.isFinite(value) ? value.toLocaleString('en-IN') : '—';
  }
  async function exactCount(db, table, configure = q => q) {
    let query = db.from(table).select('id', { count: 'exact', head: true });
    query = configure(query);
    const { count, error } = await query;
    if (error) throw error;
    return count || 0;
  }
  async function loadOverview(db) {
    const tasks = [exactCount(db,'posts',q => q.eq('status','published')).then(n => setCount('dbPublishedCount',n)).catch(e => { setCount('dbPublishedCount',NaN); console.warn('Published count:',e.message); })];
    if (isWriter()) tasks.push(exactCount(db,'posts',q => q.eq('author_id',state.session.user.id)).then(n => setCount('dbMyCount',n)).catch(e => { setCount('dbMyCount',NaN); console.warn('My posts count:',e.message); }));
    else $('dbMyStatCard').hidden = true;
    if (canModerate()) tasks.push(exactCount(db,'posts',q => q.eq('status','pending')).then(n => setCount('dbPendingCount',n)).catch(e => { setCount('dbPendingCount',NaN); console.warn('Pending count:',e.message); }));
    else $('dbPendingStatCard').hidden = true;
    if (isSuperAdmin()) {
      $('dbUsersStatCard').hidden = false;
      tasks.push(exactCount(db,'profiles').then(n => setCount('dbUsersCount',n)).catch(e => { setCount('dbUsersCount',NaN); console.warn('Users count:',e.message); }));
    }
    await Promise.all(tasks);
  }

  async function loadRecentArticles(db) {
    const host = $('dbRecentArticles');
    host.innerHTML = '<p class="db-empty">Loading published articles…</p>';
    const { data, error } = await db.from('posts').select('*').eq('status','published').order('created_at',{ascending:false}).limit(6);
    if (error) {
      host.innerHTML = `<p class="db-empty">Could not load articles: ${escapeHTML(error.message)}. Check the posts SELECT policy and published status.</p>`;
      return;
    }
    if (!data?.length) { host.innerHTML = '<p class="db-empty">No published articles are available yet.</p>'; return; }
    host.innerHTML = data.map(post => {
      const imageUrl = typeof post.cover_image === 'string' && /^https?:\/\//i.test(post.cover_image) ? post.cover_image : '';
      const image = imageUrl ? `<img class="db-article-image" src="${escapeHTML(imageUrl)}" alt="" loading="lazy">` : '';
      const excerpt = post.excerpt || String(post.content || '').slice(0,150) || 'Open this article to read the full story.';
      return `<article class="db-article-card">${image}<div class="db-article-body"><h3>${escapeHTML(post.title || 'Untitled article')}</h3><p>${escapeHTML(excerpt)}</p><small>${escapeHTML(dateLabel(post.created_at))}</small><br><a href="phase2-articles.html?article=${encodeURIComponent(post.id)}">Read article ↗</a></div></article>`;
    }).join('');
  }

  async function loadMyArticles(db) {
    if (!isWriter()) return;
    $('dbMyArticlesPanel').hidden = false;
    const host = $('dbMyArticles');
    host.innerHTML = '<p class="db-empty">Loading your articles…</p>';
    const { data, error } = await db.from('posts').select('*').eq('author_id',state.session.user.id).order('created_at',{ascending:false}).limit(12);
    if (error) { host.innerHTML = `<p class="db-empty">Could not load your articles: ${escapeHTML(error.message)}.</p>`; return; }
    if (!data?.length) { host.innerHTML = '<p class="db-empty">You have not submitted any articles yet. Use Write an Article to get started.</p>'; return; }
    host.innerHTML = data.map(post => `<div class="db-list-row"><div class="db-list-main"><strong>${escapeHTML(post.title || 'Untitled article')}</strong><small>${escapeHTML(dateLabel(post.created_at))}</small></div><span class="db-status">${escapeHTML(post.status || 'draft')}</span><a class="db-inline-link" href="phase2-articles.html?article=${encodeURIComponent(post.id)}">Open ↗</a></div>`).join('');
  }

  async function loadModeration(db) {
    if (!canModerate()) return;
    $('dbModerationPanel').hidden = false;
    const host = $('dbModerationList');
    host.innerHTML = '<p class="db-empty">Loading review queue…</p>';
    const { data, error } = await db.from('posts').select('*').eq('status','pending').order('created_at',{ascending:true}).limit(40);
    if (error) { host.innerHTML = `<p class="db-empty">Could not load moderation queue: ${escapeHTML(error.message)}. Check the posts SELECT policy.</p>`; return; }
    if (!data?.length) { host.innerHTML = '<p class="db-empty">There are no articles awaiting review.</p>'; return; }
    host.innerHTML = data.map(post => `<div class="db-list-row"><div class="db-list-main"><strong>${escapeHTML(post.title || 'Untitled article')}</strong><small>${escapeHTML(post.author_name || post.author_id || 'Author')} · ${escapeHTML(dateLabel(post.created_at))}</small></div><div class="db-list-actions"><button type="button" data-review-id="${escapeHTML(post.id)}" data-status="published">Publish</button><button type="button" data-review-id="${escapeHTML(post.id)}" data-status="rejected">Reject</button></div></div>`).join('');
  }
  async function moderateArticle(id, status) {
    if (!canModerate() || !['published','rejected'].includes(status)) return;
    const action = status === 'published' ? 'publish' : 'reject';
    if (!confirm(`Are you sure you want to ${action} this article?`)) return;
    try {
      const update = status === 'published'
        ? { status, published_at: new Date().toISOString() }
        : { status };
      const { data, error } = await state.db.from('posts')
        .update(update).eq('id',id).eq('status','pending').select('id').maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('No pending article was updated. It may have changed already, or your Supabase UPDATE policy denied the action.');
      alert(status === 'published' ? 'Article published.' : 'Article rejected.');
    } catch (error) {
      alert(`Could not ${action} article: ${error.message}`);
    }
    await Promise.all([loadModeration(state.db),loadOverview(state.db),loadRecentArticles(state.db)]);
  }

  async function loadCategories(db) {
    if (!canManageCategories()) return;
    $('dbCategoriesPanel').hidden = false;
    const host = $('dbCategories');
    const { data, error } = await db.from('categories').select('*').order('name',{ascending:true}).limit(100);
    if (error) { host.innerHTML = `<p class="db-empty">Could not load categories: ${escapeHTML(error.message)}.</p>`; return; }
    if (!data?.length) { host.innerHTML = '<p class="db-empty">No categories were found yet.</p>'; return; }
    host.innerHTML = data.map(category => `<span class="db-category-chip">${escapeHTML(category.name || category.title || 'Category')}${canManageCategories() ? ` <button type="button" class="db-category-delete" data-delete-category="${escapeHTML(category.id)}" aria-label="Delete ${escapeHTML(category.name || 'category')}">×</button>` : ''}</span>`).join('');
  }

  function makeCategorySlug(value) {
    const base = String(value || '')
      .normalize('NFKD')
      .toLowerCase()
      .trim()
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return base || `category-${Date.now().toString(36)}`;
  }

  async function addCategory() {
    if (!canManageCategories()) return;
    const input = $('dbCategoryName');
    const name = input?.value.trim();
    if (!name) return;
    const slug = makeCategorySlug(name);
    const { error } = await state.db.from('categories').insert({ name, slug, description: '' });
    if (error) {
      alert(`Category could not be added: ${error.message}. Category name and URL slug must be unique.`);
      return;
    }
    input.value = '';
    await loadCategories(state.db);
  }

  async function deleteCategory(id) {
    if (!canManageCategories() || !confirm('Delete this category?')) return;
    const { error } = await state.db.from('categories').delete().eq('id',id);
    if (error) { alert(`Category could not be deleted: ${error.message}`); return; }
    await loadCategories(state.db);
  }

  async function renderWorkspace() {
    showState('workspace');
    setAccount(state.session,state.profile);
    $('dbRole').textContent = ROLE_LABELS[state.role] || 'Member';
    renderRoleFeatures();
    if (canModerate() && $('dbModerationPanel')) $('dbModerationPanel').hidden = false;
    if (canManageCategories() && $('dbCategoriesPanel')) $('dbCategoriesPanel').hidden = false;
    if (isWriter() && $('dbMyArticlesPanel')) $('dbMyArticlesPanel').hidden = false;
    await Promise.allSettled([loadOverview(state.db),loadRecentArticles(state.db),loadMyArticles(state.db),loadModeration(state.db),loadCategories(state.db)]);
    setStatus('● Secure session active',true);
  }

  async function refreshDashboard() {
    if (state.loading) return;
    state.loading = true;
    const button = $('dbRefreshBtn');
    if (button) { button.disabled = true; button.textContent = '↻ Refreshing…'; }
    showState('loading'); setStatus('Checking session…');
    try {
      const db = getClient();
      const { data, error } = await db.auth.getSession();
      if (error) throw error;
      const session = data?.session || null;
      if (!session?.user) {
        state.session = null; state.profile = null; state.role = 'guest';
        showState('guest'); setStatus('○ Sign in required'); return;
      }
      state.session = session;
      state.profile = await loadProfile(db,session.user);
      state.role = normalizeRole(state.profile.role);
      await renderWorkspace();
    } catch (error) {
      console.error('Standalone Dashboard initialization failed:',error);
      $('dbErrorMessage').textContent = error?.message || 'Unknown connection error.';
      showState('error'); setStatus('Connection issue');
    } finally {
      state.loading = false;
      if (button) { button.disabled = false; button.textContent = '↻ Refresh dashboard'; }
    }
  }

  function bindEvents() {
    document.addEventListener('click',event => {
      const authLink = event.target.closest('#dbGuest a[href^="login.html"]');
      if (authLink) { try { localStorage.setItem('rkb_auth_return_to','dashboard.html'); } catch (_) {} }
    });
    $('dbRefreshBtn')?.addEventListener('click',refreshDashboard);
    $('dbRetryBtn')?.addEventListener('click',refreshDashboard);
    $('dbRefreshModeration')?.addEventListener('click',() => loadModeration(state.db));
    $('dbCategoryForm')?.addEventListener('submit',event => { event.preventDefault(); addCategory(); });
    $('dbCategories')?.addEventListener('click',event => { const button = event.target.closest('[data-delete-category]'); if (button) deleteCategory(button.dataset.deleteCategory); });
    $('dbModerationList')?.addEventListener('click',event => {
      const button = event.target.closest('[data-review-id]');
      if (button) moderateArticle(button.dataset.reviewId,button.dataset.status);
    });
  }
  function boot() {
    // common-header.js appends its own page styles during its initializer.
    // Append dashboard.css afterward so Dashboard-specific rules keep precedence.
    if (!$('rkDashboardStyles')) {
      const style = document.createElement('link');
      style.id = 'rkDashboardStyles';
      style.rel = 'stylesheet';
      style.href = 'dashboard.css?v=20261212-dashboard-v1';
      document.head.appendChild(style);
    }
    bindEvents();
    try {
      const db = getClient();
      if (!state.authListener && db?.auth?.onAuthStateChange) {
        state.authListener = true;
        db.auth.onAuthStateChange((event) => {
          if (['SIGNED_IN','SIGNED_OUT','TOKEN_REFRESHED','USER_UPDATED'].includes(event)) setTimeout(refreshDashboard,0);
        });
      }
    } catch (error) { console.warn('Dashboard initial client check:',error.message); }
    refreshDashboard();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();
