/* RK BlogSphere — Dashboard-only experience controller.
   Authentication and data operations remain owned by the existing app.js + shared header.
   This file only synchronizes the dashboard view and its local navigation. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const roleNames = {
    user: 'Reader', reader: 'Reader', contributor: 'Contributor', author: 'Author',
    editor: 'Editor', admin: 'Admin', super_admin: 'Super Admin', superadmin: 'Super Admin'
  };
  const navItems = [
    { id: 'rolePanel', label: 'Overview', icon: '⌂' },
    { id: 'write-section', label: 'Writing Studio', icon: '✎' },
    { id: 'my-posts-section', label: 'My Articles', icon: '▤' },
    { id: 'review-section', label: 'Moderation', icon: '✓' },
    { id: 'category-section', label: 'Categories', icon: '▦' },
    { id: 'user-management-section', label: 'User Management', icon: '♙' }
  ];

  function normalizeRole(value) {
    const role = String(value || 'user').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (role === 'superadmin') return 'super_admin';
    if (role === 'member' || role === 'reader') return 'user';
    return role;
  }

  function sectionIsAvailable(id) {
    const target = $(id);
    if (!target || target.hidden) return false;
    let parent = target.parentElement;
    while (parent && parent.id !== 'dashboardPage') {
      if (parent.hidden) return false;
      parent = parent.parentElement;
    }
    return true;
  }

  function renderLocalNavigation() {
    const host = $('dbSectionNav');
    if (!host) return;
    const available = navItems.filter((item) => sectionIsAvailable(item.id));
    if (!available.length) {
      host.innerHTML = '<span class="db-nav-loading">Sign in to view your available dashboard sections.</span>';
      return;
    }
    host.innerHTML = available.map((item, index) => `
      <a class="db-local-link${index === 0 ? ' is-active' : ''}" href="#${item.id}" data-db-nav="${item.id}">
        <span class="db-local-icon" aria-hidden="true">${item.icon}</span>
        <span>${item.label}</span>
        <span class="db-local-arrow" aria-hidden="true">›</span>
      </a>`).join('');
  }

  function initials(name) {
    return String(name || 'Reader').trim().split(/\s+/).slice(0, 2)
      .map((part) => part.charAt(0)).join('').toUpperCase() || 'R';
  }

  function updateAccountCard(context) {
    const bar = $('dbAccountBar');
    const pill = $('dbSessionPill');
    const welcome = $('dashboardWelcome');
    const signedIn = Boolean(context?.session?.user);
    if (bar) bar.hidden = !signedIn;
    if (pill) {
      pill.textContent = signedIn ? '● Secure session active' : '○ Sign in required';
      pill.classList.toggle('is-online', signedIn);
    }
    if (!signedIn) {
      if ($('dbDashboardMessage')) $('dbDashboardMessage').textContent = 'Sign in to load the tools assigned to your account.';
      return;
    }

    const profile = context.profile || {};
    const user = context.session.user;
    const name = profile.full_name || profile.username || user.user_metadata?.full_name || user.email || 'Member';
    const role = normalizeRole(profile.role || context.role);
    const roleLabel = roleNames[role] || 'Member';
    const avatar = $('dbAccountAvatar');
    if (avatar) {
      if (profile.avatar_url) {
        avatar.innerHTML = `<img src="${String(profile.avatar_url).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}" alt="">`;
      } else {
        avatar.textContent = initials(name);
      }
    }
    if ($('dbAccountName')) $('dbAccountName').textContent = name;
    if ($('dbAccountEmail')) $('dbAccountEmail').textContent = user.email || '';
    if ($('dbAccountRole')) $('dbAccountRole').textContent = roleLabel;
    if ($('dbDashboardMessage')) $('dbDashboardMessage').textContent = `${roleLabel} workspace loaded. Choose a section to continue.`;
    if (welcome) welcome.hidden = true;
  }

  async function refreshDashboard() {
    const button = $('dbRefreshBtn');
    const status = $('dbDashboardMessage');
    if (button) { button.disabled = true; button.classList.add('is-loading'); }
    if (status) status.textContent = 'Refreshing your secure session and dashboard permissions…';

    try {
      for (let attempt = 0; attempt < 30 && (!window.BLOGSPHERE || !window.RK_HEADER); attempt += 1) {
        await wait(100);
      }
      if (!window.BLOGSPHERE) throw new Error('The main website app.js did not initialize.');

      let context = null;
      if (window.RK_HEADER?.refresh) {
        try { context = await window.RK_HEADER.refresh(); }
        catch (headerError) { console.warn('Header session refresh:', headerError); }
      }

      let hasSession = false;
      if (context?.session?.user && window.BLOGSPHERE.applySharedSession) {
        hasSession = await window.BLOGSPHERE.applySharedSession(context);
      } else if (window.BLOGSPHERE.refreshSession) {
        hasSession = await window.BLOGSPHERE.refreshSession();
      }

      if (hasSession && window.RK_HEADER?.getContext) {
        context = window.RK_HEADER.getContext() || context;
        updateAccountCard(context);
        if (status) status.textContent = 'Dashboard refreshed. Your role-based sections are up to date.';
        // These are existing app.js operations and retain their existing RLS checks.
        window.BLOGSPHERE.loadModerationQueue?.();
        window.BLOGSPHERE.loadAllUsers?.();
      } else {
        updateAccountCard(null);
        if (status) status.textContent = 'No active session was found. Sign in on this website, then refresh the dashboard.';
      }
      renderLocalNavigation();
    } catch (error) {
      console.error('Dashboard refresh failed:', error);
      if (status) status.textContent = `Dashboard could not refresh: ${error.message}`;
      const pill = $('dbSessionPill');
      if (pill) { pill.textContent = 'Session check failed'; pill.classList.remove('is-online'); }
    } finally {
      if (button) { button.disabled = false; button.classList.remove('is-loading'); }
    }
  }

  function bindLocalNavigation() {
    document.addEventListener('click', (event) => {
      const link = event.target.closest('[data-db-nav]');
      if (!link) return;
      const id = link.getAttribute('data-db-nav');
      const target = $(id);
      if (!target || !sectionIsAvailable(id)) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.querySelectorAll('.db-local-link').forEach((item) => item.classList.toggle('is-active', item === link));
    });

    $('dbRefreshReview')?.addEventListener('click', () => {
      window.BLOGSPHERE?.loadModerationQueue?.();
    });
    $('dbRefreshBtn')?.addEventListener('click', refreshDashboard);
  }

  function installDashboardStyles() {
    // common-header.js injects site-wide styles while it initializes. Append the
    // dashboard stylesheet afterward so its page-local rules do not affect other pages.
    if (document.getElementById('rkDashboardStyles')) return;
    const link = document.createElement('link');
    link.id = 'rkDashboardStyles';
    link.rel = 'stylesheet';
    link.href = 'dashboard.css?v=20261209-1';
    document.head.appendChild(link);
  }

  function observeRoleContent() {
    const targets = ['rolePanel', 'dashboardWelcome', 'writerArea', 'reviewArea', 'adminArea', 'superAdminArea'];
    const observer = new MutationObserver(() => {
      renderLocalNavigation();
      const context = window.RK_HEADER?.getContext?.();
      if (context) updateAccountCard(context);
    });
    targets.map($).filter(Boolean).forEach((node) => observer.observe(node, {
      attributes: true, childList: true, subtree: true, attributeFilter: ['hidden', 'class']
    }));
  }

  async function boot() {
    installDashboardStyles();
    bindLocalNavigation();
    observeRoleContent();
    renderLocalNavigation();

    // The shared header and app.js both use the singleton Supabase client. Give
    // their initial session/profile lookups time to finish, then synchronize once.
    await wait(350);
    await refreshDashboard();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
