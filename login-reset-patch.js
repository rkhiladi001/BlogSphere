/* RK BlogSphere — Forgot Password Redirect Patch for reset-password.html */
(() => {
  "use strict";

  function getClient() {
    if (typeof window.getRKSupabaseClient === "function") return window.getRKSupabaseClient();
    if (window.RK_SUPABASE_CLIENT) return window.RK_SUPABASE_CLIENT;
    if (window.supabase?.createClient && window.BLOGSPHERE_CONFIG?.SUPABASE_URL && window.BLOGSPHERE_CONFIG?.SUPABASE_ANON_KEY) {
      return window.supabase.createClient(window.BLOGSPHERE_CONFIG.SUPABASE_URL, window.BLOGSPHERE_CONFIG.SUPABASE_ANON_KEY);
    }
    return null;
  }

  window.rkSendPasswordReset = async function rkSendPasswordReset(email) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail) throw new Error("Please enter your registered email address.");
    const db = getClient();
    if (!db?.auth) throw new Error("Supabase auth client not initialized.");

    const redirectTo = `${window.location.origin}/reset-password.html`;
    const { error } = await db.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
    if (error) throw error;
    return true;
  };

  document.addEventListener("click", async (e) => {
    const trigger = e.target.closest("#forgotPassword, [data-forgot-password], a[href*='reset']");
    if (!trigger) return;
    if (trigger.tagName === "A" && trigger.getAttribute("href") === "reset-password.html") return;

    const emailInput = document.querySelector("#loginEmail, #email, input[type='email']");
    const email = (emailInput?.value || "").trim();
    if (!email) return;

    e.preventDefault();
    try {
      await window.rkSendPasswordReset(email);
      alert("Password reset link sent to " + email + ". Check your email to set a new password.");
    } catch (err) {
      alert(err?.message || "Failed to send password reset email.");
    }
  }, true);
})();
