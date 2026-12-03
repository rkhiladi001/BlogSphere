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

  // ---------- Automatic member ID card ----------
  const memberCardBrand = {
    name: "RK BlogSphere",
    logo: ""
  };

  function settingText(value) {
    if (value == null) return "";
    if (typeof value === "string") return value;
    if (typeof value === "number" || typeof value === "boolean") return String(value);
    if (typeof value === "object") {
      return String(value.value || value.url || value.text || "");
    }
    return "";
  }

  async function loadMemberCardBrand() {
    try {
      const result = await db
        .from("site_settings")
        .select("key,value")
        .in("key", ["site_name", "site_logo_url"]);

      if (result.error) throw result.error;
      (result.data || []).forEach(row => {
        if (row.key === "site_name") {
          memberCardBrand.name = settingText(row.value).trim() || "RK BlogSphere";
        }
        if (row.key === "site_logo_url") {
          memberCardBrand.logo = settingText(row.value).trim();
        }
      });
    } catch (error) {
      // Keep the official site fallback brand if public settings are unavailable.
      console.warn("ID card could not load website branding:", error);
    }
  }

  function loadCardImage(url) {
    return new Promise(resolve => {
      if (!validImageUrl(url)) return resolve(null);
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = url;
    });
  }

  function roundedRect(ctx, x, y, width, height, radius, fillStyle) {
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, width, height, radius);
    } else {
      const r = Math.min(radius, width / 2, height / 2);
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + width, y, x + width, y + height, r);
      ctx.arcTo(x + width, y + height, x, y + height, r);
      ctx.arcTo(x, y + height, x, y, r);
      ctx.arcTo(x, y, x + width, y, r);
      ctx.closePath();
    }
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
  }

  function fitCanvasText(ctx, text, x, y, maxWidth, fontSize, weight = 700, color = "#fff") {
    let size = fontSize;
    const value = String(text || "");
    do {
      ctx.font = `${weight} ${size}px Arial, sans-serif`;
      if (ctx.measureText(value).width <= maxWidth || size <= 18) break;
      size -= 2;
    } while (size > 16);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  function memberIdValue() {
    const compact = String(user?.id || "").replace(/-/g, "").toUpperCase();
    return `RKB-${compact.slice(0, 10) || "MEMBER"}`;
  }

  async function renderMemberCard() {
    const canvas = $("p4-idcard-canvas");
    const statusNode = $("p4-idcard-status");
    if (!canvas || !user || !profile) return;

    if (statusNode) statusNode.textContent = "Preparing your member card…";

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      if (statusNode) statusNode.textContent = "Your browser could not create the ID card preview.";
      return;
    }

    const width = 1200;
    const height = 720;
    canvas.width = width;
    canvas.height = height;

    const avatarUrl = profile._avatarKey ? profile[profile._avatarKey] : "";
    const [logoImage, avatarImage] = await Promise.all([
      loadCardImage(memberCardBrand.logo),
      loadCardImage(avatarUrl)
    ]);

    // Colourful premium card background.
    const background = ctx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, "#191044");
    background.addColorStop(0.48, "#5126a5");
    background.addColorStop(1, "#d6428c");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    // Soft decorative shapes.
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(1090, 100, 185, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(1010, 700, 250, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;

    roundedRect(ctx, 22, 22, width - 44, height - 44, 34, "rgba(10, 8, 35, .24)");
    ctx.strokeStyle = "rgba(255,255,255,.34)";
    ctx.lineWidth = 2;
    roundedRect(ctx, 22, 22, width - 44, height - 44, 34);
    ctx.stroke();

    // Brand area.
    ctx.save();
    ctx.beginPath(); ctx.arc(112, 116, 60, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = "#fff"; ctx.fill();
    if (logoImage) {
      const box = 92;
      const scale = Math.min(box / logoImage.width, box / logoImage.height);
      const w = logoImage.width * scale;
      const h = logoImage.height * scale;
      ctx.drawImage(logoImage, 112 - w / 2, 116 - h / 2, w, h);
    } else {
      ctx.fillStyle = "#5931a8";
      ctx.font = "900 34px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("RK", 112, 127);
      ctx.textAlign = "left";
    }
    ctx.restore();

    fitCanvasText(ctx, memberCardBrand.name, 194, 105, 650, 42, 800);
    ctx.font = "600 19px Arial, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,.78)";
    ctx.fillText("OFFICIAL COMMUNITY MEMBER", 196, 139);

    roundedRect(ctx, 880, 70, 245, 58, 28, "rgba(255,255,255,.18)");
    ctx.font = "800 20px Arial, sans-serif";
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText("MEMBER ID CARD", 1002, 107);
    ctx.textAlign = "left";

    // Avatar circle with fallback initials.
    ctx.save();
    ctx.beginPath(); ctx.arc(205, 390, 116, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.88)"; ctx.lineWidth = 8; ctx.stroke();
    ctx.beginPath(); ctx.arc(205, 390, 104, 0, Math.PI * 2); ctx.clip();
    if (avatarImage) {
      const scale = Math.max(208 / avatarImage.width, 208 / avatarImage.height);
      const w = avatarImage.width * scale;
      const h = avatarImage.height * scale;
      ctx.drawImage(avatarImage, 205 - w / 2, 390 - h / 2, w, h);
    } else {
      ctx.fillStyle = "rgba(255,255,255,.22)";
      ctx.fillRect(101, 286, 208, 208);
      const initials = String(profile.full_name || profile.username || user.email || "RK")
        .split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "RK";
      ctx.fillStyle = "#fff";
      ctx.font = "900 76px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(initials, 205, 417);
      ctx.textAlign = "left";
    }
    ctx.restore();

    const fullName = String(profile.full_name || user.user_metadata?.full_name || profile.username || user.email?.split("@")[0] || "BlogSphere Member");
    const username = String(profile.username || "member");
    const role = String(profile.role || "reader").replace(/[_-]/g, " ").toUpperCase();
    const memberSince = profile.created_at ? new Date(profile.created_at).toLocaleDateString(undefined, { year: "numeric", month: "short" }) : "Member";

    fitCanvasText(ctx, fullName, 370, 300, 650, 58, 900);
    ctx.font = "600 26px Arial, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,.83)";
    ctx.fillText(`@${username}`, 374, 348);

    roundedRect(ctx, 370, 385, 255, 54, 25, "rgba(255,255,255,.18)");
    ctx.font = "800 21px Arial, sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText(role, 395, 419);

    ctx.font = "700 18px Arial, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,.72)";
    ctx.fillText("MEMBER SINCE", 374, 495);
    ctx.font = "700 30px Arial, sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText(memberSince, 374, 535);

    // Member number plate.
    roundedRect(ctx, 770, 470, 340, 108, 20, "rgba(15, 10, 42, .32)");
    ctx.font = "700 17px Arial, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,.72)";
    ctx.fillText("MEMBER NUMBER", 800, 507);
    ctx.font = "900 28px Arial, sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText(memberIdValue(), 800, 548);

    ctx.strokeStyle = "rgba(255,255,255,.3)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(70, 620); ctx.lineTo(1130, 620); ctx.stroke();
    ctx.font = "600 18px Arial, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,.82)";
    ctx.fillText("READ  •  WRITE  •  SHARE  •  GROW", 75, 662);
    ctx.textAlign = "right";
    ctx.fillText(location.host || "rkblogsphere.netlify.app", 1125, 662);
    ctx.textAlign = "left";

    if (statusNode) statusNode.textContent = "Your ID card is ready.";
  }

  function memberCardFileName(extension) {
    return `RK-BlogSphere-ID-${memberIdValue()}.${extension}`;
  }

  function memberCardBlob(type = "image/jpeg", quality = 0.94) {
    const canvas = $("p4-idcard-canvas");
    return new Promise((resolve, reject) => {
      if (!canvas) return reject(new Error("ID card preview is not ready."));
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not create the ID card file.")), type, quality);
    });
  }

  async function downloadMemberCardJpeg() {
    try {
      const blob = await memberCardBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = memberCardFileName("jpg");
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      if ($("p4-idcard-status")) $("p4-idcard-status").textContent = "JPEG ID card downloaded.";
    } catch (error) {
      if ($("p4-idcard-status")) $("p4-idcard-status").textContent = error.message;
    }
  }

  function createMemberCardPdfBlob() {
    const canvas = $("p4-idcard-canvas");
    const jsPDF = window.jspdf?.jsPDF;
    if (!jsPDF) throw new Error("PDF library is unavailable. Use your browser's Print > Save as PDF option.");
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 297, 210, undefined, "FAST");
    return pdf.output("blob");
  }

  async function downloadMemberCardPdf() {
    try {
      const blob = createMemberCardPdfBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = memberCardFileName("pdf");
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      if ($("p4-idcard-status")) $("p4-idcard-status").textContent = "PDF ID card downloaded.";
    } catch (error) {
      console.error("ID card PDF export failed:", error);
      if ($("p4-idcard-status")) $("p4-idcard-status").textContent = error.message || "PDF export failed.";
      if (!window.jspdf?.jsPDF) {
        document.body.classList.add("p4-print-idcard");
        window.print();
        setTimeout(() => document.body.classList.remove("p4-print-idcard"), 1000);
      }
    }
  }

  async function shareMemberCard(format = "jpeg") {
    try {
      let blob;
      let type;
      let extension;
      if (format === "pdf") {
        blob = createMemberCardPdfBlob();
        type = "application/pdf";
        extension = "pdf";
      } else {
        blob = await memberCardBlob();
        type = "image/jpeg";
        extension = "jpg";
      }

      const file = new File([blob], memberCardFileName(extension), { type });
      const shareData = {
        title: `${memberCardBrand.name} Member ID`,
        text: `My ${memberCardBrand.name} member ID card.`,
        files: [file]
      };
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share(shareData);
        if ($("p4-idcard-status")) $("p4-idcard-status").textContent = `ID card ${extension.toUpperCase()} shared.`;
      } else if (navigator.share) {
        await navigator.share({ title: shareData.title, text: `${shareData.text} ${location.origin}` });
        if ($("p4-idcard-status")) $("p4-idcard-status").textContent = "Website link shared. This browser cannot attach ID card files.";
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = memberCardFileName(extension);
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        if ($("p4-idcard-status")) $("p4-idcard-status").textContent = `File sharing is not supported here. ${extension.toUpperCase()} downloaded instead.`;
      }
    } catch (error) {
      if (error?.name === "AbortError") return;
      console.error("ID card share failed:", error);
      if ($("p4-idcard-status")) $("p4-idcard-status").textContent = error.message || "Sharing is not available in this browser.";
    }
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
    await loadProfile();
    await renderMemberCard();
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
      await loadMemberCardBrand();

      dashboard.hidden = false;
      await renderMemberCard();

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
  $("p4-idcard-jpeg")?.addEventListener("click", downloadMemberCardJpeg);
  $("p4-idcard-pdf")?.addEventListener("click", downloadMemberCardPdf);
  $("p4-idcard-share-jpeg")?.addEventListener("click", () => shareMemberCard("jpeg"));
  $("p4-idcard-share-pdf")?.addEventListener("click", () => shareMemberCard("pdf"));

  $("p4-refresh-notifications").addEventListener(
    "click",
    loadNotifications
  );

  init();

})();
