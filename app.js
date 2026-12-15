/* RK BlogSphere - Complete Frontend Application */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const cfg = window.BLOGSPHERE_CONFIG || {};

  const page = location.pathname.split('/').pop() || 'index.html';

  const state = {
    db: null,
    session: null,
    profile: null,
    categories: [],
    posts: [],
    settings: {},
    userPosts: [],
    allUsers: [],
    moderationPosts: [],
    initialized: false,
    authSubscription: null,
    lastAuthUserId: null,
    homeRequestId: 0
  };

  // SECURITY: Escape HTML output
  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char]);
  }

  // USER PERMISSIONS
  function isLoggedIn() {
    return !!state.session?.user;
  }

  function isSuperAdmin() {
    return state.profile?.role === 'super_admin';
  }

  function isAdmin() {
    return ['admin', 'super_admin'].includes(state.profile?.role);
  }

  function isReader() {
    return isLoggedIn() && ['user', 'reader'].includes(state.profile?.role || 'user');
  }

  function isEditor() {
    return ['editor', 'admin', 'super_admin'].includes(state.profile?.role);
  }

  function canModeratePosts() {
    return isEditor();
  }

  function canManageCategories() {
    return ['editor', 'admin', 'super_admin'].includes(state.profile?.role);
  }

  function isWriter() {
    return ['contributor', 'author', 'editor', 'admin', 'super_admin']
      .includes(state.profile?.role);
  }

  // MESSAGES
  function message(id, text, error = false) {
    const element = $(id);
    if (!element) return;

    element.textContent = text;
    element.style.color = error ? '#dc2626' : '#16a34a';
  }

  function setStatus(text) {
    const element = $('feedStatus');
    if (element) element.textContent = text || '';
    const dashboardStatus = $('dashboardAuthStatus');
    if (dashboardStatus) {
      dashboardStatus.textContent = text || (isLoggedIn()
        ? `Signed in as ${getUserName()}. Your Dashboard is ready.`
        : 'Please sign in to access your personal Dashboard.');
      dashboardStatus.hidden = !text && isLoggedIn();
    }
  }

  function waitFor(milliseconds) {
    return new Promise(resolve => setTimeout(resolve, milliseconds));
  }

  // Supabase restores the persisted session asynchronously on a fresh page.
  // The Dashboard waits briefly for that restoration instead of showing a
  // second-login prompt while the browser is still loading the saved session.
  async function getInitialSession() {
    if (!state.db) return null;
    const maxAttempts = page === 'dashboard.html' ? 8 : 1;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const { data, error } = await state.db.auth.getSession();
      if (error) throw error;
      if (data?.session?.user) return data.session;
      if (attempt < maxAttempts - 1) await waitFor(250);
    }
    return null;
  }

  // MODAL - retain the page's original modal shell and create a safe fallback if needed.
  function getModalElements() {
    let modal = $('modal');

    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modal';
      modal.className = 'modal';
      modal.hidden = true;
      document.body.appendChild(modal);
    }

    let modalContent = $('modalContent');

    if (!modalContent) {
      let card = modal.querySelector('.modalcard');
      if (!card) {
        card = document.createElement('div');
        card.className = 'modalcard';
        modal.appendChild(card);
      }

      let closeButton = $('closeModal');
      if (!closeButton) {
        closeButton = document.createElement('button');
        closeButton.id = 'closeModal';
        closeButton.type = 'button';
        closeButton.className = 'close';
        closeButton.setAttribute('aria-label', 'Close');
        closeButton.textContent = '×';
        card.appendChild(closeButton);
        closeButton.addEventListener('click', closeModal);
      }

      modalContent = document.createElement('div');
      modalContent.id = 'modalContent';
      card.appendChild(modalContent);
    }

    return { modal, modalContent };
  }

  function showModal(content) {
    const { modal, modalContent } = getModalElements();
    modalContent.innerHTML = content;
    modal.classList.toggle('rk-auth-open', Boolean(modalContent.querySelector('.auth-modal')));
    modal.hidden = false;
    modal.style.display = 'flex';
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeModal() {
    const modal = $('modal');
    const modalContent = $('modalContent');
    if (!modal) return;
    if (modalContent) modalContent.innerHTML = '';
    modal.classList.remove('rk-auth-open');
    modal.hidden = true;
    modal.style.display = 'none';
    modal.setAttribute('aria-hidden', 'true');
  }

  // DATE FORMAT
  function formatDate(date) {
    if (!date) return '';

    return new Date(date).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }

  // USER NAME
  function getUserName() {
    return state.profile?.full_name ||
      state.profile?.username ||
      state.session?.user?.email ||
      'User';
  }

  // USER AVATAR
  function getAvatar(profile = state.profile) {
    if (profile?.avatar_url) {
      return esc(profile.avatar_url);
    }

    return 'https://ui-avatars.com/api/?name=' +
      encodeURIComponent(profile?.full_name || 'User') +
      '&background=2563eb&color=ffffff';
  }

  // SUPABASE INITIALIZATION
  function initializeSupabase() {
    if (state.db) return true;

    try {
      if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
        throw new Error('Supabase URL or Anon Key is missing in config.js.');
      }

      if (!window.supabase?.createClient) {
        throw new Error('Supabase library could not load.');
      }

      state.db = typeof window.getRKSupabaseClient === 'function'
        ? window.getRKSupabaseClient()
        : (window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(
            cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY,
            { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
          ));
      if (!state.db) throw new Error('Shared Supabase client could not be initialized.');

      console.log('RK BlogSphere: Supabase connected.');

      return true;

    } catch (error) {
      console.error('Supabase initialization failed:', error);

      state.db = null;

      return false;
    }
  }

  // The shared header owns authentication controls on all pages.
  // This fallback is retained only for a legacy page without the shared header.
  function renderAuth() {
    if (document.querySelector('#siteHeader #authArea')) return;

    let area = $('authArea') || document.querySelector('[data-auth-area]');
    if (!area) return;

    area.innerHTML = isLoggedIn()
      ? `<span class="auth-user-name">${esc(getUserName())}</span>
         <button class="btn auth-btn" type="button" data-action="logout">Log Out</button>`
      : `<button class="btn auth-btn" type="button" data-action="login">Sign In / Sign Up</button>`;
  }

  // Route every login/signup entry point to the same dedicated auth page.
  // The destination is saved locally so the user can return to the page they
  // were viewing after Supabase confirms the sign-in.
  function navigateToAuth(mode = 'login') {
    const safeMode = mode === 'signup' ? 'signup' : 'login';
    try {
      const currentPage = location.pathname.split('/').pop() || 'index.html';
      const returnPath = `${currentPage}${location.search}${location.hash}`;
      if (currentPage && currentPage !== 'login.html' && currentPage !== 'reset-password.html') {
        localStorage.setItem('rkb_auth_return_to', returnPath);
      }
    } catch (_) {}
    location.href = `login.html?mode=${safeMode}`;
  }

  // AUTH MODAL (kept for older internal links and legacy query parameters)
  async function openAuthModal(mode = 'login') {
    // The Dashboard button can be clicked before init() finishes; initialize here too.
    if (!state.db) initializeSupabase();

    if (!state.db) {
      alert('Supabase connection is not ready. Please check config.js and ensure supabase-js and config.js load before app.js.');
      return;
    }

    const signup = mode === 'signup';
    if (signup) {
      try {
        const { data, error } = await state.db.rpc('get_public_registration_status');
        if (error) throw error;
        if (!(data === true || String(data).toLowerCase() === 'true')) {
          alert('New account registrations are currently disabled. Existing members can still sign in.');
          location.href = 'login.html?mode=login';
          return;
        }
      } catch (error) {
        console.warn('Registration availability check failed:', error);
        alert('Unable to verify registration availability. Please try again later.');
        return;
      }
    }
    const existingAuth = $('modalContent')?.querySelector('.auth-modal');
    if (existingAuth?.dataset.mode === mode && !$('modal')?.hidden) return;

    showModal(`
      <div class="auth-modal auth-modal-unique" data-mode="${signup ? 'signup' : 'login'}">
        <aside class="auth-showcase" aria-label="RK BlogSphere community">
          <div class="auth-showcase-brand"><span class="auth-brand-monogram">RK</span><span>RK <b>BlogSphere</b><small>READ · LEARN · GROW</small></span></div>
          <div class="auth-showcase-copy">
            <span class="auth-showcase-kicker">YOUR NEXT CHAPTER STARTS HERE</span>
            <h3>Every great idea deserves a place to <em>grow.</em></h3>
            <p>Join readers and creators who turn curiosity into knowledge and knowledge into action.</p>
          </div>
          <div class="auth-showcase-points"><span>✦ Discover new perspectives</span><span>✦ Save stories that inspire</span><span>✦ Share what you know</span></div>
          <div class="auth-showcase-footer">A community built around ideas.</div>
          <span class="auth-showcase-orb auth-orb-one"></span><span class="auth-showcase-orb auth-orb-two"></span>
        </aside>
        <section class="auth-content-panel">
          <div class="auth-overline"><span></span>${signup ? 'CREATE YOUR ACCOUNT' : 'MEMBER ACCESS'}</div>
          <h2>${signup ? 'Join the conversation.' : 'Welcome back.'}</h2>
          <p class="auth-subtitle">${signup ? 'Create your free account and become part of the BlogSphere community.' : 'Sign in to continue reading, saving and sharing ideas.'}</p>
          <form id="authForm" class="auth-form-unique">
            ${signup ? `
              <label for="authName">Full Name</label>
              <input type="text" id="authName" placeholder="Enter your full name" autocomplete="name" required minlength="2">
            ` : ''}
            <label for="authEmail">Email Address</label>
            <input type="email" id="authEmail" placeholder="you@example.com" autocomplete="email" required>
            <label for="authPassword">Password</label>
            <input type="password" id="authPassword" placeholder="Enter your password" autocomplete="${signup ? 'new-password' : 'current-password'}" required minlength="6">
            <p id="authMessage" class="auth-form-message" aria-live="polite"></p>
            <button type="submit" id="authSubmit" class="auth-submit-unique">${signup ? 'Create my account' : 'Sign in to BlogSphere'} <span aria-hidden="true">→</span></button>
          </form>
          <div class="auth-switch-unique"><span>${signup ? 'Already part of the community?' : 'New to RK BlogSphere?'}</span><button type="button" data-action="${signup ? 'login' : 'signup'}">${signup ? 'Sign In' : 'Create an account'}</button></div>
          <p class="auth-privacy-note"><span aria-hidden="true">▣</span> Your account details are protected by secure sign-in.</p>
        </section>
      </div>
    `);

    $('modal')?.classList.add('rk-auth-open');

    $('authForm')?.addEventListener('submit', async event => {
      event.preventDefault();

      const button = $('authSubmit');
      const email = $('authEmail')?.value.trim();
      const password = $('authPassword')?.value;
      const fullName = $('authName')?.value.trim();

      if (signup && !fullName) {
        message('authMessage', 'Please enter your full name.', true);
        return;
      }

      if (button) {
        button.disabled = true;
        button.textContent = 'Please wait...';
      }

      try {
        let result;

        if (signup) {
          const { data: registrationStatus, error: registrationError } = await state.db.rpc('get_public_registration_status');
          if (registrationError) throw registrationError;
          if (!(registrationStatus === true || String(registrationStatus).toLowerCase() === 'true')) throw new Error('New account registrations are currently disabled.');
          result = await state.db.auth.signUp({
            email,
            password,
            options: {
              data: {
                full_name: fullName
              }
            }
          });
        } else {
          result = await state.db.auth.signInWithPassword({
            email,
            password
          });
        }

        if (result.error) throw result.error;

        if (signup && !result.data.session) {
          closeModal();
          alert('Account created. Please verify your email, then sign in.');
          return;
        }

        if (!result.data.session?.user) {
          throw new Error('Sign-in completed without an active session. Please verify your email and try again.');
        }

        // Load the signed-in profile and refresh the shared header before closing the form.
        await handleAuthState(result.data.session);
        closeModal();

        if (result.data.session?.user) {
          let returnPath = '';
          try {
            returnPath = localStorage.getItem('rkb_after_login') || '';
            localStorage.removeItem('rkb_after_login');
          } catch (_) {}
          if (/^[a-z0-9_/-]+\.html(?:[?#].*)?$/i.test(returnPath) &&
              !returnPath.startsWith('/') && !returnPath.includes('..')) {
            location.assign(returnPath);
            return;
          }
        }

      } catch (error) {
        message('authMessage', error.message, true);

      } finally {
        const submitButton = $('authSubmit');
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = signup ? 'Create Account' : 'Sign In';
        }
      }
    });
  }

  // LOGOUT
  async function logout() {
    if (!state.db) return;

    const { error } = await state.db.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    state.session = null;
    state.profile = null;

    renderAuth();
    setupPageAccess();

    alert('Logged out successfully.');
    location.reload();
  }

  // LOAD USER PROFILE
  async function loadProfile() {
    if (!state.session?.user || !state.db) return null;

    try {
      // Use the same minimal profile fields as the shared header. A broad
      // select('*') can be blocked by column grants/RLS and must not prevent
      // an already-authenticated member from entering the Dashboard.
      const profileRequest = state.db
        .from('profiles')
        .select('id,role,full_name,username,avatar_url,is_active')
        .eq('id', state.session.user.id)
        .maybeSingle();
      const timeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Profile lookup timed out')), 5000)
      );
      const { data, error } = await Promise.race([profileRequest, timeout]);
      if (error) throw error;
      state.profile = data || null;
      if (state.profile && state.profile.is_active === false) {
        try { await state.db.auth.signOut({ scope: 'local' }); } catch (signOutError) { console.warn('Disabled account sign-out failed:', signOutError); }
        state.session = null;
        state.profile = null;
        setStatus('This account has been disabled by the website administrator. Contact RK BlogSphere support.');
        return null;
      }
      return state.profile;
    } catch (error) {
      console.error('Profile loading error:', error);
      // Fall back to the profile already obtained by the shared header.
      const headerContext = window.RK_HEADER?.getContext?.();
      if (headerContext?.session?.user?.id === state.session?.user?.id && headerContext.profile) {
        state.profile = headerContext.profile;
      } else {
        state.profile = state.profile || null;
      }
      return state.profile;
    }
  }

  // OPEN PROFILE
  function openProfile() {
    if (!isLoggedIn() || !state.profile) {
      alert('Please sign in first.');
      return;
    }

    showModal(`
      <div class="profile-modal">

        <h2>My Profile</h2>

        <div class="profile-avatar">
          <img
            src="${getAvatar()}"
            alt="Profile Photo"
            width="100"
            height="100"
            style="border-radius:50%;object-fit:cover"
          >
        </div>

        <label>Profile Photo</label>
        <input type="file"
          id="profilePhoto"
          accept="image/*">

        <form id="profileForm">

          <label>Full Name</label>
          <input
            type="text"
            id="profileName"
            value="${esc(state.profile.full_name || '')}"
            required
          >

          <label>Username</label>
          <input
            type="text"
            value="${esc(state.profile.username || '')}"
            disabled
          >

          <label>Email</label>
          <input
            type="email"
            value="${esc(state.session.user.email || '')}"
            disabled
          >

          <label>Mobile Number (Optional)</label>
          <input
            type="tel"
            id="profilePhone"
            value="${esc(state.profile.phone || '')}"
            placeholder="Enter mobile number (optional)"
          >

          <label>Bio</label>
          <textarea
            id="profileBio"
            rows="4"
            placeholder="Tell us about yourself"
          >${esc(state.profile.bio || '')}</textarea>

          <p id="profileMessage"></p>

          <button type="submit" id="saveProfileButton">
            Save Profile
          </button>

        </form>
      </div>
    `);

    $('profileForm')?.addEventListener('submit', async event => {
      event.preventDefault();
      await saveProfile();
    });

    $('profilePhoto')?.addEventListener('change', async event => {
      const file = event.target.files?.[0];

      if (file) {
        await uploadProfilePhoto(file);
      }
    });
  }

  // UPLOAD PROFILE PHOTO
  async function uploadProfilePhoto(file) {
    if (!state.db || !isLoggedIn()) return;

    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
    if (!allowedTypes.has(file.type)) {
      alert('Please select a JPG, PNG, WEBP or GIF image.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert('Image size must be less than 5 MB.');
      return;
    }

    try {
      const extension = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';

      const path =
        `${state.session.user.id}/profile-${Date.now()}.${extension}`;

      const { error: uploadError } = await state.db.storage
        .from('profile-photos')
        .upload(path, file, {
          upsert: false,
          cacheControl: '3600',
          contentType: file.type
        });

      if (uploadError) throw uploadError;

      const { data } = state.db.storage
        .from('profile-photos')
        .getPublicUrl(path);

      const { data: updatedProfile, error } = await state.db
        .from('profiles')
        .update({ avatar_url: data.publicUrl })
        .eq('id', state.session.user.id)
        .select()
        .single();

      if (error) {
        await state.db.storage.from('profile-photos').remove([path]);
        throw error;
      }

      state.profile = updatedProfile;

      alert('Profile photo uploaded successfully.');

      openProfile();
      renderAuth();

    } catch (error) {
      alert('Photo upload failed: ' + error.message);
    }
  }

  // SAVE PROFILE
  async function saveProfile() {
    if (!state.db || !isLoggedIn()) return;

    const button = $('saveProfileButton');

    const fullName = $('profileName')?.value.trim();
    const phone = $('profilePhone')?.value.trim() || null;
    const bio = $('profileBio')?.value.trim() || null;

    if (!fullName) {
      message('profileMessage', 'Full Name is required.', true);
      return;
    }

    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }

    try {
      const { data, error } = await state.db
        .from('profiles')
        .update({
          full_name: fullName,
          phone,
          bio
        })
        .eq('id', state.session.user.id)
        .select()
        .single();

      if (error) throw error;

      state.profile = data;

      message('profileMessage', 'Profile saved successfully.');

      renderAuth();

    } catch (error) {
      message('profileMessage', error.message, true);

    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'Save Profile';
      }
    }
  }

  // LOAD WEBSITE SETTINGS
  async function loadSettings() {
    if (!state.db) return;
        try {
      const { data, error } = await state.db
        .from('site_settings')
        .select('key,value');

      if (error) throw error;

      state.settings = {};

      (data || []).forEach(item => {
        state.settings[item.key] = item.value;
      });

      applySettings();

    } catch (error) {
      console.warn('Settings loading error:', error);
    }
  }

  // APPLY WEBSITE SETTINGS
  function applySettings() {
    const settings = state.settings;

    if (settings.site_title) {
      document.title = settings.site_title;
    }

    const brand = $('siteName');

    if (brand && settings.site_title) {
      brand.textContent = settings.site_title;
    }

    const footer = $('footerText');

    if (footer && settings.footer_text) {
      footer.textContent = settings.footer_text;
    }

    const heroTitle = $('heroTitle');

    if (heroTitle && settings.hero_title) {
      heroTitle.textContent = settings.hero_title;
    }

    const heroDescription = $('heroDescription');

    if (heroDescription && settings.hero_description) {
      heroDescription.textContent = settings.hero_description;
    }

    const logo = $('siteLogo');

    if (logo && settings.logo_url) {
      logo.src = settings.logo_url;
      logo.hidden = false;
    }
  }

  // LOAD CATEGORIES
  async function loadCategories() {
    if (!state.db) return;

    try {
      const { data, error } = await state.db
        .from('categories')
        .select('*')
        .order('name', { ascending: true });

      if (error) throw error;

      state.categories = data || [];

      const filter = $('categoryFilter');
      const postCategory = $('postCategory');

      if (filter) {
        filter.innerHTML = `
          <option value="">All Categories</option>
          ${state.categories.map(category => `
            <option value="${esc(category.id)}">
              ${esc(category.name)}
            </option>
          `).join('')}
        `;
      }

      if (postCategory) {
        postCategory.innerHTML = `
          <option value="">Select Category</option>
          ${state.categories.map(category => `
            <option value="${esc(category.id)}">
              ${esc(category.name)}
            </option>
          `).join('')}
        `;
      }

    } catch (error) {
      console.error('Categories loading error:', error);
    }
  }

  // CATEGORY NAME
  function categoryName(id) {
    const category = state.categories.find(
      item => String(item.id) === String(id)
    );

    return category?.name || 'Uncategorized';
  }

  // LOAD ALL PUBLISHED POSTS. Supabase commonly caps one response at 1,000 rows,
  // so retrieve ordered range pages until the complete public feed has loaded.
  async function loadPosts() {
    if (!state.db) return;
    const host = $('posts');
    if (!host) return;
    setStatus('Loading all published articles...');
    try {
      const sort = $('articleSort')?.value || 'newest';
      const search = $('searchInput')?.value.trim();
      const category = $('categoryFilter')?.value;
      const requestId = ++state.homeRequestId;
      const allRows = [];
      const pageSize = 1000;
      for (let offset = 0; ; offset += pageSize) {
        let query = state.db.from('posts').select('*').eq('status', 'published');
        if (sort === 'oldest') query = query.order('created_at', { ascending: true });
        else if (sort === 'title') query = query.order('title', { ascending: true });
        else query = query.order('created_at', { ascending: false });
        query = query.order('id', { ascending: true });
        if (search) query = query.ilike('title', `%${search}%`);
        if (category) query = query.eq('category_id', category);
        const { data, error } = await query.range(offset, offset + pageSize - 1);
        if (error) throw error;
        const batch = data || [];
        allRows.push(...batch);
        if (batch.length < pageSize) break;
      }
      if (requestId !== state.homeRequestId) return;
      state.posts = allRows;
      renderFeaturedPosts();
      renderPosts();
      setStatus(state.posts.length ? `${state.posts.length} published articles found.` : 'No articles found.');
    } catch (error) {
      console.error('Posts loading errors:', error);
      host.innerHTML = `<div class="empty"><h3>Unable to load articles</h3><p>${esc(error.message)}</p></div>`;
      setStatus('Unable to load articles.');
    }
  }

  // FEATURED STORIES - uses only published posts already loaded for the Home feed.
  function renderFeaturedPosts() {
    const host = $('featuredPosts');
    if (!host) return;
    const featured = state.posts.filter(post => post.featured === true).slice(0, 3);
    const picks = featured.length ? featured : state.posts.slice(0, 3);
    if (!picks.length) {
      host.innerHTML = '<div class="rkb-featured-empty">Featured stories will appear here when articles are published.</div>';
      return;
    }
    host.innerHTML = picks.map((post, index) => {
      const cover = post.cover_image || post.image_url || '';
      const media = cover
        ? `<img src="${esc(cover)}" alt="${esc(post.title)}" loading="lazy" decoding="async">`
        : '<div class="rkb-featured-placeholder"><span>RK</span><b>BlogSphere</b></div>';
      return `<article class="rkb-featured-card ${index === 0 ? 'is-primary' : ''}">
        <button class="rkb-featured-media" type="button" data-post-id="${esc(post.id)}" aria-label="Read ${esc(post.title)}">${media}</button>
        <div class="rkb-featured-copy"><span class="rkb-featured-tag">${featured.length ? 'FEATURED' : 'LATEST PICK'} · ${esc(categoryName(post.category_id))}</span>
        <button class="rkb-featured-title" type="button" data-post-id="${esc(post.id)}">${esc(post.title)}</button>
        <p>${esc(post.excerpt || 'Discover this story on RK BlogSphere.')}</p>
        <div class="rkb-featured-meta">${esc(post.author_name || 'RK BlogSphere')} <span>•</span> ${formatDate(post.created_at)}</div>
        <button class="rkb-featured-read" type="button" data-post-id="${esc(post.id)}">Read story <span>→</span></button></div>
      </article>`;
    }).join('');
  }

  // RENDER POSTS - responsive editorial cards on the Home page.
  function renderPosts() {
    const host = $('posts');
    if (!host) return;

    if (!state.posts.length) {
      host.innerHTML = `
        <div class="home-article-empty">
          <strong>No Articles Yet</strong>
          <p>New published articles will appear here.</p>
        </div>
      `;
      return;
    }

    host.innerHTML = state.posts.map(post => {
      const cover = post.cover_image || post.image_url || '';
      const image = cover
        ? `<img class="home-article-cover" src="${esc(cover)}" alt="${esc(post.title)}" loading="lazy" decoding="async">`
        : `<div class="home-article-placeholder" aria-label="No cover image"><span>RK</span><strong>BlogSphere</strong></div>`;

      return `
        <article class="home-article-card">
          <div class="home-article-media">
            <button class="home-article-image-button" type="button" data-post-id="${esc(post.id)}" aria-label="Read ${esc(post.title)}">
              ${image}
            </button>
            <span class="home-article-image-label">${esc(categoryName(post.category_id))}</span>
          </div>
          <div class="home-article-card-body">
            <span class="home-article-category">${esc(categoryName(post.category_id))}</span>
            <button class="home-article-title" type="button" data-post-id="${esc(post.id)}">${esc(post.title)}</button>
            <p class="home-article-excerpt">${esc(post.excerpt || 'Read this article on RK BlogSphere.')}</p>
            <div class="home-article-meta">
              <span class="home-article-brand"><img src="rk-blogspheere-logo.png" alt="" loading="lazy"> RK BlogSphere</span>
              <span>${esc(post.author_name || 'Author')}</span>
              <span>${formatDate(post.created_at)}</span>
            </div>
            <div class="home-article-actions">
              <button class="home-article-read" type="button" data-post-id="${esc(post.id)}">Read Article</button>
              <button class="home-article-like" type="button" data-like-post="${esc(post.id)}">Like</button>
              <button class="home-article-save" type="button" data-bookmark-post="${esc(post.id)}">Save</button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  // OPEN POST - internal review preview for editors/admins.
  // Public Home cards navigate separately to the same full reader as Articles.
  async function openPost(postId) {
    if (!state.db) return;
    try {
      const { data: post, error } = await state.db
        .from('posts')
        .select('*')
        .eq('id', postId)
        .single();
      if (error) throw error;

      showModal(`
        <article class="single-post">
          ${(post.cover_image || post.image_url) ? `<img src="${esc(post.cover_image || post.image_url)}" alt="${esc(post.title)}" class="single-post-cover">` : ''}
          <span>${esc(categoryName(post.category_id))}</span>
          <h1>${esc(post.title)}</h1>
          <p>By ${esc(post.author_name || 'Author')} · ${formatDate(post.created_at)}</p>
          <div class="post-content">${esc(post.content || '').replace(/\n/g, '<br>')}</div>
          <hr>
          <h3>Comments</h3>
          <div id="commentsArea">Loading comments...</div>
          ${isLoggedIn() ? `<form id="commentForm"><textarea id="commentText" placeholder="Write your comment..." required rows="3"></textarea><button type="submit">Submit Comment</button></form>` : `<p>Please sign in to comment.</p>`}
        </article>
      `);
      await loadComments(postId);
      $('commentForm')?.addEventListener('submit', async event => {
        event.preventDefault();
        await addComment(postId);
      });
    } catch (error) {
      alert('Unable to open article: ' + error.message);
    }
  }

  // LOAD COMMENTS
  async function loadComments(postId) {
    const host = $('commentsArea');
    if (!host || !state.db) return;

    try {
      const { data, error } = await state.db
        .from('comments')
        .select('*')
        .eq('post_id', postId)
        .order('created_at', { ascending: true });

      if (error) throw error;

      if (!data?.length) {
        host.innerHTML = '<p>No comments yet.</p>';
        return;
      }

      host.innerHTML = data.map(comment => `
        <div class="comment-item">
          <strong>${esc(comment.author_name || 'User')}</strong>
          <p>${esc(comment.content || comment.comment || '')}</p>
          <small>${formatDate(comment.created_at)}</small>
        </div>
      `).join('');

    } catch (error) {
      host.textContent = 'Unable to load comments: ' + error.message;
    }
  }

  // ADD COMMENT
  async function addComment(postId) {
    if (!isLoggedIn()) {
      alert('Please sign in first.');
      return;
    }

    const content = $('commentText')?.value.trim();

    if (!content) return;

    try {
      const { error } = await state.db
        .from('comments')
        .insert({
          post_id: postId,
          user_id: state.session.user.id,
          author_name: getUserName(),
          content
        });

      if (error) throw error;

      await loadComments(postId);

    } catch (error) {
      alert('Comment failed: ' + error.message);
    }
  }

  // LIKE POST
  async function likePost(postId) {
    if (!isLoggedIn()) {
      alert('Please sign in to like articles.');
      return;
    }

    try {
      const { error } = await state.db
        .from('likes')
        .insert({
          post_id: postId,
          user_id: state.session.user.id
        });

      if (error) {
        if (error.code === '23505') {
          alert('You have already liked this article.');
          return;
        }

        throw error;
      }

      alert('Article liked successfully.');

    } catch (error) {
      alert('Like failed: ' + error.message);
    }
  }

  // BOOKMARK POST
  async function bookmarkPost(postId) {
    if (!isLoggedIn()) {
      alert('Please sign in to bookmark articles.');
      return;
    }

    try {
      const { error } = await state.db
        .from('bookmarks')
        .insert({
          post_id: postId,
          user_id: state.session.user.id
        });

      if (error) {
        if (error.code === '23505') {
          alert('Article is already bookmarked.');
          return;
        }

        throw error;
      }

      alert('Article bookmarked successfully.');

    } catch (error) {
      alert('Bookmark failed: ' + error.message);
    }
  }

  // UPLOAD POST IMAGE
  async function uploadImage(file) {
    if (!state.db || !isLoggedIn()) return null;

    if (!file.type.startsWith('image/')) {
      throw new Error('Please select an image file.');
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error('Image size must be less than 5 MB.');
    }

    const extension = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';

    const path =
      `${state.session.user.id}/post-${Date.now()}.${extension}`;

    const { error } = await state.db.storage
      .from('blog-images')
      .upload(path, file);

    if (error) throw error;

    const { data } = state.db.storage
      .from('blog-images')
      .getPublicUrl(path);

    return data.publicUrl;
  }

  // WRITE FORM ACCESS - supports dashboard and standalone write.html
  function renderWriteForm() {
    const prompt = $('writePrompt');
    let form = $('writeForm') || $('postForm');

    // Dashboard contains an empty #writeForm host; build the same fields
    // used by write.html so both pages share submit/edit logic.
    if (form && form.id === 'writeForm' && !form.querySelector('#postTitle')) {
      form.innerHTML = `
        <form id="dashboardPostForm" class="post-editor-form">
          <label for="postTitle">Article Title</label>
          <input id="postTitle" type="text" placeholder="Article title" required>
          <label for="postExcerpt">Short Description</label>
          <input id="postExcerpt" type="text" placeholder="Short description">
          <label for="postCategory">Category</label>
          <select id="postCategory"><option value="">Choose category</option></select>
          <label for="postContent">Article Content</label>
          <textarea id="postContent" rows="16" placeholder="Write your article here..." required></textarea><div class="writing-live-stats"><span id="postWordCount">0 words</span><span id="postCharCount">0 characters</span></div>
          <label for="postImage">Cover Image (optional)</label>
          <input id="postImage" type="file" accept="image/*">
          <label for="postStatus">Article Status</label>
          <select id="postStatus"><option value="draft">Draft</option><option value="pending">Pending Review</option></select>
          <button class="btn" type="submit">Submit Article</button>
        </form>
      `;
      form = $('dashboardPostForm');
    }

    form = $('dashboardPostForm') || $('writeForm') || $('postForm');

    if (!isWriter()) {
      if (prompt) {
        prompt.hidden = false;
        prompt.textContent = 'Please sign in with a Contributor, Author or higher-permission account to write articles.';
      }
      if (form) form.hidden = true;
      return;
    }

    if (prompt) prompt.hidden = true;
    if (form) form.hidden = false;

    // Live writing metrics (attach once to avoid duplicate handlers).
    const contentBox = $('postContent');
    if (contentBox && !contentBox.dataset.metricsBound) {
      contentBox.dataset.metricsBound = '1';
      const updateMetrics = () => {
        const value = contentBox.value || '';
        const words = value.trim() ? value.trim().split(/\s+/).length : 0;
        const wc = $('postWordCount'); const cc = $('postCharCount');
        if (wc) wc.textContent = `${words} words`;
        if (cc) cc.textContent = `${value.length} characters`;
      };
      contentBox.addEventListener('input', updateMetrics);
      updateMetrics();
    }
    const titleBox = $('postTitle');
    if (titleBox && !titleBox.dataset.metricsBound) {
      titleBox.dataset.metricsBound = '1';
      titleBox.addEventListener('input', () => {
        const titleLimit = 160;
        if (titleBox.value.length > titleLimit) titleBox.value = titleBox.value.slice(0, titleLimit);
      });
      titleBox.maxLength = 160;
    }

    // Keep category options current after asynchronous category loading.
    const category = $('postCategory');
    if (category && state.categories.length) {
      const selected = category.value;
      category.innerHTML = `<option value="">Choose category</option>${state.categories.map(item =>
        `<option value="${esc(item.id)}">${esc(item.name)}</option>`
      ).join('')}`;
      category.value = selected;
    }
  }

    // Phase 4 incremental: local writing recovery + preview (per signed-in user).
    const draftKey = `rkb-writing-recovery-${state.session?.user?.id || 'guest'}`;
    const recoveryStatus = $('writingRecoveryStatus');
    const titleInput = $('postTitle');
    const excerptInput = $('postExcerpt');
    const categoryInput = $('postCategory');
    if (form && contentBox && titleInput && !form.dataset.recoveryBound) {
      form.dataset.recoveryBound = '1';
      let statusNode = document.getElementById('writingRecoveryStatus');
      if (!statusNode) {
        statusNode = document.createElement('small');
        statusNode.id = 'writingRecoveryStatus';
        statusNode.className = 'writing-recovery-status';
        contentBox.insertAdjacentElement('afterend', statusNode);
      }
      try {
        const recovered = JSON.parse(localStorage.getItem(draftKey) || 'null');
        if (recovered && !form.dataset.editingId && !titleInput.value && !contentBox.value) {
          titleInput.value = recovered.title || '';
          if (excerptInput) excerptInput.value = recovered.excerpt || '';
          contentBox.value = recovered.content || '';
          if (categoryInput && recovered.category) categoryInput.value = recovered.category;
          const update = contentBox.dispatchEvent(new Event('input', { bubbles: true }));
          titleInput.dispatchEvent(new Event('input', { bubbles: true }));
          statusNode.textContent = 'Recovered unsaved text from this browser.';
        }
      } catch (_) { /* ignore malformed browser recovery data */ }
      let recoveryTimer;
      const recoverDraft = () => {
        clearTimeout(recoveryTimer);
        recoveryTimer = setTimeout(() => {
          try {
            localStorage.setItem(draftKey, JSON.stringify({
              title: titleInput.value, excerpt: excerptInput?.value || '',
              content: contentBox.value, category: categoryInput?.value || ''
            }));
            statusNode.textContent = 'Local recovery saved.';
          } catch (_) { statusNode.textContent = 'Browser storage unavailable.'; }
        }, 500);
      };
      [titleInput, excerptInput, contentBox, categoryInput].filter(Boolean).forEach(el => el.addEventListener('input', recoverDraft));
      const previewButton = document.createElement('button');
      previewButton.type = 'button'; previewButton.className = 'btn btn-secondary';
      previewButton.textContent = 'Preview Article'; previewButton.id = 'writingPreviewButton';
      const submitButton = form.querySelector('[type="submit"]');
      if (submitButton && !document.getElementById('writingPreviewButton')) submitButton.insertAdjacentElement('beforebegin', previewButton);
      previewButton.addEventListener('click', () => {
        const title = titleInput.value.trim() || 'Untitled article';
        const body = contentBox.value || '';
        const excerpt = excerptInput?.value || '';
        const win = window.open('', '_blank');
        if (!win) { alert('Please allow pop-ups to view the preview.'); return; }
        const safe = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
        win.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe(title)}</title><style>body{font:18px/1.7 system-ui,sans-serif;max-width:850px;margin:40px auto;padding:0 18px;color:#222}h1{line-height:1.2}p{white-space:pre-wrap}</style></head><body><h1>${safe(title)}</h1><p>${safe(excerpt)}</p><hr><p>${safe(body)}</p></body></html>`);
        win.document.close();
      });
    }

  // SUBMIT OR UPDATE POST
  async function submitPost() {
    if (!isWriter()) {
      alert('You do not have permission to publish posts.');
      return;
    }

    const form = $('dashboardPostForm') || $('writeForm') || $('postForm');

    const title = $('postTitle')?.value.trim();
    const excerpt = $('postExcerpt')?.value.trim();
    const content = $('postContent')?.value.trim();
    const categoryId = $('postCategory')?.value || null;
    const status = $('postStatus')?.value || 'draft';
    const coverFile = $('postImage')?.files?.[0] || $('coverFile')?.files?.[0];

    if (!title || !content) {
      alert('Please enter post title and content.');
      return;
    }

    const button = form?.querySelector('[type="submit"]');

    if (button) {
      button.disabled = true;
      button.textContent = 'Saving...';
    }

    try {
      let coverImage = null;

      if (coverFile) {
        coverImage = await uploadImage(coverFile);
      }

      const postData = {
        title,
        excerpt,
        content,
        category_id: categoryId,
        status,
        author_id: state.session.user.id,
        author_name: getUserName()
      };

      if (coverImage) {
        postData.cover_image = coverImage;
      }

      const editingId = form?.dataset.editingId;

      let result;

      if (editingId) {
        result = await state.db
          .from('posts')
          .update(postData)
          .eq('id', editingId)
          .eq('author_id', state.session.user.id);
      } else {
        result = await state.db
          .from('posts')
          .insert(postData);
      }

      if (result.error) throw result.error;

      if (form) {
        form.reset();
        delete form.dataset.editingId;
      }
      try { localStorage.removeItem(`rkb-writing-recovery-${state.session?.user?.id || 'guest'}`); } catch (_) {}

      alert(editingId
        ? 'Post updated successfully.'
        : 'Post submitted successfully.');

      await loadPosts();
      await loadUserPosts();

    } catch (error) {
      alert('Post save failed: ' + error.message);

    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'Submit Article';
      }
    }
  }

  // LOAD USER POSTS
  async function loadUserPosts() {
    if (!isWriter() || !state.db) return;

    try {
      const { data, error } = await state.db
        .from('posts')
        .select('*')
        .eq('author_id', state.session.user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      state.userPosts = data || [];

      renderUserPosts();
      renderRolePanel();

    } catch (error) {
      console.error('User posts error:', error);
    }
        }
    // RENDER USER POSTS
  function renderUserPosts() {
    const host = $('myPosts');
    if (!host) return;

    if (!state.userPosts.length) {
      host.innerHTML = '<p>You have not written any articles yet.</p>';
      return;
    }

    host.innerHTML = state.userPosts.map(post => `
      <div class="my-post-item">

        <h3>${esc(post.title)}</h3>

        <p>
          Status:
          <strong>${esc(post.status)}</strong>
        </p>

        <button
          type="button"
          data-edit-post="${esc(post.id)}">
          Edit
        </button>

        ${['draft','rejected','revision_requested','revision-requested'].includes(String(post.status || '').toLowerCase()) ? `<button type="button" data-delete-post="${esc(post.id)}">Delete</button>` : ''}

      </div>
    `).join('');
  }

  // EDIT POST
  function editPost(postId) {
    const post = state.userPosts.find(
      item => String(item.id) === String(postId)
    );

    if (!post) {
      alert('Post not found.');
      return;
    }

    if (!isWriter()) return;

    const form = $('dashboardPostForm') || $('writeForm') || $('postForm');

    if (!form) {
      alert('Write form not found.');
      return;
    }

    $('postTitle').value = post.title || '';
    $('postExcerpt').value = post.excerpt || '';
    $('postContent').value = post.content || '';
    $('postCategory').value = post.category_id || '';

    if ($('postStatus')) {
      $('postStatus').value = post.status || 'draft';
    }

    form.dataset.editingId = post.id;

    const button = form.querySelector('[type="submit"]');

    if (button) {
      button.textContent = 'Update Article';
    }

    form.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }

  // DELETE POST
  async function deletePost(postId) {
    if (!isWriter()) return;

    if (!confirm('Are you sure you want to delete this article?')) {
      return;
    }

    try {
      const { error } = await state.db
        .from('posts')
        .delete()
        .eq('id', postId)
        .eq('author_id', state.session.user.id);

      if (error) throw error;

      alert('Article deleted successfully.');

      await loadUserPosts();
      await loadPosts();

    } catch (error) {
      alert('Delete failed: ' + error.message);
    }
  }

  // ADD CATEGORY
  async function addCategory() {
    if (!canManageCategories()) {
      alert('Editor or Admin permission required.');
      return;
    }

    const input = $('categoryName');
    const name = input?.value.trim();

    if (!name) {
      alert('Please enter category name.');
      return;
    }

    try {
      const { error } = await state.db
        .from('categories')
        .insert({ name });

      if (error) throw error;

      input.value = '';

      await loadCategories();
      renderAdminCategories();

      alert('Category added successfully.');

    } catch (error) {
      alert('Category error: ' + error.message);
    }
  }

  // DELETE CATEGORY
  async function deleteCategory(categoryId) {
    if (!canManageCategories()) return;

    if (!confirm('Delete this category?')) return;

    try {
      const { error } = await state.db
        .from('categories')
        .delete()
        .eq('id', categoryId);

      if (error) throw error;

      await loadCategories();
      renderAdminCategories();

      alert('Category deleted successfully.');

    } catch (error) {
      alert('Category delete failed: ' + error.message);
    }
  }

  // RENDER ADMIN CATEGORIES
  function renderAdminCategories() {
    const host = $('adminCategories');
    if (!host) return;

    if (!canManageCategories()) {
      host.innerHTML = '';
      return;
    }

    host.innerHTML = state.categories.map(category => `
      <div class="admin-category-item">

        <span>${esc(category.name)}</span>

        <button
          type="button"
          data-delete-category="${esc(category.id)}">
          Delete
        </button>

      </div>
    `).join('');
      }
    // USER MANAGEMENT — route all privileged directory actions to the protected Phase 5 workspace.
  // The older Dashboard-only direct role editor is intentionally retired so it cannot bypass
  // the server-side User Management checks (including the last-Super-Admin safeguards).
  async function loadAllUsers() {
    if (!isSuperAdmin()) return;
    const host = $('allUsers');
    if (!host) return;
    host.innerHTML = `
      <div class="admin-user-card">
        <h3>Secure User Management</h3>
        <p>Member details, role changes, invitations and account security are now handled in the protected Super Admin workspace.</p>
        <a class="btn" href="phase5-users.html">Open User Management</a>
      </div>
    `;
  }

  function renderAllUsers() {
    return loadAllUsers();
  }

  async function updateUserRole() {
    if (!isSuperAdmin()) {
      alert('Only Super Admin can manage user roles.');
      return;
    }
    window.location.href = 'phase5-users.html';
  }

  // ROLE-BASED DASHBOARD: each role gets its own useful workspace and shortcuts.
  function rolePanelCards(role) {
    const commonAccount = { title: 'My Account', text: 'Update profile, photo, notifications and personal settings.', href: 'phase4-account.html', icon: '👤' };
    const cards = {
      user: [
        { title: 'Browse Articles', text: 'Explore published articles by topic and category.', href: 'phase2-articles.html', icon: '📚' },
        { title: 'Explore Gallery', text: 'Browse article covers and published images.', href: 'gallery.html', icon: '🖼️' },
        { title: 'Saved Articles', text: 'Open your bookmarks and saved reading list.', href: 'phase4-account.html#p4-bookmarks', icon: '🔖' },
        { title: 'My Comments', text: 'Review your comment history and activity.', href: 'phase4-account.html#p4-comments', icon: '💬' },
        { title: 'Notifications', text: 'Check replies and account notifications.', href: 'phase4-account.html#p4-notifications', icon: '🔔' },
        commonAccount
      ],
      contributor: [
        { title: 'Write Article', text: 'Create an article and save it as a draft.', href: 'dashboard.html#write-section', icon: '✍️' },
        { title: 'My Drafts', text: 'Continue editing your saved drafts.', href: 'dashboard.html#my-posts-section', icon: '📝' },
        { title: 'Submitted Articles', text: 'Check articles sent to the editorial team.', href: 'dashboard.html#my-posts-section', icon: '📤' },
        { title: 'Review Feedback', text: 'Check editorial feedback and notifications.', href: 'phase4-account.html#p4-notifications', icon: '🗨️' },
        { title: 'Writing Guidelines', text: 'Open the article editor and follow its writing fields.', href: 'phase2-write.html', icon: '📋' },
        commonAccount
      ],
      author: [
        { title: 'Write Article', text: 'Create and submit a new article.', href: 'dashboard.html#write-section', icon: '✍️' },
        { title: 'Advanced Editor', text: 'Use the full writing and SEO editor.', href: 'phase2-write.html', icon: '🧰' },
        { title: 'My Articles', text: 'Edit your own articles and check their status.', href: 'dashboard.html#my-posts-section', icon: '📚' },
        { title: 'Article Performance', text: 'See your article status summary on this dashboard.', href: 'dashboard.html#rolePanel', icon: '📈' },
        { title: 'Reader Activity', text: 'Visit your saved articles, comments and notifications.', href: 'phase4-account.html', icon: '🔔' },
        commonAccount
      ],
      editor: [
        { title: 'Pending Review', text: 'Review submitted articles and approve or reject them.', href: 'dashboard.html#review-section', icon: '✅' },
        { title: 'All Published Articles', text: 'Browse the public article library.', href: 'phase2-articles.html', icon: '📖' },
        { title: 'Category Management', text: 'Create or remove article categories.', href: 'dashboard.html#category-section', icon: '🏷️' },
        { title: 'My Articles', text: 'Manage your own drafts and submissions.', href: 'dashboard.html#my-posts-section', icon: '✍️' },
        { title: 'Moderation Queue', text: 'Open the editorial review queue.', href: 'dashboard.html#review-section', icon: '🛡️' },
        commonAccount
      ],
      admin: [
        { title: 'Content Moderation', text: 'Review pending articles and update their status.', href: 'dashboard.html#review-section', icon: '🛡️' },
        { title: 'Manage Categories', text: 'Maintain the website article categories.', href: 'dashboard.html#category-section', icon: '🏷️' },
        { title: 'All Articles', text: 'Browse the public article collection.', href: 'phase2-articles.html', icon: '📚' },
        { title: 'Article Editor', text: 'Create or update articles allowed by your permissions.', href: 'phase2-write.html', icon: '✍️' },
        { title: 'Browse Site Gallery', text: 'Check the public image library and article covers.', href: 'gallery.html', icon: '🖼️' },
        commonAccount
      ],
      super_admin: [
        { title: 'Super Admin Center', text: 'Manage users, roles, website settings and system controls.', href: 'phase5-admin.html', icon: '👑' },
        { title: 'Website Analytics', text: 'Review content and site-wide statistics.', href: 'phase6-analytics.html', icon: '📊' },
        { title: 'User & Role Management', text: 'Manage Reader, Contributor, Author, Editor and Admin access.', href: 'phase5-admin.html', icon: '👥' },
        { title: 'Article Moderation', text: 'Review pending articles and maintain content quality.', href: 'dashboard.html#review-section', icon: '🛡️' },
        { title: 'Category Management', text: 'Maintain website categories.', href: 'dashboard.html#category-section', icon: '🏷️' },
        commonAccount
      ]
    };
    return cards[role] || cards.user;
  }

  function renderRolePanel() {
    const host = $('rolePanel');
    if (!host) return;
    if (!isLoggedIn()) { host.hidden = true; host.innerHTML = ''; return; }

    const rawRole = state.profile?.role || 'user';
    const role = rawRole === 'reader' ? 'user' : rawRole;
    const roleNames = { user: 'Reader', contributor: 'Contributor', author: 'Author', editor: 'Editor', admin: 'Admin', super_admin: 'Super Admin' };
    const myPosts = state.userPosts || [];
    const counts = {
      total: myPosts.length,
      drafts: myPosts.filter(p => String(p.status || '').toLowerCase() === 'draft').length,
      pending: myPosts.filter(p => ['pending','pending_review'].includes(String(p.status || '').toLowerCase())).length,
      published: myPosts.filter(p => String(p.status || '').toLowerCase() === 'published').length
    };
    const canSeeWriterStats = ['contributor','author','editor','admin','super_admin'].includes(role);
    const stats = canSeeWriterStats
      ? [ ['My Articles', counts.total], ['Drafts', counts.drafts], ['Pending Review', counts.pending], ['Published', counts.published] ]
      : [ ['Published Articles', state.posts.length], ['Saved List', 'Open'], ['Comments', 'Open'], ['Gallery', 'Open'] ];

    host.hidden = false;
    host.innerHTML = `
      <div class="rk-role-panel-head">
        <div><span class="rk-role-eyebrow">PERSONAL WORKSPACE</span><h2>Welcome, ${esc(getUserName())}</h2><p>Your ${esc(roleNames[role] || 'Reader')} panel. Available tools are based on your account role.</p></div>
        <span class="rk-role-badge">${esc(roleNames[role] || 'Reader')}</span>
      </div>
      <div class="rk-role-stats">${stats.map(item => `<div class="rk-role-stat"><span>${esc(item[0])}</span><strong>${esc(item[1])}</strong></div>`).join('')}</div>
      <div class="rk-role-card-grid">${rolePanelCards(role).map(card => `
        <a class="rk-role-card" href="${esc(card.href)}"><span class="rk-role-card-icon">${card.icon}</span><span class="rk-role-card-title">${esc(card.title)}</span><span class="rk-role-card-text">${esc(card.text)}</span><span class="rk-role-card-open">Open →</span></a>
      `).join('')}</div>
    `;
  }

  // Editor/Admin review queue. Supabase RLS remains the final permission check.
  async function loadModerationQueue() {
    const host = $('reviewQueue');
    if (!host) return;
    if (!canModeratePosts()) { host.innerHTML = ''; return; }
    if (!state.db) { host.textContent = 'Supabase connection unavailable.'; return; }
    host.innerHTML = '<p>Loading articles awaiting review...</p>';
    try {
      const { data, error } = await state.db.from('posts')
        .select('id,title,excerpt,author_name,status,created_at,category_id,scheduled_at')
        .eq('status', 'pending')
        .order('created_at', { ascending: true });
      if (error) throw error;
      state.moderationPosts = data || [];
      renderModerationQueue();
    } catch (error) {
      host.innerHTML = `<p class="rk-panel-error">Could not load review queue: ${esc(error.message)}</p>`;
    }
  }

  function renderModerationQueue() {
    const host = $('reviewQueue');
    if (!host) return;
    if (!state.moderationPosts.length) {
      host.innerHTML = '<div class="rk-panel-empty"><strong>No pending articles</strong><p>New submitted articles will appear here.</p></div>';
      return;
    }
    host.innerHTML = state.moderationPosts.map(post => `
      <article class="rk-review-card"><div><h3>${esc(post.title || 'Untitled article')}</h3><p>${esc(post.excerpt || 'No excerpt provided.')}</p><small>By ${esc(post.author_name || 'Author')} · ${esc(formatDate(post.created_at))} · ${esc(post.status)}</small></div><div class="rk-review-actions"><button type="button" data-review-view="${esc(post.id)}">Preview</button><button type="button" class="rk-review-approve" data-moderate-post="${esc(post.id)}" data-moderate-status="${post.scheduled_at && new Date(post.scheduled_at) > new Date() ? 'scheduled' : 'published'}">${post.scheduled_at && new Date(post.scheduled_at) > new Date() ? 'Approve & Schedule' : 'Approve & Publish'}</button><button type="button" class="rk-review-reject" data-moderate-post="${esc(post.id)}" data-moderate-status="rejected">Reject</button></div></article>
    `).join('');
  }

  async function moderatePost(postId, nextStatus) {
    if (!canModeratePosts()) { alert('Editor/Admin permission required.'); return; }
    if (!['published','scheduled','rejected'].includes(nextStatus)) return;
    const label = nextStatus === 'published' ? 'publish' : (nextStatus === 'scheduled' ? 'schedule' : 'reject');
    if (!confirm(`Are you sure you want to ${label} this article?`)) return;
    try {
      const { error } = await state.db.from('posts')
        .update({ status: nextStatus })
        .eq('id', postId)
        .eq('status', 'pending');
      if (error) throw error;
      alert(nextStatus === 'published' ? 'Article published.' : (nextStatus === 'scheduled' ? 'Article approved and scheduled. The database scheduler will publish it at the selected time.' : 'Article rejected.'));
      await Promise.all([loadModerationQueue(), loadPosts(), loadUserPosts()]);
      renderRolePanel();
    } catch (error) {
      alert('Moderation failed: ' + error.message + '. Check Supabase UPDATE policy.');
    }
  }

  // PAGE ACCESS - role panels are visible only to signed-in users.
  function setupPageAccess() {
    const adminArea = $('adminArea');
    const superAdminArea = $('superAdminArea');
    const writerArea = $('writerArea');
    const reviewArea = $('reviewArea');
    const dashboardWelcome = $('dashboardWelcome');

    if (dashboardWelcome) dashboardWelcome.hidden = isLoggedIn();
    if (adminArea) adminArea.hidden = !canManageCategories();
    if (superAdminArea) superAdminArea.hidden = !isSuperAdmin();
    if (writerArea) writerArea.hidden = !isWriter();
    if (reviewArea) reviewArea.hidden = !canModeratePosts();

    renderRolePanel();
    renderWriteForm();

    if (canManageCategories()) renderAdminCategories();
    if (canModeratePosts()) loadModerationQueue();
    if (isSuperAdmin()) loadAllUsers();
    if (isWriter()) loadUserPosts();
  }

  // EVENT HANDLERS
  function setupEvents() {
    // Convert the legacy inline Dashboard button to the same delegated action.
    // This avoids depending on inline JavaScript and prevents a double click handler.
    const dashboardLoginButton = $('dashboardWelcome')?.querySelector('button');
    if (dashboardLoginButton) {
      dashboardLoginButton.removeAttribute('onclick');
      dashboardLoginButton.dataset.action = 'login';
    }

    document.addEventListener('click', async event => {

      if (event.target === $('modal')) {
        closeModal();
        return;
      }

      const target = event.target.closest('button, [data-action]');
      if (!target) return;

      if (target.closest('#dashboardWelcome')) {
        navigateToAuth('login');
        return;
      }

      if (target.hasAttribute('data-close-modal')) {
        closeModal();
        return;
      }

      if (target.dataset.action === 'login') {
        navigateToAuth('login');
        return;
      }

      if (target.dataset.action === 'signup') {
        navigateToAuth('signup');
        return;
      }

      if (target.dataset.action === 'logout') {
        await logout();
        return;
      }

      if (target.dataset.action === 'profile') {
        openProfile();
        return;
      }

      if (target.dataset.editPost) {
        editPost(target.dataset.editPost);
        return;
      }

      if (target.dataset.deletePost) {
        await deletePost(target.dataset.deletePost);
        return;
      }

      if (target.dataset.deleteCategory) {
        await deleteCategory(target.dataset.deleteCategory);
        return;
      }

      if (target.dataset.saveRole) {
        await updateUserRole(target.dataset.saveRole);
        return;
      }

      if (target.dataset.moderatePost) {
        await moderatePost(target.dataset.moderatePost, target.dataset.moderateStatus);
        return;
      }

      if (target.dataset.reviewView) {
        openPost(target.dataset.reviewView);
        return;
      }

      if (target.dataset.postId) {
        // Home cards use the same dedicated reader experience as the Articles page.
        location.href = `phase2-articles.html?article=${encodeURIComponent(target.dataset.postId)}`;
        return;
      }

      if (target.dataset.likePost) {
        await likePost(target.dataset.likePost);
        return;
      }

      if (target.dataset.bookmarkPost) {
        await bookmarkPost(target.dataset.bookmarkPost);
        return;
      }
    });

    // CATEGORY FORM
    const categoryForm = $('categoryForm');

    if (categoryForm) {
      categoryForm.addEventListener('submit', event => {
        event.preventDefault();
        addCategory();
      });
    }

    // WRITE FORMS - dashboard and standalone write.html
    document.addEventListener('submit', event => {
      const form = event.target;
      if (['writeForm', 'postForm', 'dashboardPostForm'].includes(form.id)) {
        event.preventDefault();
        submitPost(event);
      }
    });

    // The close button is handled once by the modal shell.
    $('closeModal')?.addEventListener('click', closeModal);

    // SEARCH
    const searchInput = $('searchInput');

    if (searchInput) {
      let searchTimeout;

      searchInput.addEventListener('input', () => {
        clearTimeout(searchTimeout);

        searchTimeout = setTimeout(() => {
          loadPosts();
        }, 350);
      });
    }

    // MANUAL FEED REFRESH
    const refreshButton = $('refreshBtn');
    if (refreshButton) {
      refreshButton.addEventListener('click', () => {
        loadPosts();
      });
    }

    // CATEGORY FILTER
    const categoryFilter = $('categoryFilter');

    if (categoryFilter) {
      categoryFilter.addEventListener('change', loadPosts);
    }

    const articleSort = $('articleSort');
    if (articleSort) articleSort.addEventListener('change', loadPosts);
  }

  // AUTH STATE
  async function handleAuthState(session) {
    state.session = session || null;
    state.lastAuthUserId = session?.user?.id || null;

    if (!session?.user) {
      state.profile = null;
      state.userPosts = [];
      state.allUsers = [];
      renderAuth();
      setupPageAccess();
      if ($('dashboardAuthStatus')) {
        $('dashboardAuthStatus').hidden = false;
        $('dashboardAuthStatus').textContent = 'You are not signed in. Please sign in with your website account to continue.';
      }
      return;
    }

    // Reuse the profile that the shared header has already fetched, when ready.
    const headerContext = window.RK_HEADER?.getContext?.();
    if (headerContext?.session?.user?.id === session.user.id && headerContext.profile) {
      state.profile = headerContext.profile;
    }

    // IMPORTANT: show the signed-in Dashboard immediately. Profile lookup is
    // supplementary and cannot leave the page stuck on the guest/login panel.
    renderAuth();
    setupPageAccess();
    if ($('dashboardAuthStatus')) {
      $('dashboardAuthStatus').hidden = false;
      $('dashboardAuthStatus').textContent = 'Website login detected. Loading your role-based workspace…';
    }

    await loadProfile();
    if (!state.session?.user) return;
    renderAuth();
    setupPageAccess();
    if ($('dashboardAuthStatus')) {
      $('dashboardAuthStatus').textContent = `Welcome back, ${getUserName()}. Your Dashboard is connected to your website login.`;
    }

    // Header refresh is non-blocking: a slow notification/settings request
    // must never hold the Dashboard in its loading state.
    if (window.RK_HEADER?.refresh) {
      Promise.resolve(window.RK_HEADER.refresh()).catch(headerError => {
        console.warn('RK BlogSphere header refresh failed:', headerError);
      });
    }

    if (session?.user) {
      try {
        const destination = localStorage.getItem('rkb_after_login');
        if (destination === 'gallery.html') {
          localStorage.removeItem('rkb_after_login');
          if (location.pathname.split('/').pop() === 'index.html' || location.pathname.endsWith('/')) {
            location.replace('gallery.html');
            return;
          }
        }
      } catch (redirectError) {
        console.warn('Post-login redirect could not be completed:', redirectError);
      }
    }
  }

  // INITIALIZE APPLICATION
  async function init() {
    if (state.initialized) return;

    state.initialized = true;

    setupEvents();

    // Show login/signup buttons immediately while the saved session is restored.
    renderAuth();
    if ($('dashboardAuthStatus')) {
      $('dashboardAuthStatus').hidden = false;
      $('dashboardAuthStatus').textContent = 'Checking your existing website login…';
    }

    const connected = await initializeSupabase();

    if (!connected || !state.db) {
      // Keep Sign In / Sign Up visible even when the database connection fails.
      renderAuth();
      setStatus('Could not connect to your saved login session. Please refresh and try again.');
      console.error('Please verify SUPABASE_URL and SUPABASE_ANON_KEY.');
      return;
    }

    try {
      // Subscribe before reading storage so no SIGNED_IN / INITIAL_SESSION event
      // can be missed during page startup.
      if (!state.authSubscription) {
        const { data: listenerData } = state.db.auth.onAuthStateChange((_event, session) => {
          setTimeout(() => {
            handleAuthState(session).catch(error => {
              console.error('Authentication state error:', error);
            });
          }, 0);
        });
        state.authSubscription = listenerData?.subscription || null;
      }

      let session = await getInitialSession();
      // The shared header may have restored the session first on this page.
      // Reuse its verified session if the app client's first storage read races.
      if (!session) {
        const headerSession = window.RK_HEADER?.getSession?.();
        if (headerSession?.user) session = headerSession;
      }
      if (session?.user && state.db.auth.mfa?.getAuthenticatorAssuranceLevel) {
        const assurance = await state.db.auth.mfa.getAuthenticatorAssuranceLevel();
        if (!assurance.error && assurance.data?.nextLevel === 'aal2' && assurance.data?.currentLevel !== 'aal2') {
          try { localStorage.setItem('rkb_auth_return_to', `${page}${location.search}${location.hash}`); } catch (_) {}
          location.replace('login.html?mfa=required');
          return;
        }
      }
      await handleAuthState(session);

      // Support legacy login links and ensure return to the current protected page.
      const requestedAuth = new URLSearchParams(location.search).get('auth');
      if (!session && (requestedAuth === 'login' || requestedAuth === 'signup')) {
        navigateToAuth(requestedAuth);
        return;
      }

      await Promise.all([
        loadSettings(),
        loadCategories(),
        loadPosts()
      ]);

      setupPageAccess();

      const year = $('year');

      if (year) {
        year.textContent = new Date().getFullYear();
      }

      setStatus('');

      console.log('RK BlogSphere initialized successfully.');

    } catch (error) {
      console.error('Application initialization error:', error);

      setStatus('Dashboard could not finish loading: ' + error.message);
    }
  }

  // GLOBAL FUNCTIONS FOR HTML BUTTONS
  window.BLOGSPHERE = {
    openLogin: () => navigateToAuth('login'),
    openSignup: () => navigateToAuth('signup'),
    openProfile,
    logout,
    closeModal,
    loadPosts,
    loadCategories,
    loadAllUsers,
    addCategory,
    deleteCategory,
    submitPost,
    loadModerationQueue,
    moderatePost
  };

  // HOME FEED STARTUP WATCHDOG
  // If startup is interrupted before init() reaches loadPosts(), show a useful
  // message instead of leaving the homepage permanently on “Loading…”.
  if (document.getElementById('posts')) {
    window.setTimeout(() => {
      const feed = document.getElementById('posts');
      const featured = document.getElementById('featuredPosts');
      const stillLoading = /Loading/i.test(feed?.textContent || '') || /Loading/i.test(featured?.textContent || '');
      if (stillLoading && !window.BLOGSPHERE) {
        if (feed) feed.innerHTML = '<div class="empty"><h3>Home feed could not start</h3><p>Please refresh the page. If the issue continues, check that app.js and config.js are deployed in the website root.</p></div>';
        if (featured) featured.textContent = 'Home feed is waiting for the application to start.';
      }
    }, 12000);
  }

  // START APPLICATION
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
