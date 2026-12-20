/* RK BlogSphere Phase 4
   Reader Account Dashboard
*/

(() => {
  "use strict";

  function normalizeIgUsername(raw) {
    return String(raw || "").trim().replace(/^@+/, "").toLowerCase();
  }
  const IG_USERNAME_RE = /^[a-z0-9](?:[a-z0-9._]{1,28}[a-z0-9])?$/;


  const cfg = window.BLOGSPHERE_CONFIG || {};

  const status = document.getElementById("p4-status");
  const dashboard = document.getElementById("p4-dashboard");

  if (
    !window.supabase ||
    !cfg.SUPABASE_URL ||
    !cfg.SUPABASE_ANON_KEY
  ) {
    status.textContent =
      "Supabase configuration is missing.";

    return;
  }

  const db = typeof window.getRKSupabaseClient === 'function'
    ? window.getRKSupabaseClient()
    : (window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY));

  const $ = id => document.getElementById(id);

  let user = null;
  let profile = null;

  $("p4-year").textContent =
    new Date().getFullYear();

  function dateText(value) {
    if (!value) return "";

    const d = new Date(value);

    if (Number.isNaN(d.getTime())) return "";

    return d.toLocaleString();
  }

  function empty(container, text) {
    container.innerHTML = "";

    const message = document.createElement("p");

    message.className = "p4-empty";
    message.textContent = text;

    container.appendChild(message);
  }

  function createLink(url, text) {
    const link = document.createElement("a");

    link.textContent = text;

    link.href = url;

    return link;
  }

  function articleLink(id) {
    return "phase3-reader.html?id=" +
      encodeURIComponent(id);
  }

  function validImageUrl(url) {
    if (!url) return false;

    try {
      const parsed = new URL(url);

      return (
        parsed.protocol === "https:" ||
        parsed.protocol === "http:"
      );
    } catch {
      return false;
    }
  }

  function displayAvatar(url) {
    const img = $("p4-avatar-preview");
    const placeholder = $("p4-avatar-placeholder");

    if (validImageUrl(url)) {
      img.src = url;
      img.hidden = false;
      placeholder.hidden = true;

      img.onerror = () => {
        img.hidden = true;
        placeholder.hidden = false;
      };
    } else {
      img.hidden = true;
      placeholder.hidden = false;
    }
  }

  async function getUser() {
    const sessionResult = await db.auth.getSession();
    user = sessionResult.data?.session?.user || null;
    if (!user) {
      const result = await db.auth.getUser();
      user = result.data?.user || null;
    }
    return user;
  }

  async function loadProfile() {
    const result = await db
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (result.error) {
      throw result.error;
    }

    profile = result.data || {};

    $("p4-username").value =
      profile.username || "";

    $("p4-bio").value =
      profile.bio || "";

    const mobileKey =
      "mobile_number" in profile
        ? "mobile_number"
        : "phone" in profile
        ? "phone"
        : "mobile" in profile
        ? "mobile"
        : null;

    $("p4-mobile").value =
      mobileKey ? profile[mobileKey] || "" : "";

    const avatarKey =
      "avatar_url" in profile
        ? "avatar_url"
        : "profile_photo" in profile
        ? "profile_photo"
        : "photo_url" in profile
        ? "photo_url"
        : null;

    const avatar =
      avatarKey ? profile[avatarKey] || "" : "";

    $("p4-avatar").value = avatar;

    displayAvatar(avatar);

    const meta = user?.user_metadata || {};
    const resolvedFullName = profile.full_name || meta.full_name || "";
    const resolvedDob = profile.dob || meta.dob || "";
    const resolvedGender = profile.gender || meta.gender || "";
    const resolvedState = profile.state || meta.state || "";
    const resolvedDistrict = profile.district || meta.district || "";

    if ($("p4-fullname")) $("p4-fullname").value = resolvedFullName || "—";
    if ($("p4-dob")) $("p4-dob").value = resolvedDob || "—";
    if ($("p4-gender")) $("p4-gender").value = resolvedGender || "—";
    if ($("p4-state")) $("p4-state").value = resolvedState || "—";
    if ($("p4-district")) $("p4-district").value = resolvedDistrict || "—";

    // If profile table lacked these values yet (e.g. from signup metadata), sync once if empty
    const missingSync = {};
    if (!profile.full_name && resolvedFullName && "full_name" in profile) missingSync.full_name = resolvedFullName;
    if (!profile.dob && resolvedDob && "dob" in profile) missingSync.dob = resolvedDob;
    if (!profile.gender && resolvedGender && "gender" in profile) missingSync.gender = resolvedGender;
    if (!profile.state && resolvedState && "state" in profile) missingSync.state = resolvedState;
    if (!profile.district && resolvedDistrict && "district" in profile) missingSync.district = resolvedDistrict;
    if (Object.keys(missingSync).length) {
      try { await db.from("profiles").update(missingSync).eq("id", user.id); } catch (_) {}
    }

    profile._mobileKey = mobileKey;
    // avatar_url is the canonical field used by the shared header and app profile.
    profile._avatarKey = avatarKey || "avatar_url";
  }

  async function uploadProfilePhoto() {
    const input = $("p4-avatar-file");
    const file = input?.files?.[0];
    const msg = $("p4-profile-message");
    if (!file) return;

    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
    if (!allowedTypes.has(file.type)) {
      msg.textContent = "Please select a JPG, PNG, WEBP or GIF image.";
      input.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      msg.textContent = "Profile photo must be 5 MB or smaller.";
      input.value = "";
      return;
    }
    if (!user?.id) {
      msg.textContent = "Please sign in again before uploading a profile photo.";
      return;
    }

    const avatarKey = profile?._avatarKey || "avatar_url";

    const uploadButton = $("p4-profile-form")?.querySelector('button[type="submit"]');
    if (uploadButton) uploadButton.disabled = true;
    input.disabled = true;

    try {
      msg.textContent = "Uploading profile photo...";
      const extension = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const unique = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const path = `${user.id}/${unique}.${extension}`;
      const upload = await db.storage.from("profile-photos").upload(path, file, {
        upsert: false,
        cacheControl: "3600",
        contentType: file.type
      });
      if (upload.error) throw upload.error;

      const publicURL = db.storage.from("profile-photos").getPublicUrl(path).data.publicUrl;
      if (!validImageUrl(publicURL)) throw new Error("Supabase returned an invalid image URL.");

      msg.textContent = "Saving photo to your profile...";
      const updates = { [avatarKey]: publicURL };
      const saved = await db.from("profiles")
        .update(updates)
        .eq("id", user.id)
        .select("id,avatar_url")
        .maybeSingle();
      if (saved.error || !saved.data) {
        await db.storage.from("profile-photos").remove([path]);
        throw new Error("Photo uploaded but could not be saved to your profile. Run the Profile Photo SQL setup. " + (saved.error?.message || "No profile row was updated."));
      }

      profile[avatarKey] = publicURL;
      profile.avatar_url = publicURL;
      profile._avatarKey = avatarKey;
      $("p4-avatar").value = publicURL;
      displayAvatar(publicURL);
      msg.textContent = "Profile photo uploaded and saved successfully.";
      if (window.RK_HEADER?.refresh) {
        try { await window.RK_HEADER.refresh(); }
        catch (headerError) { console.warn("Header avatar refresh failed:", headerError); }
      }
    } catch (error) {
      console.error("Profile photo upload failed:", error);
      msg.textContent = "Photo upload failed: " + (error.message || "Check the profile-photos bucket and storage policies in Supabase.");
    } finally {
      input.value = "";
      input.disabled = false;
      if (uploadButton) uploadButton.disabled = false;
    }
  }

  async function saveProfile(event) {
    event.preventDefault();

    const message = $("p4-profile-message");

    message.textContent = "Saving profile...";

    const username = normalizeIgUsername($("p4-username").value);

    const bio =
      $("p4-bio").value.trim();

    const mobile =
      $("p4-mobile").value.trim();

    const avatar =
      $("p4-avatar").value.trim();

    if (username && !IG_USERNAME_RE.test(username)) {
      message.textContent =
        "Username 3–30 chars (lowercase letters, numbers, dot, underscore) hona chahiye.";
      return;
    }

    if (bio.length > 1000) {
      message.textContent =
        "Bio must be 1000 characters or less.";

      return;
    }

    if (avatar && !validImageUrl(avatar)) {
      message.textContent =
        "Please enter a valid HTTP or HTTPS photo URL.";

      return;
    }

    const updates = {};

    if ("username" in profile) {
      updates.username = username;
    } else {
      message.textContent =
        "Username column is not available in your profile table.";

      return;
    }

    if ("bio" in profile) {
      updates.bio = bio;
    }

    if (profile._mobileKey) {
      updates[profile._mobileKey] = mobile;
    }

    if (profile._avatarKey) {
      updates[profile._avatarKey] = avatar || null;
    }

    if (
      !profile._avatarKey &&
      avatar
    ) {
      message.textContent =
        "Your profile table has no photo URL column.";

      return;
    }

    const result = await db
      .from("profiles")
      .update(updates)
      .eq("id", user.id);

    if (result.error) {
      message.textContent =
        "Save failed: " + result.error.message;

      console.error(result.error);

      return;
    }

    message.textContent =
      "Profile updated successfully.";

    displayAvatar(avatar);
    if (window.RK_HEADER?.refresh) {
      try { await window.RK_HEADER.refresh(); }
      catch (headerError) { console.warn("Header refresh failed:", headerError); }
    }
  }

  async function loadBookmarks() {
    const container = $("p4-bookmarks");

    empty(container, "Loading bookmarks...");

    const result = await db
      .from("bookmarks")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (result.error) {
      empty(
        container,
        "Unable to load bookmarks: " +
        result.error.message
      );

      console.error(result.error);

      return;
    }

    const rows = result.data || [];

    if (!rows.length) {
      empty(container, "You have no saved articles yet.");

      return;
    }

    container.innerHTML = "";

    for (const row of rows) {
      const card = document.createElement("div");

      card.className = "p4-item";

      const title = document.createElement("h3");

      title.textContent =
        "Saved Article";

      const link = createLink(
        articleLink(row.post_id),
        "Open Article"
      );

      const date = document.createElement("div");

      date.className = "p4-date";

      date.textContent =
        dateText(row.created_at);

      const remove = document.createElement("button");

      remove.type = "button";

      remove.textContent =
        "Remove Bookmark";

      remove.addEventListener("click", async () => {
        if (!confirm("Remove this bookmark?")) {
          return;
        }

        const deletion = await db
          .from("bookmarks")
          .delete()
          .eq("post_id", row.post_id)
          .eq("user_id", user.id);

        if (deletion.error) {
          alert(deletion.error.message);

          return;
        }

        await loadBookmarks();
      });

      card.append(title, date, link, remove);

      container.appendChild(card);
    }
  }

  async function loadComments() {
    const container = $("p4-comments");

    empty(container, "Loading comments...");

    const result = await db
      .from("comments")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (result.error) {
      empty(
        container,
        "Unable to load comments: " +
        result.error.message
      );

      console.error(result.error);

      return;
    }

    const rows = result.data || [];

    if (!rows.length) {
      empty(container, "You haven't posted any comments yet.");

      return;
    }

    container.innerHTML = "";

    rows.forEach(row => {
      const card = document.createElement("div");

      card.className = "p4-item";

      const title = document.createElement("h3");

      title.textContent = "Your Comment";

      const text = document.createElement("p");

      text.textContent = row.content || "";

      const date = document.createElement("div");

      date.className = "p4-date";

      date.textContent =
        dateText(row.created_at);

      const link = createLink(
        articleLink(row.post_id),
        "Open Related Article"
      );

      card.append(title, text, date, link);

      container.appendChild(card);
    });
  }

  async function loadNotifications() {
    const container = $("p4-notifications");

    empty(container, "Loading notifications...");

    const result = await db
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (result.error) {
      empty(
        container,
        "Unable to load notifications: " +
        result.error.message
      );

      console.error(result.error);

      return;
    }

    const rows = result.data || [];

    if (!rows.length) {
      empty(container, "You have no notifications.");

      return;
    }

    container.innerHTML = "";

    rows.forEach(row => {
      const card = document.createElement("div");

      card.className = "p4-item";

      const read =
        row.is_read === true;

      card.classList.add(
        read ? "p4-read" : "p4-unread"
      );

      const title = document.createElement("h3");

      title.textContent =
        row.title || "Notification";

      const message = document.createElement("p");

      message.textContent =
        row.message || row.content || "";

      const date = document.createElement("div");

      date.className = "p4-date";

      date.textContent =
        dateText(row.created_at);

      card.append(title, message, date);

      if (!read && "is_read" in row) {
        const button = document.createElement("button");

        button.type = "button";

        button.textContent =
          "Mark as Read";

        button.addEventListener("click", async () => {
          const update = await db
            .from("notifications")
            .update({ is_read: true })
            .eq("id", row.id)
            .eq("user_id", user.id);

          if (update.error) {
            alert(update.error.message);

            return;
          }

          await loadNotifications();
        });

        card.appendChild(button);
      }

      if (row.post_id) {
        const link = createLink(
          articleLink(row.post_id),
          "Open Article"
        );

        card.appendChild(link);
      }

      container.appendChild(card);
    });
  }

  // ---------------- ACCOUNT SECURITY: TOTP MFA ----------------
  let pendingMfaFactorId = null;

  function securityMessage(id, text, isError = false) {
    const node = $(id);
    if (!node) return;
    node.textContent = text || "";
    node.style.color = isError ? "#b42332" : "";
  }

  async function loadMfaFactors() {
    const statusNode = $("p4-mfa-status");
    const factorsNode = $("p4-mfa-factors");
    const enableButton = $("p4-mfa-enable");
    if (!db.auth.mfa || typeof db.auth.mfa.listFactors !== "function") {
      statusNode.textContent = "Two-step verification is not available in the current Supabase Auth configuration.";
      enableButton.disabled = true;
      return;
    }

    statusNode.textContent = "Checking verification status...";
    factorsNode.innerHTML = "";
    try {
      const { data, error } = await db.auth.mfa.listFactors();
      if (error) throw error;
      const allTotpFactors = data?.totp || [];
      const totpFactors = allTotpFactors.filter(factor => factor.status === "verified");
      const pendingFactors = allTotpFactors.filter(factor => factor.status !== "verified");
      if (!totpFactors.length && pendingFactors.length) {
        statusNode.textContent = "An authenticator setup was started but not verified. Remove the incomplete setup before starting again.";
        enableButton.hidden = true;
      } else if (!totpFactors.length) {
        statusNode.textContent = "Two-step verification is currently off.";
        enableButton.hidden = false;
      } else {
        statusNode.textContent = "Two-step verification is enabled. Your next sign-in will require an authenticator code.";
        enableButton.hidden = true;
      }

      pendingFactors.forEach(factor => {
        const item = document.createElement("div");
        item.className = "p4-factor-item";
        const name = document.createElement("span");
        name.textContent = `${factor.friendly_name || "Authenticator app"} (not verified)`;
        const discardButton = document.createElement("button");
        discardButton.type = "button";
        discardButton.textContent = "Remove incomplete setup";
        discardButton.addEventListener("click", async () => {
          discardButton.disabled = true;
          try {
            const { error: removeError } = await db.auth.mfa.unenroll({ factorId: factor.id });
            if (removeError) throw removeError;
            securityMessage("p4-mfa-message", "Incomplete authenticator setup removed.");
            await loadMfaFactors();
          } catch (removeError) {
            securityMessage("p4-mfa-message", removeError.message || "Could not remove incomplete setup.", true);
            discardButton.disabled = false;
          }
        });
        item.append(name, discardButton);
        factorsNode.appendChild(item);
      });

      totpFactors.forEach(factor => {
        const item = document.createElement("div");
        item.className = "p4-factor-item";
        const name = document.createElement("span");
        name.textContent = factor.friendly_name || "Authenticator app";
        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.textContent = "Remove authenticator";
        removeButton.addEventListener("click", () => removeMfaFactor(factor.id, removeButton));
        item.append(name, removeButton);
        factorsNode.appendChild(item);
      });
    } catch (error) {
      console.error("Could not load MFA factors:", error);
      statusNode.textContent = "Could not check two-step verification: " + (error.message || "Unknown error");
      enableButton.disabled = true;
    }
  }

  async function beginMfaEnrollment() {
    const button = $("p4-mfa-enable");
    button.disabled = true;
    securityMessage("p4-mfa-message", "Creating your authenticator setup...");
    try {
      const { data, error } = await db.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "RK BlogSphere Authenticator"
      });
      if (error) throw error;
      if (!data?.id || !data?.totp?.qr_code || !data?.totp?.secret) {
        throw new Error("Supabase did not return the authenticator QR code and setup key.");
      }
      pendingMfaFactorId = data.id;
      $("p4-mfa-qr").src = data.totp.qr_code;
      $("p4-mfa-secret").textContent = data.totp.secret;
      $("p4-mfa-code").value = "";
      $("p4-mfa-setup").hidden = false;
      securityMessage("p4-mfa-message", "Scan the QR code, then enter the current 6-digit code from your app.");
      $("p4-mfa-code").focus();
    } catch (error) {
      console.error("MFA enrollment failed:", error);
      securityMessage("p4-mfa-message", "Could not start setup: " + (error.message || "Unknown error"), true);
    } finally {
      button.disabled = false;
    }
  }

  async function verifyMfaEnrollment() {
    const code = $("p4-mfa-code").value.replace(/\s+/g, "");
    if (!pendingMfaFactorId) {
      securityMessage("p4-mfa-message", "Start authenticator setup again.", true);
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      securityMessage("p4-mfa-message", "Enter the 6-digit code from your authenticator app.", true);
      return;
    }
    const button = $("p4-mfa-verify");
    button.disabled = true;
    securityMessage("p4-mfa-message", "Verifying your authenticator code...");
    try {
      const challenge = await db.auth.mfa.challenge({ factorId: pendingMfaFactorId });
      if (challenge.error) throw challenge.error;
      const verification = await db.auth.mfa.verify({
        factorId: pendingMfaFactorId,
        challengeId: challenge.data.id,
        code
      });
      if (verification.error) throw verification.error;
      pendingMfaFactorId = null;
      $("p4-mfa-setup").hidden = true;
      securityMessage("p4-mfa-message", "Two-step verification enabled successfully. Keep access to your authenticator app for future sign-ins.");
      await loadMfaFactors();
    } catch (error) {
      console.error("MFA enrollment verification failed:", error);
      securityMessage("p4-mfa-message", "Code verification failed: " + (error.message || "Check the code and try again."), true);
    } finally {
      button.disabled = false;
    }
  }

  async function cancelMfaEnrollment() {
    if (pendingMfaFactorId) {
      try {
        const { error } = await db.auth.mfa.unenroll({ factorId: pendingMfaFactorId });
        if (error) console.warn("Pending MFA factor cleanup failed:", error);
      } catch (error) {
        console.warn("Pending MFA factor cleanup failed:", error);
      }
    }
    pendingMfaFactorId = null;
    $("p4-mfa-setup").hidden = true;
    securityMessage("p4-mfa-message", "Authenticator setup cancelled.");
    await loadMfaFactors();
  }

  async function removeMfaFactor(factorId, button) {
    const code = prompt("Enter the current 6-digit code from your authenticator app to remove this device:");
    if (code === null) return;
    const cleanCode = code.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleanCode)) {
      securityMessage("p4-mfa-message", "Enter a valid 6-digit authenticator code.", true);
      return;
    }
    button.disabled = true;
    securityMessage("p4-mfa-message", "Verifying before removing the authenticator...");
    try {
      const challenge = await db.auth.mfa.challenge({ factorId });
      if (challenge.error) throw challenge.error;
      const verification = await db.auth.mfa.verify({ factorId, challengeId: challenge.data.id, code: cleanCode });
      if (verification.error) throw verification.error;
      const { error } = await db.auth.mfa.unenroll({ factorId });
      if (error) throw error;
      securityMessage("p4-mfa-message", "Authenticator removed. Two-step verification is off if this was your last authenticator.");
      await loadMfaFactors();
    } catch (error) {
      console.error("MFA removal failed:", error);
      securityMessage("p4-mfa-message", "Could not remove authenticator: " + (error.message || "Check the code and try again."), true);
    } finally {
      button.disabled = false;
    }
  }

  // ---------------- ACCOUNT SECURITY: PASSWORD CHANGE ----------------
  async function changePassword(event) {
    event.preventDefault();
    const currentPassword = $("p4-current-password").value;
    const newPassword = $("p4-new-password").value;
    const confirmPassword = $("p4-confirm-password").value;
    if (!currentPassword) return securityMessage("p4-password-message", "Enter your current password.", true);
    if (newPassword.length < 8) return securityMessage("p4-password-message", "New password must be at least 8 characters.", true);
    if (newPassword !== confirmPassword) return securityMessage("p4-password-message", "New password and confirmation do not match.", true);
    if (newPassword === currentPassword) return securityMessage("p4-password-message", "Choose a password different from your current password.", true);

    const button = $("p4-password-submit");
    button.disabled = true;
    securityMessage("p4-password-message", "Updating your password...");
    try {
      const { error } = await db.auth.updateUser({
        password: newPassword,
        current_password: currentPassword
      });
      if (error) throw error;
      $("p4-password-form").reset();
      securityMessage("p4-password-message", "Password changed successfully. Use the new password next time you sign in.");
    } catch (error) {
      console.error("Password change failed:", error);
      securityMessage("p4-password-message", "Password change failed: " + (error.message || "Check your current password and try again."), true);
    } finally {
      button.disabled = false;
    }
  }

  // ---------------- ACCOUNT SECURITY: SELF-SERVICE DELETION ----------------
  async function deleteMyAccount() {
    const phrase = $("p4-delete-confirm").value.trim();
    if (phrase !== "DELETE MY ACCOUNT") {
      securityMessage("p4-delete-message", 'Type exactly "DELETE MY ACCOUNT" to continue.', true);
      return;
    }
    if (!confirm("Permanently delete your RK BlogSphere account? This action cannot be undone.")) return;

    const button = $("p4-delete-account");
    button.disabled = true;
    securityMessage("p4-delete-message", "Checking your session and deleting your account...");
    try {
      const { data: sessionData, error: sessionError } = await db.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData?.session) throw new Error("Your sign-in session has expired. Sign in again.");
      const { data, error } = await db.functions.invoke("rk-delete-my-account", {
        body: { confirmation: phrase }
      });
      if (error) {
        let detail = error.message || "Account deletion function failed.";
        try {
          const context = error.context;
          if (context && typeof context.json === "function") {
            const body = await context.json();
            if (body?.error) detail = body.error;
          }
        } catch (_) {}
        throw new Error(detail);
      }
      if (!data?.success) throw new Error(data?.error || "The account was not deleted.");
      securityMessage("p4-delete-message", "Your account has been deleted. Returning to the website...");
      try { await db.auth.signOut({ scope: "local" }); } catch (_) {}
      setTimeout(() => location.replace("index.html?account_deleted=1"), 900);
    } catch (error) {
      console.error("Self-service account deletion failed:", error);
      securityMessage("p4-delete-message", "Account was not deleted: " + (error.message || "Unknown error"), true);
      button.disabled = false;
    }
  }

  async function init() {
    try {
      await getUser();

      if (user && db.auth.mfa?.getAuthenticatorAssuranceLevel) {
        const assurance = await db.auth.mfa.getAuthenticatorAssuranceLevel();
        if (!assurance.error && assurance.data?.nextLevel === "aal2" && assurance.data?.currentLevel !== "aal2") {
          try { localStorage.setItem("rkb_auth_return_to", "phase4-account.html"); } catch (_) {}
          location.replace("login.html?mfa=required");
          return;
        }
      }

      if (!user) {
        status.textContent =
          "Please sign in to access your account.";

        const link = document.createElement("a");

        link.href = "index.html";

        link.textContent =
          "Go to RK BlogSphere and sign in.";

        status.appendChild(
          document.createElement("br")
        );

        status.appendChild(link);

        return;
      }

      await loadProfile();

      dashboard.hidden = false;

      status.textContent = "";

      await Promise.all([
        loadBookmarks(),
        loadComments(),
        loadNotifications(),
        loadMfaFactors()
      ]);

    } catch (error) {
      console.error(error);

      status.textContent =
        "Account loading failed: " +
        (error.message || "Unknown error");
    }
  }

  $("p4-profile-form").addEventListener(
    "submit",
    saveProfile
  );
  $("p4-avatar-file")?.addEventListener("change", uploadProfilePhoto);
  $("p4-mfa-enable")?.addEventListener("click", beginMfaEnrollment);
  $("p4-mfa-verify")?.addEventListener("click", verifyMfaEnrollment);
  $("p4-mfa-cancel")?.addEventListener("click", cancelMfaEnrollment);
  $("p4-password-form")?.addEventListener("submit", changePassword);
  $("p4-delete-account")?.addEventListener("click", deleteMyAccount);

  $("p4-refresh-notifications").addEventListener(
    "click",
    loadNotifications
  );

  init();

})();
