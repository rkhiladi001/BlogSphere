/* Dashboard session hydration helper. Keeps app.js as the single role-panel renderer. */
(() => {
  "use strict";
  const message = document.getElementById("dashboardAuthMessage");
  const status = document.getElementById("dashboardSessionStatus");
  const login = document.querySelector("[data-dashboard-login]");
  const refresh = document.getElementById("dashboardRefreshSession");
  const client = () => typeof window.getRKSupabaseClient === "function" ? window.getRKSupabaseClient() : null;

  function showSignedIn() {
    const panel = document.getElementById("rolePanel");
    if (panel && !panel.hidden) {
      if (message) message.textContent = "Your account is connected. Your role-based dashboard is ready.";
      if (status) status.textContent = "Dashboard loaded successfully.";
      return true;
    }
    return false;
  }

  async function refreshDashboard() {
    if (message) message.textContent = "Checking your account session…";
    if (status) status.textContent = "Refreshing dashboard access…";
    try {
      const db = client();
      if (!db) throw new Error("Supabase client is not ready. Check config.js and the Supabase library script.");
      let session = null;
      for (let i = 0; i < 4; i += 1) {
        const result = await db.auth.getSession();
        if (result.error) throw result.error;
        session = result.data?.session || null;
        if (session?.user) break;
        if (i < 3) await new Promise(resolve => setTimeout(resolve, 250));
      }
      if (session?.user && window.BLOGSPHERE?.refreshSession) {
        await window.BLOGSPHERE.refreshSession();
        if (showSignedIn()) return;
        if (message) message.textContent = "You are signed in. Loading your role and dashboard features…";
        if (status) status.textContent = "Session found; role/profile is being checked.";
        return;
      }
      if (message) message.textContent = "Please sign in to access your dashboard.";
      if (status) status.textContent = "No active Supabase session was found in this browser. Sign in again if this continues.";
    } catch (error) {
      console.error("Dashboard session refresh failed:", error);
      if (message) message.textContent = "Dashboard could not verify your session: " + (error.message || "Unknown error");
      if (status) status.textContent = "Check your connection and try Refresh Session.";
    }
  }

  login?.addEventListener("click", () => {
    if (!window.BLOGSPHERE?.openLogin) location.href = "auth.html?mode=login";
  });
  refresh?.addEventListener("click", refreshDashboard);
  window.addEventListener("focus", () => { refreshDashboard(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshDashboard(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", refreshDashboard, { once: true });
  else setTimeout(refreshDashboard, 150);
})();
