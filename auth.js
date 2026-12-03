/* RK BlogSphere standalone authentication page */
(() => {
  "use strict";

  const params = new URLSearchParams(location.search);
  let mode = params.get("mode") === "signup" ? "signup" : "login";
  const rawReturnTo = params.get("returnTo") || "index.html";
  const safeReturnTo = /^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.html$/i.test(rawReturnTo) && !rawReturnTo.split("/").includes("..")
    ? rawReturnTo
    : "index.html";

  const byId = id => document.getElementById(id);
  const nameField = byId("nameField");
  const fullName = byId("fullName");
  const email = byId("email");
  const password = byId("password");
  const form = byId("authForm");
  const submitButton = byId("submitButton");
  const messageBox = byId("authMessage");

  function showMessage(text, type = "") {
    messageBox.textContent = text;
    messageBox.className = `message ${type}`.trim();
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
    const nextUrl = new URL(location.href);
    nextUrl.searchParams.set("mode", mode);
    nextUrl.searchParams.set("returnTo", safeReturnTo);
    history.replaceState({}, "", nextUrl);
  }

  byId("loginTab").addEventListener("click", event => { event.preventDefault(); setMode("login"); });
  byId("signupTab").addEventListener("click", event => { event.preventDefault(); setMode("signup"); });
  byId("homeLink").href = safeReturnTo;

  function getSupabaseClient() {
    const config = window.BLOGSPHERE_CONFIG || {};
    if (!window.supabase?.createClient) throw new Error("Supabase library could not load. Check your internet connection and reload this page.");
    if (!config.SUPABASE_URL || !config.SUPABASE_ANON_KEY) throw new Error("Supabase URL or public key is missing in config.js.");
    return window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
  }

  let db;
  try {
    db = getSupabaseClient();
  } catch (error) {
    showMessage(error.message, "error");
    submitButton.disabled = true;
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!db) return;

    const userEmail = email.value.trim();
    const userPassword = password.value;
    const userName = fullName.value.trim();
    if (!userEmail || !userPassword) {
      showMessage("Please enter your email address and password.", "error");
      return;
    }
    if (mode === "signup" && userName.length < 2) {
      showMessage("Please enter your full name (at least 2 characters).", "error");
      fullName.focus();
      return;
    }
    if (userPassword.length < 6) {
      showMessage("Password must contain at least 6 characters.", "error");
      password.focus();
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Please wait...";
    showMessage(mode === "signup" ? "Creating your account..." : "Signing you in...");

    try {
      let result;
      if (mode === "signup") {
        result = await db.auth.signUp({
          email: userEmail,
          password: userPassword,
          options: { data: { full_name: userName } }
        });
      } else {
        result = await db.auth.signInWithPassword({ email: userEmail, password: userPassword });
      }
      if (result.error) throw result.error;

      if (mode === "signup" && !result.data?.session) {
        setMode("login");
        email.value = userEmail;
        showMessage("Account created. Please check your email and verify your email address, then sign in.", "success");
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

  setMode(mode);
})();
