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
    authVersion: 0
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
  // Normalize role labels returned from older profile rows (e.g. "Super Admin").
  function normalizeRole(value) {
    const role = String(value || 'user').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (role === 'reader' || role === 'member') return 'user';
    if (role === 'superadmin') return 'super_admin';
    return ['user','contributor','author','editor','admin','super_admin'].includes(role) ? role : 'user';
  }

  function currentRole() {
    return normalizeRole(state.profile?.role || 'user');
  }

  function isLoggedIn() {
    return !!state.session?.user;
  }

  function isSuperAdmin() {
    return currentRole() === 'super_admin';
  }

  function isAdmin() {
    return ['admin', 'super_admin'].includes(currentRole());
  }

  function isReader() {
    return isLoggedIn() && currentRole() === 'user';
  }

  function isEditor() {
    return ['editor', 'admin', 'super_admin'].includes(currentRole());
  }

  function canModeratePosts() {
    return isEditor();
  }

  function canManageCategories() {
    return ['editor', 'admin', 'super_admin'].includes(currentRole());
  }

  function isWriter() {
    return ['contributor', 'author', 'editor', 'admin', 'super_admin'].includes(currentRole());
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
            cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY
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

  // AUTH PAGE
  // Keep authentication independent from the Home page modal lifecycle.
  // This also lets users open Sign In even while the Supabase client is starting.
  function openAuthModal(mode = 'login') {
    const authMode = mode === 'signup' ? 'signup' : 'login';
    try {
      const returnPath = `${location.pathname.split('/').pop() || 'index.html'}${location.search}${location.hash}`;
      if (returnPath && returnPath !== 'index.html' && returnPath !== 'auth.html') {
        localStorage.setItem('rkb_after_login', returnPath);
      } else {
        localStorage.removeItem('rkb_after_login');
      }
    } catch (_) {}
    location.assign(`auth.html?mode=${authMode}`);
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

  // Read the user's role from the existing SECURITY DEFINER helper when a
  // profile row is temporarily unavailable through normal profile SELECT RLS.
  async function readCurrentUserRole() {
    if (!state.db?.rpc) return null;
    try {
      const { data, error } = await state.db.rpc('current_user_role');
      if (error) throw error;
      if (typeof data === 'string') return data;
      if (Array.isArray(data)) return data[0]?.role || data[0]?.current_user_role || null;
      return data?.role || data?.current_user_role || null;
    } catch (error) {
      console.warn('Role helper fallback was unavailable:', error);
      return null;
    }
  }

  // LOAD USER PROFILE
  // A missing/temporarily unreadable profile must not erase a valid Supabase session.
  // In that case the existing current_user_role() helper is tried before safe Reader fallback.
  async function loadProfile() {
    const user = state.session?.user;
    if (!user || !state.db) return;

    try {
      const { data, error } = await state.db
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (error) throw error;

      const helperRole = data?.role ? null : await readCurrentUserRole();
      const nextProfile = data ? { ...data, role: normalizeRole(data.role || helperRole) } : {
        id: user.id,
        email: user.email || '',
        full_name: user.user_metadata?.full_name || user.user_metadata?.name || '',
        username: user.user_metadata?.username || '',
        role: normalizeRole(helperRole || 'user')
      };
      if (state.session?.user?.id !== user.id) return;
      state.profile = nextProfile;
      if (!data && !helperRole) console.warn('User profile row and role helper were unavailable; displaying the safe Reader dashboard.');
    } catch (error) {
      console.error('Profile loading error:', error);
      const helperRole = await readCurrentUserRole();
      if (state.session?.user?.id !== user.id) return;
      state.profile = {
        id: user.id,
        email: user.email || '',
        full_name: user.user_metadata?.full_name || user.user_metadata?.name || '',
        username: user.user_metadata?.username || '',
        role: normalizeRole(helperRole || 'user')
      };
    }

    renderAuth();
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
    const configuredLogo = settings.site_logo_url || settings.logo_url;

    if (logo && configuredLogo) {
      logo.src = configuredLogo;
      logo.hidden = false;
      logo.onerror = () => {
        logo.onerror = null;
        logo.src = 'rk-blogsphere-logo.svg';
      };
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

  // LOAD POSTS
  async function loadPosts() {
    const host = $('posts');
    if (!host) return;

    if (!state.db && !initializeSupabase()) {
      const cfgError = 'Supabase connection is unavailable. Check config.js and the Supabase JavaScript CDN script.';
      host.innerHTML = `<div class="home-feed-error" role="alert"><strong>Articles could not be connected.</strong><p>${esc(cfgError)}</p><p>After restoring the connection, press Refresh.</p></div>`;
      setStatus('Database connection unavailable.');
      return;
    }

    setStatus('Loading published articles…');
    host.innerHTML = '<div class="home-article-loading" role="status">Loading published articles…</div>';

    const sort = $('articleSort')?.value || 'newest';
    const search = $('searchInput')?.value?.trim() || '';
    const category = $('categoryFilter')?.value || '';

    const makeFeedQuery = statusValue => {
      let query = state.db.from('posts').select('*').eq('status', statusValue);
      if (search) query = query.ilike('title', `%${search}%`);
      if (category) query = query.eq('category_id', category);
      if (sort === 'oldest') query = query.order('created_at', { ascending: true });
      else if (sort === 'title') query = query.order('title', { ascending: true });
      else query = query.order('created_at', { ascending: false });
      return query.limit(60);
    };

    try {
      // Exact equality is compatible with TEXT and PostgreSQL ENUM status columns.
      // Only published variants are requested; draft/pending rows are never fetched.
      const statusValues = ['published', 'Published', 'PUBLISHED'];
      let rows = [];
      let succeeded = false;
      const errors = [];
      for (const statusValue of statusValues) {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        let timeoutId = null;
        try {
          let query = makeFeedQuery(statusValue);
          if (controller && typeof query.abortSignal === 'function') query = query.abortSignal(controller.signal);
          const timeout = new Promise((_, reject) => {
            timeoutId = setTimeout(() => {
              try { controller?.abort(); } catch (_) {}
              reject(new Error('Article request timed out after 12 seconds. Check your internet connection and Supabase project status.'));
            }, 12000);
          });
          const result = await Promise.race([query, timeout]);
          if (result.error) {
            errors.push(result.error);
            continue;
          }
          succeeded = true;
          if (Array.isArray(result.data) && result.data.length) {
            rows = result.data;
            break;
          }
        } catch (queryError) {
          errors.push(queryError);
          // Do not retry different ENUM spellings after a network timeout.
          if (/timed out|abort/i.test(String(queryError?.message || ''))) break;
        } finally {
          if (timeoutId) clearTimeout(timeoutId);
        }
      }
      if (!succeeded) throw errors[0] || new Error('The posts query did not complete.');

      state.posts = rows;
      renderPosts();
      if (rows.length) {
        setStatus(`${rows.length} published article${rows.length === 1 ? '' : 's'} loaded.`);
      } else {
        setStatus('No published articles are visible yet. Check post status and public read access.');
      }
    } catch (error) {
      console.error('Home articles query failed:', error);
      const detail = [error?.message, error?.details, error?.hint, error?.code]
        .filter(Boolean).map(String).join(' — ');
      host.innerHTML = `<div class="home-feed-error" role="alert"><strong>Unable to load articles</strong><p>Supabase could not read published rows from <code>posts</code>.</p><small>${esc(detail || 'Unknown database error')}</small><p>Check that the <code>posts</code> table has a <code>status</code> column, that an article is published, and that the public SELECT policy permits published posts only.</p><button type="button" class="home-feed-retry" id="homeFeedRetry">Try again</button></div>`;
      $('homeFeedRetry')?.addEventListener('click', loadPosts);
      setStatus('Article loading failed. See the error shown below.');
    }
  }

  // RENDER POSTS - gallery-style cards on the Home page.
  function renderPosts() {
    const host = $('posts');
    if (!host) return;

    if (!state.posts.length) {
      host.innerHTML = `
        <div class="home-article-empty">
          <strong>No Published Articles Found</strong>
          <p>Home shows only articles with status set to <b>published</b>.</p>
          <p>Check that an article is published and that the Supabase <b>posts</b> SELECT policy allows public reading.</p>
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
              <span class="home-article-brand"><img src="rk-blogsphere-logo.svg" alt="" loading="lazy"> RK BlogSphere</span>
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
    // LOAD ALL USERS - SUPER ADMIN ONLY
  async function loadAllUsers() {
    if (!isSuperAdmin() || !state.db) return;

    const host = $('allUsers');
    if (!host) return;

    host.innerHTML = '<p>Loading users...</p>';

    try {
      const { data, error } = await state.db
        .from('profiles')
        .select(`
          id,
          full_name,
          username,
          phone,
          bio,
          avatar_url,
          role,
          created_at
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;

      state.allUsers = data || [];

      renderAllUsers();

    } catch (error) {
      console.error('User loading error:', error);

      host.innerHTML = `
        <p>Unable to load users: ${esc(error.message)}</p>
      `;
    }
  }

  // RENDER ALL USERS
  function renderAllUsers() {
    const host = $('allUsers');
    if (!host || !isSuperAdmin()) return;

    if (!state.allUsers.length) {
      host.innerHTML = '<p>No users found.</p>';
      return;
    }

    host.innerHTML = state.allUsers.map(user => `
      <div class="admin-user-card">

        <div class="admin-user-info">

          <img
            src="${esc(user.avatar_url || 'https://ui-avatars.com/api/?name=User')}"
            alt="User"
            width="55"
            height="55"
            style="border-radius:50%;object-fit:cover"
          >

          <h3>${esc(user.full_name || 'Unnamed User')}</h3>

          <p>Username: ${esc(user.username || 'Not generated')}</p>

          <p>Mobile: ${esc(user.phone || 'Not provided')}</p>

          <p>Bio: ${esc(user.bio || 'No bio')}</p>

          <p>Joined: ${formatDate(user.created_at)}</p>

        </div>

        <label>User Role</label>

        <select id="role-${esc(user.id)}">
          <option value="user" ${['user','reader'].includes(user.role) ? 'selected' : ''}>
            Reader
          </option>

          <option value="contributor" ${user.role === 'contributor' ? 'selected' : ''}>
            Contributor
          </option>

          <option value="author" ${user.role === 'author' ? 'selected' : ''}>
            Author
          </option>

          <option value="editor" ${user.role === 'editor' ? 'selected' : ''}>
            Editor
          </option>

          <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>
            Admin
          </option>
        </select>

        <button
          type="button"
          data-save-role="${esc(user.id)}">
          Update Role
        </button>

      </div>
    `).join('');
  }

  // UPDATE USER ROLE
  async function updateUserRole(userId) {
    if (!isSuperAdmin()) {
      alert('Only Super Admin can update user roles.');
      return;
    }

    if (String(userId) === String(state.session.user.id)) {
      alert('You cannot change your own role here.');
      return;
    }

    const select = $(`role-${userId}`);
    if (!select) return;

    const newRole = select.value;

    if (!['user', 'reader', 'contributor', 'author', 'editor', 'admin'].includes(newRole)) {
      alert('Invalid role.');
      return;
    }

    try {
      const { error } = await state.db
        .from('profiles')
        .update({ role: newRole })
        .eq('id', userId);

      if (error) throw error;

      alert('User role updated.');

      await loadAllUsers();

    } catch (error) {
      alert('Role update failed: ' + error.message);
    }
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
        { title: 'Private Vault', text: 'Open your encrypted website credentials and source-code archive vault.', href: 'phase5-admin.html#p5-vault', icon: '🔐' },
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

    // Use the same normalized role used by permission checks. This prevents
    // labels such as "Super Admin" or "super-admin" falling back to Reader.
    const role = currentRole();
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
        .select('id,title,excerpt,author_name,status,created_at,category_id')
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
      <article class="rk-review-card"><div><h3>${esc(post.title || 'Untitled article')}</h3><p>${esc(post.excerpt || 'No excerpt provided.')}</p><small>By ${esc(post.author_name || 'Author')} · ${esc(formatDate(post.created_at))} · ${esc(post.status)}</small></div><div class="rk-review-actions"><button type="button" data-review-view="${esc(post.id)}">Preview</button><button type="button" class="rk-review-approve" data-moderate-post="${esc(post.id)}" data-moderate-status="published">Approve & Publish</button><button type="button" class="rk-review-reject" data-moderate-post="${esc(post.id)}" data-moderate-status="rejected">Reject</button></div></article>
    `).join('');
  }

  async function moderatePost(postId, nextStatus) {
    if (!canModeratePosts()) { alert('Editor/Admin permission required.'); return; }
    if (!['published','rejected'].includes(nextStatus)) return;
    const label = nextStatus === 'published' ? 'publish' : 'reject';
    if (!confirm(`Are you sure you want to ${label} this article?`)) return;
    try {
      const { error } = await state.db.from('posts')
        .update({ status: nextStatus })
        .eq('id', postId)
        .eq('status', 'pending');
      if (error) throw error;
      alert(nextStatus === 'published' ? 'Article published.' : 'Article rejected.');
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
    const rolePanel = $('rolePanel');
    if (rolePanel && !isLoggedIn()) { rolePanel.hidden = true; rolePanel.innerHTML = ''; }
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

      if (target.closest('[data-dashboard-login]') || (target.closest('#dashboardWelcome') && target.dataset.action === 'login')) {
        openAuthModal('login');
        return;
      }

      if (target.hasAttribute('data-close-modal')) {
        closeModal();
        return;
      }

      if (target.dataset.action === 'login') {
        openAuthModal('login');
        return;
      }

      if (target.dataset.action === 'signup') {
        openAuthModal('signup');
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
    const version = ++state.authVersion;
    state.session = session || null;

    if (session?.user) {
      await loadProfile();
    } else {
      state.profile = null;
      state.userPosts = [];
      state.allUsers = [];
    }

    // Ignore an older profile request if a newer auth event arrived meanwhile.
    if (version !== state.authVersion) return;

    renderAuth();
    setupPageAccess();

    if (window.RK_HEADER?.refresh) {
      try { await window.RK_HEADER.refresh(); }
      catch (headerError) { console.warn('RK BlogSphere header refresh failed:', headerError); }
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

  // Read the current session with a short retry. This handles the first page
  // load immediately after the dedicated auth page redirects back to Dashboard.
  async function readCurrentSession() {
    if (!state.db) return null;
    let lastError = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const { data, error } = await state.db.auth.getSession();
        if (error) throw error;
        if (data?.session?.user) return data.session;
      } catch (error) {
        lastError = error;
        console.warn(`Session read attempt ${attempt + 1} failed:`, error);
      }
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 250));
    }
    if (lastError) throw lastError;
    return null;
  }

  // INITIALIZE APPLICATION
  async function init() {
    if (state.initialized) return;

    state.initialized = true;

    setupEvents();

    // Show login/signup buttons immediately
    renderAuth();

    const connected = await initializeSupabase();

    if (!connected || !state.db) {
      // Keep Sign In / Sign Up visible even when the database connection fails.
      renderAuth();
      setStatus('Supabase connection is not configured. Check config.js.');
      console.error('Please verify SUPABASE_URL and SUPABASE_ANON_KEY.');
      return;
    }

    try {
      // Subscribe first so SIGNED_IN/TOKEN_REFRESHED events cannot be missed
      // while the Dashboard is fetching its initial session.
      state.db.auth.onAuthStateChange((_event, session) => {
        setTimeout(() => {
          handleAuthState(session).catch(error => {
            console.error('Authentication state error:', error);
          });
        }, 0);
      });

      const session = await readCurrentSession();
      await handleAuthState(session);

      // Support legacy auth links and keep the requested destination intact.
      const requestedAuth = new URLSearchParams(location.search).get('auth');
      if (!session && (requestedAuth === 'login' || requestedAuth === 'signup')) {
        openAuthModal(requestedAuth);
        history.replaceState({}, '', location.pathname);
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

      // Keep the published-article result/error message visible after initialization.
      console.log('RK BlogSphere initialized successfully.');

    } catch (error) {
      console.error('Application initialization error:', error);

      setStatus('Unable to initialize application: ' + error.message);
    }
  }

  // GLOBAL FUNCTIONS FOR HTML BUTTONS
  window.BLOGSPHERE = {
    openLogin: () => openAuthModal('login'),
    openSignup: () => openAuthModal('signup'),
    refreshSession: async () => {
      if (!state.db && !initializeSupabase()) return false;
      const session = await readCurrentSession();
      await handleAuthState(session);
      return Boolean(session?.user);
    },
    // The shared header is the first component to confirm an existing session.
    // Accept that exact session instead of making Dashboard guess with a second client.
    applySharedSession: async (contextOrSession) => {
      if (!state.db) initializeSupabase();
      const context = contextOrSession && Object.prototype.hasOwnProperty.call(contextOrSession, 'session')
        ? contextOrSession
        : { session: contextOrSession || null, profile: null, role: null };
      const session = context.session || null;
      ++state.authVersion; // invalidate a slower/older profile request
      state.session = session;
      if (session?.user) {
        const profile = context.profile || {};
        const role = normalizeRole(profile.role || context.role || 'user');
        state.profile = {
          ...profile,
          id: profile.id || session.user.id,
          email: profile.email || session.user.email || '',
          full_name: profile.full_name || session.user.user_metadata?.full_name || session.user.user_metadata?.name || '',
          username: profile.username || session.user.user_metadata?.username || '',
          role
        };
      } else {
        state.profile = null;
        state.userPosts = [];
        state.allUsers = [];
      }
      renderAuth();
      setupPageAccess();
      return Boolean(session?.user);
    },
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

  // START APPLICATION
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
