/* RK BlogSphere Phase 4
   Reader Account Dashboard
*/

(() => {
  "use strict";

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

  const db = window.supabase.createClient(
    cfg.SUPABASE_URL,
    cfg.SUPABASE_ANON_KEY
  );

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
    const result = await db.auth.getUser();

    user = result.data?.user || null;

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

    profile._mobileKey = mobileKey;
    profile._avatarKey = avatarKey;
  }

  async function uploadProfilePhoto(){
    const file=$("p4-avatar-file")?.files?.[0];if(!file)return;const msg=$("p4-profile-message");if(file.size>3*1024*1024){msg.textContent="Photo must be 3 MB or smaller.";return;}try{msg.textContent="Uploading photo...";const ext=(file.name.split(".").pop()||"jpg").replace(/[^a-z0-9]/gi,"");const path=`${user.id}/${Date.now()}.${ext}`;const upload=await db.storage.from("profile-photos").upload(path,file,{upsert:true,contentType:file.type});if(upload.error)throw upload.error;const url=db.storage.from("profile-photos").getPublicUrl(path).data.publicUrl;$ ("p4-avatar").value=url;displayAvatar(url);msg.textContent="Photo uploaded. Click Save Profile to save changes.";}catch(e){msg.textContent="Upload failed: "+e.message+" (Storage bucket/policies check karein)";}}

  async function saveProfile(event) {
    event.preventDefault();

    const message = $("p4-profile-message");

    message.textContent = "Saving profile...";

    const username =
      $("p4-username").value.trim();

    const bio =
      $("p4-bio").value.trim();

    const mobile =
      $("p4-mobile").value.trim();

    const avatar =
      $("p4-avatar").value.trim();

    if (username.length > 50) {
      message.textContent =
        "Username must be 50 characters or less.";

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
  }

  async function changePassword(event) {
    event.preventDefault();

    const message = $("p4-password-message");
    const button = $("p4-change-password-button");
    const currentPassword = $("p4-current-password").value;
    const newPassword = $("p4-new-password").value;
    const confirmPassword = $("p4-confirm-password").value;

    message.textContent = "";
    message.className = "p4-password-message";

    if (!user?.email) {
      message.textContent = "Your account email could not be verified. Please sign in again.";
      message.classList.add("is-error");
      return;
    }
    if (newPassword.length < 6) {
      message.textContent = "New password must contain at least 6 characters.";
      message.classList.add("is-error");
      $("p4-new-password").focus();
      return;
    }
    if (newPassword !== confirmPassword) {
      message.textContent = "New password and confirmation do not match.";
      message.classList.add("is-error");
      $("p4-confirm-password").focus();
      return;
    }
    if (newPassword === currentPassword) {
      message.textContent = "Your new password must be different from the current password.";
      message.classList.add("is-error");
      return;
    }

    button.disabled = true;
    button.textContent = "Verifying...";
    message.textContent = "Checking your current password...";

    try {
      // Re-authenticate with the current account credentials before changing the password.
      const verification = await db.auth.signInWithPassword({
        email: user.email,
        password: currentPassword
      });
      if (verification.error) {
        throw new Error("Current password is incorrect. Please try again or use Forgot Password.");
      }

      button.textContent = "Updating...";
      const update = await db.auth.updateUser({ password: newPassword });
      if (update.error) throw update.error;

      user = update.data?.user || verification.data?.user || user;
      $("p4-password-form").reset();
      message.textContent = "Password changed successfully.";
      message.classList.add("is-success");
    } catch (error) {
      console.error("RK BlogSphere password update:", error);
      message.textContent = error?.message || "Password could not be changed. Please try again.";
      message.classList.add("is-error");
    } finally {
      button.disabled = false;
      button.textContent = "Update Password";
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

  async function init() {
    try {
      await getUser();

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
        loadNotifications()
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

  $("p4-password-form")?.addEventListener("submit", changePassword);
  $("p4-avatar-file")?.addEventListener("change", uploadProfilePhoto);

  $("p4-refresh-notifications").addEventListener(
    "click",
    loadNotifications
  );

  init();

})();
