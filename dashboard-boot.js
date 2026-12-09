/* Dashboard session bridge.
   Uses the same session already confirmed by the shared header. This prevents
   the header and Dashboard from disagreeing about whether a user is signed in. */
(() => {
  "use strict";
  const message = document.getElementById("dashboardAuthMessage");
  const status = document.getElementById("dashboardSessionStatus");
  const welcome = document.getElementById("dashboardWelcome");
  const rolePanel = document.getElementById("rolePanel");
  const login = document.querySelector("[data-dashboard-login]");
  const refresh = document.getElementById("dashboardRefreshSession");
  let checking = false;

  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  function showSignedIn() {
    if (rolePanel && !rolePanel.hidden) {
      if (welcome) welcome.hidden = true;
      if (message) message.textContent = "Your account is connected. Your role-based dashboard is ready.";
      if (status) status.textContent = "Dashboard loaded successfully.";
      return true;
    }
    return false;
  }

  async function refreshDashboard() {
    if (checking) return;
    checking = true;
    if (message) message.textContent = "Checking your account session…";
    if (status) status.textContent = "Connecting Dashboard to the shared account session…";
    try {
      // Both objects are created by app.js/common-header.js on this page.
      for (let i = 0; i < 30 && (!window.RK_HEADER || !window.BLOGSPHERE); i += 1) await wait(100);
      if (!window.RK_HEADER || !window.BLOGSPHERE) {
        throw new Error("The shared header or application script did not initialize. Check common-header.js and app.js are loaded.");
      }

      let context = null;
      try {
        context = await window.RK_HEADER.refresh();
      } catch (headerError) {
        console.warn("Shared header session refresh failed:", headerError);
        context = window.RK_HEADER.getContext?.() || null;
      }

      let session = context?.session || null;
      if (session?.user) {
        await window.BLOGSPHERE.applySharedSession(context);
      } else {
        // The app uses the same singleton client configured in config.js.
        const found = await window.BLOGSPHERE.refreshSession();
        if (!found) {
          // One final header read handles a just-completed login/token refresh.
          context = await window.RK_HEADER.refresh();
          session = context?.session || null;
          if (session?.user) await window.BLOGSPHERE.applySharedSession(context);
        }
      }

      if (showSignedIn()) return;
      if (message) message.textContent = "Your session was found, but the role panel is still being prepared. Use Refresh Session once more if it does not appear.";
      if (status) status.textContent = "Session check complete; waiting for role/profile data.";
      await wait(350);
      if (showSignedIn()) return;
      if (context?.session?.user || session?.user) {
        if (status) status.textContent = "You are signed in, but dashboard rendering did not finish. Reload this page and check the browser console if it repeats.";
      } else {
        if (message) message.textContent = "Please sign in to access your dashboard.";
        if (status) status.textContent = "No active session was found. Sign in on this same website and then refresh the Dashboard.";
        if (welcome) welcome.hidden = false;
      }
    } catch (error) {
      console.error("Dashboard session refresh failed:", error);
      if (message) message.textContent = "Dashboard could not finish loading: " + (error.message || "Unknown error");
      if (status) status.textContent = "Check that config.js, app.js and common-header.js load correctly, then retry.";
    } finally {
      checking = false;
    }
  }

  login?.addEventListener("click", () => {
    if (window.BLOGSPHERE?.openLogin) window.BLOGSPHERE.openLogin();
    else location.href = "auth.html?mode=login&next=dashboard.html";
  });
  refresh?.addEventListener("click", refreshDashboard);
  window.addEventListener("focus", () => { if (!document.hidden) refreshDashboard(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshDashboard(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", refreshDashboard, { once: true });
  else setTimeout(refreshDashboard, 80);
})();
