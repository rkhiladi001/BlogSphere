/* RK BlogSphere Dashboard sync bridge.
   app.js remains the single owner of dashboard permission and feature rendering. */
(() => {
  'use strict';

  async function syncDashboard() {
    if (typeof window.BLOGSPHERE?.refreshDashboard !== 'function') {
      console.warn('Dashboard refresh bridge is not ready; app.js must load before dashboard-session.js.');
      return;
    }
    try {
      const result = await window.BLOGSPHERE.refreshDashboard();
      const status = document.getElementById('dashboardSessionStatus');
      if (status) status.textContent = result.loggedIn ? '' : 'Please sign in to open your role workspace.';
      if (location.hash) {
        const id = decodeURIComponent(location.hash.slice(1));
        const target = document.getElementById(id);
        if (target && !target.closest('[hidden]')) {
          requestAnimationFrame(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        }
      }
    } catch (error) {
      console.error('Dashboard session sync failed:', error);
      const welcome = document.getElementById('dashboardWelcome');
      const panel = document.getElementById('rolePanel');
      const status = document.getElementById('dashboardSessionStatus');
      if (status) status.textContent = 'Dashboard could not refresh: ' + (error.message || 'Unknown error');
      // Do not show a false signed-out card when the shared header has already verified a session.
      if (window.RK_HEADER?.session?.user) {
        welcome?.setAttribute('hidden', '');
        if (panel && !panel.innerHTML.trim()) {
          panel.hidden = false;
          panel.textContent = 'Your account is signed in. Please refresh the page to reload dashboard tools.';
        }
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncDashboard, { once: true });
  } else {
    syncDashboard();
  }
})();
