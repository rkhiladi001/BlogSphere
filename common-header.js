/* RK BlogSphere - Two independent responsive headers
   Header 1: logo, site name, profile and authentication controls
   Header 2: role-based page navigation
*/
(() => {
  "use strict";

  const ROLE_NAMES = {
    user: "Reader",
    reader: "Reader",
    contributor: "Contributor",
    author: "Author",
    editor: "Editor",
    admin: "Admin",
    super_admin: "Super Admin"
  };

  const NAV_ITEMS = [
    ["Home", "index.html", ["*"]],
    ["Articles", "phase2-articles.html", ["*"]],
    ["Gallery", "gallery.html", ["super_admin"]],
    ["Write Article", "write.html", ["contributor", "author", "editor", "admin", "super_admin"]],
    ["Dashboard", "dashboard.html", ["user", "contributor", "author", "editor", "admin", "super_admin"]],
    ["Article Moderation", "dashboard.html#moderation", ["editor", "admin", "super_admin"]],
    ["Super Admin", "phase5-admin.html", ["super_admin"]],
    ["Analytics", "phase6-analytics.html", ["super_admin"]],
    ["Reader", "phase3-reader.html", ["user", "author", "editor", "admin", "super_admin"]],
    ["My Account", "phase4-account.html", ["user", "author", "editor", "admin", "super_admin"]],
    ["About", "about.html", ["*"]],
    ["Contact", "contact.html", ["*"]],
    ["FAQ", "faq.html", ["*"]]
  ];

  const PAGE_ACCESS = {
    "write.html": ["contributor", "author", "editor", "admin", "super_admin"],
    "dashboard.html": ["user", "contributor", "author", "editor", "admin", "super_admin"],
    "phase2-write.html": ["contributor", "author", "editor", "admin", "super_admin"],
    "phase4-account.html": ["user", "author", "editor", "admin", "super_admin"],
    "my-account.html": ["user", "author", "editor", "admin", "super_admin"],
    "phase5-admin.html": ["super_admin"],
    "phase6-analytics.html": ["super_admin"]
  };

  const DEFAULT_LOGO = "rk-blogsphere-header-logo.png";
  let supabaseClient = null;

  const currentPage = () => location.pathname.split("/").pop() || "index.html";
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

  function getClient() {
    try {
      if (typeof window.getRKSupabaseClient === "function") {
        supabaseClient = window.getRKSupabaseClient();
        return supabaseClient;
      }
      const cfg = window.BLOGSPHERE_CONFIG || {};
      if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return null;
      window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
      supabaseClient = window.RK_SUPABASE_CLIENT;
      return supabaseClient;
    } catch (error) {
      console.warn("RK BlogSphere shared Supabase client:", error);
      return null;
    }
  }

  function normalizeRole(role) {
    if (role === "reader") return "user";
    return Object.prototype.hasOwnProperty.call(ROLE_NAMES, role) ? role : "user";
  }

  async function getAuthContext() {
    const db = getClient();
    if (!db) return { role: "guest", session: null, profile: null };

    const { data, error } = await db.auth.getSession();
    if (error || !data?.session?.user) return { role: "guest", session: null, profile: null };

    const session = data.session;
    let profile = null;
    try {
      const result = await db
        .from("profiles")
        .select("role,full_name,username,avatar_url")
        .eq("id", session.user.id)
        .maybeSingle();
      if (!result.error) profile = result.data || null;
    } catch (error) {
      console.warn("RK BlogSphere profile lookup:", error);
    }

    return {
      role: normalizeRole(profile?.role),
      session,
      profile
    };
  }

  function createHeader() {
    let mount = document.getElementById("siteHeader");
    if (mount) mount.remove();

    mount = document.createElement("div");
    mount.id = "siteHeader";
    mount.className = "rk-site-header";
    mount.innerHTML = `
      <header class="rk-top-header" aria-label="Website brand and account controls">
        <div class="rk-top-inner">
          <a class="rk-brand" href="index.html" aria-label="RK BlogSphere home">
            <img id="rkHeaderLogo" class="rk-header-logo-img" src="${DEFAULT_LOGO}" alt="RK BlogSphere logo">
            <span class="rk-brand-copy">
              <strong class="rk-brand-name">RK BlogSphere</strong>
              <span class="rk-brand-tagline">Read <i>•</i> Learn <i>•</i> Grow</span>
            </span>
          </a>
          <div class="rk-account-tools">
            <div class="rk-notification-wrap">
              <button id="rkNotificationToggle" class="rk-notification-toggle" type="button" aria-label="Website notifications" aria-expanded="false" aria-controls="rkNotificationPanel">
                <span aria-hidden="true">🔔</span><span id="rkNotificationCount" class="rk-notification-count" hidden>0</span>
              </button>
              <section id="rkNotificationPanel" class="rk-notification-panel" hidden aria-label="Website updates">
                <h3>Website Updates</h3><div id="rkNotificationItems"><p>No new updates.</p></div>
              </section>
            </div>
            <div id="authArea" class="rk-auth-area" aria-label="Account controls">
              <button class="rk-auth-btn rk-combined-auth-btn" type="button" data-action="login">Sign In / Sign Up</button>
            </div>
          </div>
        </div>
      </header>

      <header class="rk-nav-header" aria-label="Main website navigation">
        <div class="rk-nav-inner">
          <button class="rk-menu-toggle" id="rkMenuToggle" type="button" aria-expanded="false" aria-controls="rkNavigation" aria-label="Open page navigation">☰ <span>Menu</span></button>
          <nav id="rkNavigation" class="rk-navigation" aria-label="Page links"></nav>
        </div>
      </header>
      <div id="rkRunningMessage" class="rk-running-message" hidden aria-label="Website announcement"></div>
    `;
    document.body.prepend(mount);
    return mount;
  }

  function renderNavigation(role) {
    const nav = document.getElementById("rkNavigation");
    if (!nav) return;

    nav.innerHTML = NAV_ITEMS
      .filter(item => item[2].includes("*") || item[2].includes(role))
      .map(item => {
        const isActive = currentPage() === item[1].split("#")[0];
        return `<a class="rk-nav-link${isActive ? " is-active" : ""}" href="${item[1]}">${escapeHTML(item[0])}</a>`;
      })
      .join("");
  }

  function renderAuth(context) {
    const area = document.getElementById("authArea");
    if (!area) return;

    if (!context.session?.user) {
      area.innerHTML = `
        <button class="rk-auth-btn rk-combined-auth-btn" type="button" data-action="login">Sign In / Sign Up</button>
      `;
      return;
    }

    const profile = context.profile || {};
    const fullName = profile.full_name || profile.username || context.session.user.email || "My Account";
    const avatar = profile.avatar_url || "";

    area.innerHTML = `
      <span class="rk-signed-in-label">${escapeHTML(ROLE_NAMES[context.role] || "Member")}</span>
      <a class="rk-profile-btn" href="phase4-account.html" aria-label="Open my profile">
        ${avatar
          ? `<img src="${escapeHTML(avatar)}" alt="Profile photo" class="rk-profile-avatar">`
          : `<span class="rk-profile-avatar rk-avatar-fallback" aria-hidden="true">${escapeHTML(fullName.trim().charAt(0).toUpperCase() || "U")}</span>`}
        <span>Profile</span>
      </a>
      <span class="rk-account-name">${escapeHTML(fullName)}</span>
      <button class="rk-auth-btn rk-logout-btn" type="button" data-action="logout">Log Out</button>
    `;
  }

  function setupMenu() {
    const toggle = document.getElementById("rkMenuToggle");
    const nav = document.getElementById("rkNavigation");
    if (!toggle || !nav) return;

    toggle.addEventListener("click", () => {
      const opened = nav.classList.toggle("rk-nav-open");
      toggle.setAttribute("aria-expanded", String(opened));
      toggle.setAttribute("aria-label", opened ? "Close page navigation" : "Open page navigation");
    });
  }

  function setupAuthActions() {
    document.addEventListener("click", async event => {
      const target = event.target instanceof Element
        ? event.target.closest("#siteHeader [data-action]")
        : null;
      if (!target) return;

      const action = target.dataset.action;
      const app = window.BLOGSPHERE || null;

      // Handle the shared header action here first. This does not depend on
      // app.js having installed its document-level delegated click handler.
      if (action === "login" || action === "signup") {
        event.preventDefault();
        event.stopImmediatePropagation();
        const open = action === "signup" ? app?.openSignup : app?.openLogin;
        if (typeof open === "function") {
          try {
            open();
          } catch (error) {
            console.error("RK BlogSphere auth dialog could not open:", error);
            alert("Sign in window could not open. Please refresh the page and try again.");
          }
        } else {
          location.href = `index.html?auth=${action}`;
        }
        return;
      }

      if (action === "profile") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (typeof app?.openProfile === "function") app.openProfile();
        else location.href = "phase4-account.html";
        return;
      }

      if (action === "logout") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (typeof app?.logout === "function") {
          try { await app.logout(); }
          catch (error) { alert("Logout failed: " + (error?.message || error)); }
          return;
        }
        const db = getClient();
        if (!db) {
          location.href = "index.html";
          return;
        }
        const { error } = await db.auth.signOut();
        if (error) {
          alert("Logout failed: " + error.message);
          return;
        }
        location.href = "index.html";
      }
    });
  }

  function settingValue(value) {
    return value == null ? "" : (typeof value === "string" ? value : String(value));
  }

  function renderPublicLinks(raw) {
    const old = document.getElementById("rkPublicLinks");
    if (old) old.remove();

    let links = raw;
    if (typeof links === "string") {
      try { links = JSON.parse(links || "[]"); } catch { links = []; }
    }
    if (!Array.isArray(links) || !links.length) return;

    const section = document.createElement("section");
    section.id = "rkPublicLinks";
    section.className = "rk-public-links";
    const heading = document.createElement("h3");
    heading.textContent = "Useful Website Links";
    section.appendChild(heading);

    links.forEach(item => {
      if (!item?.title || !item?.url || !/^https?:\/\//i.test(item.url)) return;
      const link = document.createElement("a");
      link.textContent = item.title;
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      section.appendChild(link);
    });

    if (section.querySelector("a")) {
      const footer = document.querySelector("footer");
      if (footer) footer.appendChild(section);
      else document.body.appendChild(section);
    }
  }

  function readJSONSetting(value, fallback) {
    if (value == null) return fallback;
    if (typeof value === "object") return value;
    try { return JSON.parse(value); } catch { return fallback; }
  }

  function renderWebsiteUpdates(rawUpdates) {
    const panel = document.getElementById("rkNotificationItems");
    const count = document.getElementById("rkNotificationCount");
    if (!panel || !count) return;
    const updates = readJSONSetting(rawUpdates, []);
    const safeUpdates = Array.isArray(updates) ? updates.filter(item => item && (item.title || item.message)) : [];
    count.textContent = String(safeUpdates.length);
    count.hidden = safeUpdates.length === 0;
    panel.innerHTML = safeUpdates.length ? safeUpdates.slice(0, 12).map(item => `
      <article class="rk-notification-item"><strong>${escapeHTML(item.title || "Website update")}</strong><p>${escapeHTML(item.message || item.body || "")}</p><small>${escapeHTML(item.created_at ? new Date(item.created_at).toLocaleDateString() : "RK BlogSphere")}</small></article>
    `).join("") : '<p class="rk-notification-empty">No website updates right now.</p>';
  }

  function renderRunningMessage(rawMessage) {
    const ticker = document.getElementById("rkRunningMessage");
    if (!ticker) return;
    const message = settingValue(rawMessage).trim();
    if (!message) { ticker.hidden = true; ticker.innerHTML = ""; return; }
    ticker.hidden = false;
    const safe = escapeHTML(message);
    ticker.innerHTML = `<div class="rk-ticker-track"><span>${safe}</span><span aria-hidden="true">${safe}</span></div>`;
  }

  function renderPopupAd(rawAd) {
    const ad = readJSONSetting(rawAd, {});
    const existing = document.getElementById("rkPopupAdOverlay");
    if (!ad || ad.enabled !== true || !String(ad.title || ad.message || "").trim()) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;
    if (["phase5-admin.html", "auth.html"].includes(currentPage())) return;
    const hours = Math.max(1, Math.min(168, Number(ad.frequency_hours) || 24));
    let last = 0;
    try { last = Number(localStorage.getItem("rkb_popup_ad_last") || 0); } catch (_) {}
    if (Date.now() - last < hours * 3600000) return;

    const overlay = document.createElement("div");
    overlay.id = "rkPopupAdOverlay";
    overlay.className = "rk-popup-ad-overlay";
    const buttonURL = String(ad.button_url || "").trim();
    const validURL = /^https?:\/\//i.test(buttonURL);
    overlay.innerHTML = `
      <section class="rk-popup-ad" role="dialog" aria-modal="true" aria-labelledby="rkPopupAdTitle">
        <button type="button" class="rk-popup-ad-close" aria-label="Close popup">×</button>
        <span class="rk-popup-ad-eyebrow">RK BLOGSPHERE UPDATE</span>
        <h2 id="rkPopupAdTitle">${escapeHTML(ad.title || "Announcement")}</h2>
        <p>${escapeHTML(ad.message || "")}</p>
        <div class="rk-popup-ad-actions">${validURL ? `<a href="${escapeHTML(buttonURL)}" target="_blank" rel="noopener noreferrer">${escapeHTML(ad.button_text || "Learn more")}</a>` : ""}<button type="button" class="rk-popup-ad-dismiss">Close</button></div>
      </section>`;
    document.body.appendChild(overlay);
    const close = () => {
      try { localStorage.setItem("rkb_popup_ad_last", String(Date.now())); } catch (_) {}
      overlay.remove();
    };
    overlay.querySelector(".rk-popup-ad-close")?.addEventListener("click", close);
    overlay.querySelector(".rk-popup-ad-dismiss")?.addEventListener("click", close);
    overlay.querySelector(".rk-popup-ad-actions a")?.addEventListener("click", () => {
      try { localStorage.setItem("rkb_popup_ad_last", String(Date.now())); } catch (_) {}
    });
    overlay.addEventListener("click", event => { if (event.target === overlay) close(); });
  }

  function setupNotificationControls() {
    const toggle = document.getElementById("rkNotificationToggle");
    const panel = document.getElementById("rkNotificationPanel");
    if (!toggle || !panel || toggle.dataset.bound === "1") return;
    toggle.dataset.bound = "1";
    toggle.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
      toggle.setAttribute("aria-expanded", String(!panel.hidden));
    });
    document.addEventListener("click", event => {
      if (!event.target.closest(".rk-notification-wrap")) {
        panel.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  async function applySiteSettings() {
    const db = getClient();
    if (!db) return;

    try {
      const { data, error } = await db.from("site_settings").select("key,value");
      if (error) throw error;

      const settings = {};
      (data || []).forEach(row => { settings[row.key] = row.value; });

      renderWebsiteUpdates(settings.site_updates);
      renderRunningMessage(settings.running_message);
      renderPopupAd(settings.popup_ad);

      const logo = document.getElementById("rkHeaderLogo");
      const brandName = document.querySelector(".rk-brand-name");
      if (brandName && settingValue(settings.site_name).trim()) {
        brandName.textContent = settingValue(settings.site_name).trim();
      }
      const logoURL = settingValue(settings.site_logo_url).trim() || DEFAULT_LOGO;
      if (logo) {
        logo.src = logoURL;
        logo.onerror = () => {
          if (logo.src.endsWith(DEFAULT_LOGO)) return;
          logo.src = DEFAULT_LOGO;
        };
      }

      const themeMap = {
        classic: ["#f7f8fc", "#1d4ed8", "#ffffff", "#172033"],
        dark: ["#101827", "#60a5fa", "#1f2937", "#f3f4f6"],
        ocean: ["#eaf7fb", "#087e8b", "#ffffff", "#15354a"],
        forest: ["#eef6ef", "#26734d", "#ffffff", "#183328"],
        sunset: ["#fff4ed", "#e45b35", "#ffffff", "#42251f"],
        royal: ["#f3efff", "#6842c2", "#ffffff", "#2b2145"],
        rose: ["#fff1f5", "#c83e75", "#ffffff", "#4a2436"],
        minimal: ["#f5f5f5", "#444444", "#ffffff", "#222222"],
        gold: ["#fbf7eb", "#987313", "#ffffff", "#3b321d"],
        neon: ["#11121c", "#a855f7", "#222337", "#f8fafc"]
      };

      const theme = themeMap[settingValue(settings.ui_theme)];
      if (theme) {
        document.documentElement.dataset.rkTheme = settingValue(settings.ui_theme);
        document.documentElement.style.setProperty("--rk-custom-background_color", theme[0]);
        document.documentElement.style.setProperty("--rk-custom-primary_color", theme[1]);
        document.documentElement.style.setProperty("--rk-custom-text_color", theme[3]);
        document.body.style.backgroundColor = theme[0];
        document.body.style.color = theme[3];
      }

      ["header_color", "footer_color", "text_color", "background_color", "primary_color"].forEach(key => {
        const value = settingValue(settings[key]).trim();
        if (value) document.documentElement.style.setProperty(`--rk-custom-${key}`, value);
      });

      const topHeader = document.querySelector(".rk-top-header");
      const navHeader = document.querySelector(".rk-nav-header");
      const headerColor = settingValue(settings.header_color).trim();
      const primaryColor = settingValue(settings.primary_color).trim();
      if (topHeader && headerColor) topHeader.style.background = headerColor;
      if (navHeader && primaryColor) navHeader.style.background = primaryColor;

      document.querySelectorAll("footer").forEach(footer => {
        const footerColor = settingValue(settings.footer_color).trim();
        const textColor = settingValue(settings.text_color).trim();
        if (footerColor) footer.style.backgroundColor = footerColor;
        if (textColor) footer.style.color = textColor;
      });

      const backgroundColor = settingValue(settings.background_color).trim();
      const textColor = settingValue(settings.text_color).trim();
      if (backgroundColor) document.body.style.backgroundColor = backgroundColor;
      if (textColor) document.body.style.color = textColor;

      renderPublicLinks(settings.public_links || []);
    } catch (error) {
      console.warn("RK BlogSphere site settings could not be loaded:", error);
    }
  }

  async function initializeHeader() {
    const mount = createHeader();
    setupMenu();
    setupAuthActions();
    setupNotificationControls();

    let context = { role: "guest", session: null, profile: null };
    try {
      context = await getAuthContext();
    } catch (error) {
      console.warn("RK BlogSphere header account lookup:", error);
    }

    renderNavigation(context.role);
    renderAuth(context);
    await applySiteSettings();

    const allowedRoles = PAGE_ACCESS[currentPage()];
    if (allowedRoles && !allowedRoles.includes(context.role)) {
      location.replace("index.html");
      return;
    }

    window.RK_HEADER = {
      role: context.role,
      refresh: async () => {
        const next = await getAuthContext();
        renderNavigation(next.role);
        renderAuth(next);
        await applySiteSettings();
        return next.role;
      }
    };

    return mount;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeHeader);
  } else {
    initializeHeader();
  }
})();
