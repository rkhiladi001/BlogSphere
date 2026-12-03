/* RK BlogSphere authentication, User ID guidance and password recovery */
(() => {
  "use strict";

  const params = new URLSearchParams(location.search);
  const requestedMode = params.get("mode") || "login";
  let mode = requestedMode === "signup" ? "signup" : "login";
  const recoveryMode = requestedMode === "recovery" || requestedMode === "reset";
  const rawReturnTo = params.get("returnTo") || "index.html";
  const safeReturnTo = /^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.html$/i.test(rawReturnTo) && !rawReturnTo.split("/").includes("..")
    ? rawReturnTo : "index.html";
  const byId = id => document.getElementById(id);
  const nameField = byId("nameField");
  const fullName = byId("fullName");
  const email = byId("email");
  const password = byId("password");
  const form = byId("authForm");
  const submitButton = byId("submitButton");
  const messageBox = byId("authMessage");
  const mainTabs = document.querySelector(".tabs");
  const recoveryLinks = byId("authRecoveryLinks");
  const emailField = byId("emailField");

  function showMessage(text, type = "") {
    messageBox.textContent = text;
    messageBox.className = `message ${type}`.trim();
  }

  function panelMessage(id, text, type = "") {
    const node = byId(id);
    if (!node) return;
    node.textContent = text;
    node.className = `message ${type}`.trim();
  }

  function setMode(nextMode) {
    mode = nextMode === "signup" ? "signup" : "login";
    const signup = mode === "signup";
    byId("authTitle").textContent = signup ? "Create Your Account" : "Welcome Back";
    byId("authIntro").textContent = signup
      ? "Create your RK BlogSphere account using your name, email and password."
      : "Sign in to continue to RK BlogSphere.";
    nameField.hidden = !signup;
    fullName.required = signup;
    password.autocomplete = signup ? "new-password" : "current-password";
    submitButton.textContent = signup ? "Create Account" : "Sign In";
    byId("loginTab").classList.toggle("active", !signup);
    byId("signupTab").classList.toggle("active", signup);
    byId("loginTab").setAttribute("aria-current", !signup ? "page" : "false");
    byId("signupTab").setAttribute("aria-current", signup ? "page" : "false");
    showMessage("");
    ["forgotPasswordPanel", "forgotUserIdPanel", "resetPasswordPanel"].forEach(id => { byId(id).hidden = true; });
    const nextUrl = new URL(location.href);
    nextUrl.searchParams.set("mode", mode);
    nextUrl.searchParams.set("returnTo", safeReturnTo);
    history.replaceState({}, "", nextUrl);
  }

  function getSupabaseClient() {
    const config = window.BLOGSPHERE_CONFIG || {};
    if (!window.supabase?.createClient) throw new Error("Supabase library could not load. Check your internet connection and reload this page.");
    if (!config.SUPABASE_URL || !config.SUPABASE_ANON_KEY) throw new Error("Supabase URL or public key is missing in config.js.");
    if (!window.RK_SUPABASE_CLIENT) {
      window.RK_SUPABASE_CLIENT = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
    }
    return window.RK_SUPABASE_CLIENT;
  }

  let db;
  try { db = getSupabaseClient(); }
  catch (error) { showMessage(error.message, "error"); submitButton.disabled = true; }

  byId("loginTab").addEventListener("click", event => { event.preventDefault(); setMode("login"); });
  byId("signupTab").addEventListener("click", event => { event.preventDefault(); setMode("signup"); });
  byId("homeLink").href = safeReturnTo;

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!db) return;
    const userEmail = email.value.trim();
    const userPassword = password.value;
    const userName = fullName.value.trim();
    if (!userEmail || !userPassword) { showMessage("Please enter your email address and password.", "error"); return; }
    if (mode === "signup" && userName.length < 2) { showMessage("Please enter your full name (at least 2 characters).", "error"); fullName.focus(); return; }
    if (userPassword.length < 6) { showMessage("Password must contain at least 6 characters.", "error"); password.focus(); return; }

    submitButton.disabled = true;
    submitButton.textContent = "Please wait...";
    showMessage(mode === "signup" ? "Creating your account..." : "Signing you in...");
    try {
      const result = mode === "signup"
        ? await db.auth.signUp({ email: userEmail, password: userPassword, options: { data: { full_name: userName } } })
        : await db.auth.signInWithPassword({ email: userEmail, password: userPassword });
      if (result.error) throw result.error;
      if (mode === "signup" && !result.data?.session) {
        setMode("login");
        email.value = userEmail;
        showMessage("Account created. Check your email, verify your address, then sign in.", "success");
        return;
      }
      if (!result.data?.session?.user) throw new Error("Authentication completed, but no active session was returned. Please try signing in again.");
      showMessage("Signed in successfully. Opening the website...", "success");
      location.replace(safeReturnTo);
    } catch (error) {
      showMessage(error?.message || "Authentication failed. Please try again.", "error");
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = mode === "signup" ? "Create Account" : "Sign In";
    }
  });

  byId("forgotPasswordLink").addEventListener("click", event => {
    event.preventDefault();
    byId("forgotPasswordPanel").hidden = false;
    byId("forgotUserIdPanel").hidden = true;
    byId("recoveryEmail").value = email.value.trim();
    byId("recoveryEmail").focus();
  });
  byId("forgotUserIdLink").addEventListener("click", event => {
    event.preventDefault();
    byId("forgotUserIdPanel").hidden = false;
    byId("forgotPasswordPanel").hidden = true;
  });

  byId("forgotPasswordForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!db) return;
    const recoveryEmail = byId("recoveryEmail").value.trim();
    const button = byId("sendResetLink");
    if (!recoveryEmail) { panelMessage("forgotPasswordMessage", "Enter the email address used at sign-up.", "error"); return; }
    button.disabled = true;
    panelMessage("forgotPasswordMessage", "Sending password reset email...");
    try {
      const redirectTo = `${location.origin}${location.pathname}?mode=recovery`;
      const { error } = await db.auth.resetPasswordForEmail(recoveryEmail, { redirectTo });
      if (error) throw error;
      panelMessage("forgotPasswordMessage", "Request submitted. Check your inbox and spam folder for the secure reset link.", "success");
    } catch (error) {
      panelMessage("forgotPasswordMessage", error?.message || "Could not send the reset email.", "error");
    } finally { button.disabled = false; }
  });

  function showRecoveryMode() {
    mode = "recovery";
    byId("authTitle").textContent = "Reset Your Password";
    byId("authIntro").textContent = "Enter and confirm your new password below.";
    mainTabs.hidden = true;
    form.hidden = true;
    recoveryLinks.hidden = true;
    ["forgotPasswordPanel", "forgotUserIdPanel"].forEach(id => { byId(id).hidden = true; });
    byId("resetPasswordPanel").hidden = false;
    byId("homeLink").href = "index.html";
    const nextUrl = new URL(location.href);
    nextUrl.searchParams.set("mode", "recovery");
    history.replaceState({}, "", nextUrl);
  }

  byId("resetPasswordForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!db) return;
    const nextPassword = byId("newPassword").value;
    const confirmPassword = byId("confirmNewPassword").value;
    const button = byId("saveNewPassword");
    if (nextPassword.length < 6) { panelMessage("resetPasswordMessage", "Password must contain at least 6 characters.", "error"); return; }
    if (nextPassword !== confirmPassword) { panelMessage("resetPasswordMessage", "The passwords do not match.", "error"); return; }
    button.disabled = true;
    panelMessage("resetPasswordMessage", "Updating your password...");
    try {
      const { data: sessionData, error: sessionError } = await db.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData?.session) throw new Error("The reset link is invalid or has expired. Request a new password reset link.");
      const { error } = await db.auth.updateUser({ password: nextPassword });
      if (error) throw error;
      panelMessage("resetPasswordMessage", "Password updated successfully. You can now sign in with your new password.", "success");
      await db.auth.signOut();
      setTimeout(() => { location.replace("auth.html?mode=login"); }, 1400);
    } catch (error) {
      panelMessage("resetPasswordMessage", error?.message || "Password could not be updated.", "error");
    } finally { button.disabled = false; }
  });

  if (recoveryMode) showRecoveryMode();
  else setMode(mode);
})();
