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
        .u
