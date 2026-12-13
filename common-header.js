/* RK BlogSphere - Shared website header with compact utility bar
   Utility bar: notifications, English/Hindi language, display mode, logout
   Main header: brand and profile/sign-in; QR card is launched only beside page share controls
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
    ["Write Article", "write.html", ["contributor", "author", "editor", "admin", "super_admin"]],
    // Every authenticated role has a dashboard. The dashboard renders a role-specific
    // workspace; writing, moderation and administration tools remain separately gated.
    ["Dashboard", "dashboard.html", ["user", "contributor", "author", "editor", "admin", "super_admin"]],
    ["Article Moderation", "moderation.html", ["editor", "admin", "super_admin"]],
    ["Super Admin", "phase5-admin.html", ["super_admin"]],
    ["Analytics", "phase6-analytics.html", ["super_admin"]],
    ["Reader", "phase3-reader.html", ["user", "contributor", "author", "editor", "admin", "super_admin"]],
    ["My Account", "phase4-account.html", ["user", "contributor", "author", "editor", "admin", "super_admin"]],
    ["About", "about.html", ["*"]],
    ["Contact", "contact.html", ["*"]],
    ["FAQ", "faq.html", ["*"]]
  ];

  const PAGE_ACCESS = {
    "write.html": ["contributor", "author", "editor", "admin", "super_admin"],
    // Dashboard performs its own persisted-session bootstrap in app.js.
    // Do not redirect it from this early header probe: Supabase may still be
    // restoring the saved session when the shared header first initializes.
    "phase2-write.html": ["contributor", "author", "editor", "admin", "super_admin"],
    "phase4-account.html": ["user", "contributor", "author", "editor", "admin", "super_admin"],
    "my-account.html": ["user", "contributor", "author", "editor", "admin", "super_admin"],
    "moderation.html": ["editor", "admin", "super_admin"],
    "phase5-admin.html": ["super_admin"],
    "phase5-users.html": ["super_admin"],
    "phase6-analytics.html": ["super_admin"],
    "gallery.html": ["super_admin"]
  };

  const DEFAULT_LOGO = "rk-blogsphere-header-logo.png";
  const DEFAULT_FOOTER_LOGO = "rk-blogspheere-logo.png";
  const MODE_STORAGE_KEY = "rkb_ui_mode";

  let activeHeaderContext = { role: "guest", session: null, profile: null };
  let currentSiteName = "RK BlogSphere";
  let publicRegistrationEnabled = false;
  let headerNotificationRows = [];
  let headerNotificationChannel = null;

  // Footer intentionally contains no internal page-navigation buttons.
  // Admin-configured external links may still appear in the separate useful-links area.
  let supabaseClient = null;

  const currentPage = () => location.pathname.split("/").pop() || "index.html";
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

  const DEFAULT_RUNNING_MESSAGES = [
    { text: "Welcome to RK BlogSphere — Read • Learn • Grow" },
    { text: "Explore the latest articles, learning resources and community updates" },
    { text: "Sign in to save articles, join discussions and manage your account" }
  ];

  function normalizeRunningMessages(raw) {
    let rows = raw;
    if (typeof rows === "string") {
      try { rows = JSON.parse(rows || "[]"); } catch { rows = []; }
    }
    if (!Array.isArray(rows)) return [];
    return rows
      .filter(item => item && typeof item.text === "string" && item.text.trim())
      .slice(0, 30)
      .map(item => {
        let url = "";
        const candidate = String(item.url || "").trim();
        if (candidate) {
          try {
            const parsed = new URL(candidate, location.href);
            if (["http:", "https:"].includes(parsed.protocol)) url = parsed.href;
          } catch (_) {}
        }
        return { text: item.text.trim().slice(0, 160), url };
      });
  }

  function renderRunningMessages(raw) {
    const host = document.getElementById("rkRunningMessageBar");
    const track = document.getElementById("rkRunningMessageTrack");
    if (!host || !track) return;

    const messages = normalizeRunningMessages(raw);
    const rows = messages.length ? messages : DEFAULT_RUNNING_MESSAGES;
    track.replaceChildren();

    const createGroup = (duplicate = false) => {
      const group = document.createElement("div");
      group.className = "rk-running-message-group";
      if (duplicate) group.setAttribute("aria-hidden", "true");

      rows.forEach((item, index) => {
        const content = item.url
          ? document.createElement("a")
          : document.createElement("span");
        content.className = "rk-running-message-item";
        content.textContent = item.text;
        if (item.url) {
          content.href = item.url;
          content.rel = "noopener noreferrer";
          if (new URL(item.url).origin !== location.origin) content.target = "_blank";
        }
        if (duplicate && content.tagName === "A") content.tabIndex = -1;
        group.appendChild(content);

        const separator = document.createElement("span");
        separator.className = "rk-running-message-separator";
        separator.setAttribute("aria-hidden", "true");
        separator.textContent = "✦";
        group.appendChild(separator);
      });
      return group;
    };

    track.append(createGroup(false), createGroup(true));
    const textLength = rows.reduce((total, item) => total + item.text.length, 0);
    const duration = Math.max(24, Math.min(70, 20 + textLength * 0.12));
    track.style.setProperty("--rk-running-message-duration", `${duration}s`);
    host.hidden = false;
  }

  function getInitialDisplayMode() {
    try {
      const saved = localStorage.getItem(MODE_STORAGE_KEY);
      if (saved === "light" || saved === "dark") return saved;
    } catch (_) {}
    return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light";
  }

  function applyDisplayMode(mode, persist = false) {
    const nextMode = mode === "dark" ? "dark" : "light";
    document.documentElement.dataset.rkMode = nextMode;
    document.documentElement.style.colorScheme = nextMode;

    const button = document.getElementById("rkModeToggle");
    if (button) {
      const isDark = nextMode === "dark";
      button.innerHTML = `<span class="rk-tool-icon" aria-hidden="true">${isDark ? "☀" : "☾"}</span><span class="rk-tool-label">${isDark ? "Light" : "Dark"}</span>`;
      button.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
      button.setAttribute("aria-pressed", String(isDark));
      button.title = isDark ? "Switch to light mode" : "Switch to dark mode";
    }

    if (persist) {
      try { localStorage.setItem(MODE_STORAGE_KEY, nextMode); } catch (_) {}
    }
  }

  function getClient() {
    const cfg = window.BLOGSPHERE_CONFIG || {};
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return null;
    if (!supabaseClient) {
      supabaseClient = typeof window.getRKSupabaseClient === "function"
        ? window.getRKSupabaseClient()
        : (window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY));
    }
    return supabaseClient;
  }

  function normalizeRole(role) {
    const normalized = String(role || "reader").trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (["superadmin", "super_administrator"].includes(normalized)) return "super_admin";
    if (normalized === "reader") return "user";
    return Object.prototype.hasOwnProperty.call(ROLE_NAMES, normalized) ? normalized : "user";
  }

  async function getAuthContext() {
    const db = getClient();
    if (!db) return { role: "guest", session: null, profile: null };

    let session = null;
    // On Dashboard, allow the Supabase client time to restore the saved website
    // session from browser storage before deciding that the visitor is a guest.
    const attempts = ["dashboard.html", "gallery.html"].includes(currentPage()) ? 8 : 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const { data, error } = await db.auth.getSession();
      if (!error && data?.session?.user) {
        session = data.session;
        break;
      }
      if (error) console.warn("RK BlogSphere session read:", error);
      if (attempt < attempts - 1) {
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    }
    if (!session?.user) return { role: "guest", session: null, profile: null };

    let profile = null;
    try {
      let result = await db
        .from("profiles")
        .select("role,full_name,username,avatar_url,is_active,verification_badge")
        .eq("id", session.user.id)
        .maybeSingle();
      if (result.error) {
        result = await db
          .from("profiles")
          .select("role,full_name,username,avatar_url,is_active")
          .eq("id", session.user.id)
          .maybeSingle();
      }
      if (!result.error) profile = result.data || null;
    } catch (error) {
      console.warn("RK BlogSphere profile lookup:", error);
    }

    if (profile && profile.is_active === false) {
      try { await db.auth.signOut({ scope: "local" }); } catch (error) { console.warn("Disabled account local sign-out:", error); }
      return { role: "guest", session: null, profile: null, disabled: true };
    }

    return {
      role: normalizeRole(profile?.role),
      session,
      profile
    };
  }

  async function enforceOptionalMfa(context) {
    const page = currentPage();
    if (!context?.session?.user || ["login.html", "reset-password.html"].includes(page)) return false;
    const db = getClient();
    if (!db?.auth?.mfa?.getAuthenticatorAssuranceLevel) return false;
    try {
      const { data: pol } = await db.from("site_settings").select("value").eq("key", "global_2fa_enabled").maybeSingle();
      if (pol && (pol.value === false || String(pol.value).toLowerCase() === "false")) return false;
    } catch (_) {}
    try {
      const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
      if (error) throw error;
      if (data?.nextLevel === "aal2" && data?.currentLevel !== "aal2") {
        try {
          const returnPath = `${page}${location.search}${location.hash}`;
          localStorage.setItem("rkb_auth_return_to", returnPath);
        } catch (_) {}
        location.replace("login.html?mfa=required");
        return true;
      }
    } catch (error) {
      console.warn("RK BlogSphere MFA assurance check failed:", error);
    }
    return false;
  }

  function createHeader() {
    let mount = document.getElementById("siteHeader");
    if (mount) mount.remove();

    mount = document.createElement("div");
    mount.id = "siteHeader";
    mount.className = "rk-site-header";
    mount.innerHTML = `
      <header class="rk-utility-header" aria-label="Quick website controls">
        <div class="rk-utility-inner">
          <div class="rk-utility-controls">
            <div id="rkNotificationWrap" class="rk-notification-wrap">
              <button id="rkNotificationToggle" class="rk-header-tool rk-notification-toggle" type="button" data-rk-notification-toggle aria-expanded="false" aria-controls="rkNotificationPanel" aria-label="Notifications" title="Notifications">
                <span class="rk-tool-icon" aria-hidden="true">🔔</span><span class="rk-tool-label">Notifications</span>
                <span id="rkNotificationCount" class="rk-notification-count" hidden>0</span>
              </button>
              <section id="rkNotificationPanel" class="rk-notification-panel" aria-label="Website notifications" hidden>
                <div class="rk-notification-panel-head"><strong>Notifications</strong><span>Website updates</span></div>
                <div id="rkNotificationList" class="rk-notification-list"><p class="rk-notification-empty">Loading notifications…</p></div>
              </section>
            </div>
            <label class="rk-language-wrap" for="rkLanguageSelect" title="Website language">
              <span aria-hidden="true">🌐</span>
              <select id="rkLanguageSelect" class="rk-language-select" aria-label="Website language">
                <option value="en">English</option><option value="hi">हिन्दी</option>
              </select>
            </label>
            <span id="rkLanguageStatus" class="rk-language-status" role="status" aria-live="polite" hidden></span>
            <button id="rkModeToggle" class="rk-header-tool rk-mode-toggle" type="button" data-rk-mode-toggle aria-label="Switch to dark mode" aria-pressed="false" title="Switch display mode">
              <span class="rk-tool-icon" aria-hidden="true">☾</span><span class="rk-tool-label">Dark mode</span>
            </button>
            <button id="rkUtilityLogout" class="rk-header-tool rk-utility-logout" type="button" data-action="logout" hidden>
              <span class="rk-tool-icon" aria-hidden="true">↪</span><span class="rk-tool-label">Log Out</span>
            </button>
          </div>
        </div>
      </header>

      <header class="rk-top-header" aria-label="Website brand and account controls">
        <div class="rk-top-inner">
          <a class="rk-brand" href="index.html" aria-label="RK BlogSphere home">
            <img id="rkHeaderLogo" class="rk-header-logo-img" src="${DEFAULT_LOGO}" alt="RK BlogSphere logo">
            <span class="rk-brand-copy">
              <strong class="rk-brand-name">RK BlogSphere</strong>
              <span class="rk-brand-tagline">Read <i>•</i> Learn <i>•</i> Grow</span>
            </span>
          </a>
          <div class="rk-account-tools" aria-label="Website sharing and account">
            <div id="authArea" class="rk-auth-area" aria-label="Account controls" aria-live="polite">
              <span class="rk-auth-loading">Checking account…</span>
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

      <section id="rkRunningMessageBar" class="rk-running-message-bar" aria-label="Website announcements">
        <span class="rk-running-message-label"><span aria-hidden="true">🔔</span> Updates</span>
        <div class="rk-running-message-viewport">
          <div class="rk-running-message-track" id="rkRunningMessageTrack" aria-live="off"></div>
        </div>
      </section>
      <div id="rkShareModal" class="rk-share-modal" hidden>
        <section class="rk-share-card" role="dialog" aria-modal="true" aria-labelledby="rkShareTitle">
          <button id="rkShareClose" class="rk-share-close" type="button" aria-label="Close QR share card">×</button>
          <div id="rkQrFlashcard" class="rk-qr-flashcard" data-style="royal">
            <div class="rk-qr-brand-row">
              <img id="rkQrBrandLogo" src="${DEFAULT_LOGO}" alt="Website logo" crossorigin="anonymous">
              <div class="rk-qr-brand-copy"><span class="rk-share-kicker">OFFICIAL WEBSITE</span><strong id="rkQrBrandName">RK BlogSphere</strong><small>Read • Learn • Grow</small></div>
            </div>
            <h2 id="rkShareTitle">Scan to open the website</h2>
            <p class="rk-qr-intro">Scan this QR code with your phone camera to visit our website.</p>
            <div class="rk-share-qr-wrap"><canvas id="rkShareQrCanvas" width="280" height="280" aria-label="QR code for the website"></canvas><span id="rkShareQrLoading">Preparing QR code…</span></div>
            <div class="rk-qr-link-panel"><span>WEBSITE LINK</span><strong id="rkQrDisplayUrl">https://rkblogsphere.netlify.app/</strong></div>
          </div>
          <label class="rk-share-url-label" for="rkShareUrl">Website link</label>
          <input id="rkShareUrl" class="rk-share-url" type="text" readonly>
          <p id="rkShareStatus" class="rk-share-status" role="status" aria-live="polite"></p>
          <div class="rk-share-actions"><button id="rkShareCopy" type="button">Copy Link</button><button id="rkShareNative" type="button">Share Card</button><button id="rkShareDownload" type="button">Download Card</button></div>
        </section>
      </div>
    `;
    document.body.prepend(mount);
    applyHeaderAppearance({});
    renderRunningMessages(DEFAULT_RUNNING_MESSAGES);
    // Load the native header skin last so Origin/iOS page styles never restyle
    // the shared header. This file changes only #siteHeader, not page content.
    if (!document.getElementById("rkSelfContainedHeaderCss")) {
      const sc = document.createElement("style");
      sc.id = "rkSelfContainedHeaderCss";
      sc.textContent = `
        #siteHeader.rk-site-header {
          position: relative !important;
          z-index: 1200 !important;
          width: 100% !important;
          display: block !important;
          color: #ffffff !important;
          font-family: inherit !important;
        }
        #siteHeader * { box-sizing: border-box; }
        /* Bar 1: Utility Header */
        #siteHeader .rk-utility-header {
          background: var(--rk-part-bg, #071f45) !important;
          border-bottom: 1px solid rgba(255,255,255,0.14) !important;
          padding: 6px 14px !important;
          display: block !important;
        }
        #siteHeader .rk-utility-inner {
          max-width: 1240px !important;
          margin: 0 auto !important;
          display: flex !important;
          justify-content: flex-end !important;
          align-items: center !important;
        }
        #siteHeader .rk-utility-controls {
          display: flex !important;
          flex-wrap: wrap !important;
          align-items: center !important;
          gap: 8px !important;
        }
        #siteHeader .rk-header-tool,
        #siteHeader .rk-language-wrap {
          display: inline-flex !important;
          align-items: center !important;
          gap: 6px !important;
          padding: 6px 11px !important;
          border-radius: 10px !important;
          border: 1px solid rgba(255,255,255,0.22) !important;
          background: var(--rk-header-button-bg, rgba(255,255,255,0.12)) !important;
          color: var(--rk-header-button-text, #ffffff) !important;
          font-size: 12.5px !important;
          font-weight: 700 !important;
          cursor: pointer !important;
          position: relative !important;
          z-index: 2 !important;
        }
        #siteHeader .rk-language-select {
          background: transparent !important;
          border: 0 !important;
          color: #ffffff !important;
          font-weight: 700 !important;
          font-size: 12.5px !important;
          outline: none !important;
          cursor: pointer !important;
        }
        #siteHeader .rk-language-select option {
          background: #0f2347 !important;
          color: #ffffff !important;
        }
        /* Bar 2: Brand & Account Header */
        #siteHeader .rk-top-header {
          background: linear-gradient(135deg, var(--rk-part-bg, #0b2e62) 0%, #15458c 100%) !important;
          padding: 12px 14px !important;
          border-bottom: 1px solid rgba(255,255,255,0.14) !important;
          display: block !important;
        }
        #siteHeader .rk-top-inner {
          max-width: 1240px !important;
          margin: 0 auto !important;
          display: flex !important;
          flex-wrap: wrap !important;
          justify-content: space-between !important;
          align-items: center !important;
          gap: 12px !important;
        }
        #siteHeader .rk-brand {
          display: inline-flex !important;
          align-items: center !important;
          gap: 12px !important;
          text-decoration: none !important;
          color: #ffffff !important;
          position: relative !important;
          z-index: 2 !important;
        }
        #siteHeader .rk-header-logo-img {
          width: 46px !important;
          height: 46px !important;
          border-radius: 12px !important;
          object-fit: contain !important;
          display: block !important;
          background: rgba(255,255,255,0.12) !important;
          padding: 3px !important;
          box-shadow: 0 4px 14px rgba(0,0,0,0.25) !important;
        }
        #siteHeader .rk-brand-copy {
          display: flex !important;
          flex-direction: column !important;
          line-height: 1.2 !important;
        }
        #siteHeader .rk-brand-name {
          font-size: 20px !important;
          font-weight: 900 !important;
          color: #ffffff !important;
          letter-spacing: 0.2px !important;
        }
        #siteHeader .rk-brand-tagline {
          font-size: 11.5px !important;
          color: #bfdbfe !important;
          font-weight: 600 !important;
        }
        #siteHeader .rk-account-tools,
        #siteHeader .rk-auth-area {
          display: inline-flex !important;
          align-items: center !important;
          gap: 8px !important;
          position: relative !important;
          z-index: 2 !important;
        }
        #siteHeader .rk-auth-btn {
          padding: 9px 16px !important;
          border-radius: 12px !important;
          border: 1px solid rgba(255,255,255,0.3) !important;
          background: linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%) !important;
          color: #ffffff !important;
          font-weight: 800 !important;
          font-size: 13.5px !important;
          cursor: pointer !important;
          box-shadow: 0 4px 0 #1e3a8a, 0 8px 18px rgba(0,0,0,0.24) !important;
        }
        #siteHeader .rk-signed-in-label {
          font-size: 11px !important;
          font-weight: 800 !important;
          padding: 4px 9px !important;
          border-radius: 999px !important;
          background: rgba(255,255,255,0.18) !important;
          color: #fde047 !important;
        }
        #siteHeader .rk-account-name {
          font-size: 14px !important;
          font-weight: 800 !important;
          color: #ffffff !important;
          display: inline-flex !important;
          align-items: center !important;
        }
        #siteHeader .rk-profile-avatar {
          width: 36px !important;
          height: 36px !important;
          border-radius: 50% !important;
          object-fit: cover !important;
          border: 2px solid #ffffff !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          background: #1d4ed8 !important;
          color: #fff !important;
          font-weight: 800 !important;
        }
        /* Bar 3: Enlarged 3D Navigation Header */
        #siteHeader .rk-nav-header {
          background: linear-gradient(180deg, var(--rk-part-bg, #154684) 0%, #0e3263 100%) !important;
          min-height: 62px !important;
          padding: 10px 14px !important;
          border-bottom: 1px solid rgba(255,255,255,0.16) !important;
          box-shadow: 0 8px 22px rgba(7, 20, 48, 0.22) !important;
          display: block !important;
        }
        #siteHeader .rk-nav-inner {
          max-width: 1240px !important;
          margin: 0 auto !important;
          display: flex !important;
          flex-wrap: wrap !important;
          align-items: center !important;
          gap: 10px !important;
        }
        #siteHeader .rk-navigation {
          display: flex !important;
          flex-wrap: wrap !important;
          align-items: center !important;
          gap: 9px !important;
          width: 100% !important;
        }
        #siteHeader .rk-nav-link,
        #siteHeader .rk-menu-toggle {
          display: inline-flex !important;
          align-items: center !important;
          gap: 6px !important;
          padding: 10px 16px !important;
          border-radius: 12px !important;
          background: linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.07) 100%) !important;
          border: 1px solid rgba(255,255,255,0.24) !important;
          color: #ffffff !important;
          text-decoration: none !important;
          font-size: 14px !important;
          font-weight: 800 !important;
          box-shadow: 0 3px 0 rgba(5, 16, 40, 0.45) !important;
          transition: transform 0.14s ease, background 0.14s ease !important;
          position: relative !important;
          z-index: 2 !important;
        }
        #siteHeader .rk-nav-link:hover,
        #siteHeader .rk-nav-link.is-active {
          background: linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%) !important;
          border-color: #93c5fd !important;
          transform: translateY(-1px) !important;
        }
        #siteHeader .rk-menu-toggle { display: none !important; }
        /* Bar 4: Running Ticker */
        #siteHeader .rk-running-message-bar {
          display: flex !important;
          align-items: center !important;
          background: #0a1f44 !important;
          color: #ffffff !important;
          border-bottom: 1px solid rgba(255,255,255,0.12) !important;
          overflow: hidden !important;
          min-height: 36px !important;
        }
        #siteHeader .rk-running-message-label {
          background: #f59e0b !important;
          color: #111827 !important;
          font-weight: 900 !important;
          font-size: 11.5px !important;
          padding: 8px 12px !important;
          text-transform: uppercase !important;
          flex-shrink: 0 !important;
          z-index: 2 !important;
        }
        #siteHeader .rk-running-message-viewport {
          overflow: hidden !important;
          flex: 1 !important;
          padding: 6px 12px !important;
        }
        #siteHeader .rk-running-message-track {
          display: inline-flex !important;
          gap: 32px !important;
          white-space: nowrap !important;
        }
      `;
      document.head.appendChild(sc);
    }
    if (!document.getElementById("rkNativeHeaderStyles")) {
      const headerStyles = document.createElement("link");
      headerStyles.id = "rkNativeHeaderStyles";
      headerStyles.rel = "stylesheet";
      headerStyles.href = "rk-header-native.css?v=20261212-header-3d-design-v2";
      document.head.appendChild(headerStyles);
    }

    return mount;
  }

  function renderNavigation(role) {
    const nav = document.getElementById("rkNavigation");
    if (!nav) return;

    const signedIn = Boolean(role && role !== "guest");
    const hideAfterLogin = new Set(["About", "FAQ", "Contact"]);

    nav.innerHTML = NAV_ITEMS
      .filter(item => (item[2].includes("*") || item[2].includes(role)) &&
        !(signedIn && hideAfterLogin.has(item[0])))
      .map(item => {
        const isActive = currentPage() === item[1].split("#")[0];
        return `<a class="rk-nav-link${isActive ? " is-active" : ""}" href="${item[1]}">${escapeHTML(item[0])}</a>`;
      })
      .join("");
  }

  function renderAuth(context) {
    const area = document.getElementById("authArea");
    if (!area) return;

    const utilityLogout = document.getElementById("rkUtilityLogout");
    if (!context.session?.user) {
      if (utilityLogout) utilityLogout.hidden = true;
      area.dataset.authState = "guest";
      area.innerHTML = `
        <button class="rk-auth-btn rk-auth-combined" type="button" data-action="login">${publicRegistrationEnabled ? "Sign In / Sign Up" : "Sign In"}</button>
      `;
      return;
    }
    if (utilityLogout) utilityLogout.hidden = false;

    const profile = context.profile || {};
    const fullName = profile.full_name || profile.username || context.session.user.email || "Member";
    const badgeColor = ["super_admin", "superadmin"].includes(context.role)
      ? "gold"
      : String(profile.verification_badge || "none").toLowerCase();
    const tickHtml = renderVerificationTickHtml(badgeColor);
    const initials = String(fullName).trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase() || "U";
    const avatar = profile.avatar_url
      ? `<img class="rk-profile-avatar" src="${escapeHTML(profile.avatar_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
      : `<span class="rk-profile-avatar rk-avatar-fallback" aria-hidden="true">${escapeHTML(initials)}</span>`;
    area.dataset.authState = "signed-in";
    area.innerHTML = `
      <span class="rk-signed-in-label">${escapeHTML(ROLE_NAMES[context.role] || "Member")}</span>
      <span class="rk-account-name">${escapeHTML(fullName)}${tickHtml}</span>
      <a class="rk-profile-btn" href="phase4-account.html" aria-label="Open ${escapeHTML(fullName)} account" title="My Account">${avatar}</a>
    `;
  }

  function renderFooter(role) {
    let footer = document.getElementById("rkSiteFooter");
    if (!footer) footer = document.querySelector("body > footer, body footer");
    if (!footer) {
      footer = document.createElement("footer");
      document.body.appendChild(footer);
    }

    footer.id = "rkSiteFooter";
    footer.className = "rk-site-footer";
    footer.innerHTML = `
      <div class="rk-footer-inner">
        <div class="rk-footer-brand rk-footer-brand-centered">
          <a class="rk-footer-brand-link" href="index.html" aria-label="RK BlogSphere home">
            <img class="rk-footer-logo" src="${DEFAULT_FOOTER_LOGO}" alt="RK BlogSphere logo" loading="lazy">
            <span class="rk-footer-brand-copy">
              <strong class="rk-footer-site-name">RK BlogSphere</strong>
              <span>Read • Learn • Grow</span>
            </span>
          </a>
          <p>Discover useful articles, share ideas and keep learning with RK BlogSphere.</p>
        </div>
        <nav class="rk-footer-legal-links" aria-label="Website information">
          <a href="about.html">About</a>
          <a href="contact.html">Contact</a>
          <a href="faq.html">FAQ</a>
          <a href="privacy.html">Privacy Policy</a>
          <a href="terms.html">Terms &amp; Conditions</a>
          <a href="disclaimer.html">Disclaimer</a>
          <a href="cookie-policy.html">Cookie Policy</a>
        </nav>
        <div class="rk-footer-bottom-row">
          <span class="rk-footer-motto">Read • Learn • Grow</span>
          <button class="rk-footer-top-button" type="button" data-rk-back-to-top>↑ Back to Top</button>
        </div>
        <div class="rk-footer-copyright">
          <span>© <span data-rk-footer-year></span> <span class="rk-footer-copyright-name">RK BlogSphere</span>. All rights reserved.</span>
        </div>
      </div>
    `;

    const year = footer.querySelector("[data-rk-footer-year]");
    if (year) year.textContent = String(new Date().getFullYear());

    const backToTop = footer.querySelector("[data-rk-back-to-top]");
    if (backToTop && !backToTop.dataset.bound) {
      backToTop.dataset.bound = "true";
      backToTop.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    return footer;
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

  function formatNotificationDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  }

  function updateNotificationCount(rows) {
    const badge = document.getElementById("rkNotificationCount");
    const toggle = document.getElementById("rkNotificationToggle");
    if (!badge) return;
    const unread = (rows || []).filter(row => row.is_read !== true).length;
    badge.textContent = unread > 99 ? "99+" : String(unread);
    badge.hidden = unread === 0;
    if (toggle) toggle.setAttribute("aria-label", unread ? `Notifications, ${unread} unread` : "Notifications");
  }

  function renderNotificationPanel(rows, context) {
    const list = document.getElementById("rkNotificationList");
    if (!list) return;

    if (!context?.session?.user) {
      list.innerHTML = `
        <div class="rk-notification-empty rk-notification-welcome">
          <span class="rk-notification-empty-icon" aria-hidden="true">✦</span>
          <strong>Stay in the loop</strong>
          <p>Sign in to receive article, comment, account and website notifications.</p>
          <button type="button" class="rk-notification-signin" data-action="login">Sign In / Sign Up</button>
        </div>`;
      updateNotificationCount([]);
      return;
    }

    if (!rows.length) {
      list.innerHTML = `<div class="rk-notification-empty"><span class="rk-notification-empty-icon" aria-hidden="true">✓</span><strong>You're all caught up</strong><p>New account and website activity will appear here.</p></div>`;
      updateNotificationCount([]);
      return;
    }

    list.innerHTML = rows.map(row => {
      const title = escapeHTML(row.title || "Website notification");
      const message = escapeHTML(row.message || row.content || row.body || "You have a new update from RK BlogSphere.");
      const date = escapeHTML(formatNotificationDate(row.created_at));
      const unread = row.is_read !== true;
      let actionHref = "";
      const suppliedURL = String(row.action_url || row.url || "").trim();
      if (suppliedURL) {
        try {
          const parsed = new URL(suppliedURL, location.href);
          if (["http:", "https:"].includes(parsed.protocol)) actionHref = parsed.href;
        } catch (_) {}
      }
      if (!actionHref && row.post_id) actionHref = `phase3-reader.html?id=${encodeURIComponent(row.post_id)}`;
      const postLink = actionHref
        ? `<a class="rk-notification-open" href="${escapeHTML(actionHref)}">${row.post_id ? "Open article" : "Open update"}</a>`
        : "";
      const readAction = unread && row.id != null
        ? `<button type="button" class="rk-notification-read" data-rk-read-id="${escapeHTML(row.id)}">Mark read</button>`
        : `<span class="rk-notification-read-state">${unread ? "New" : "Read"}</span>`;
      return `<article class="rk-notification-item${unread ? " is-unread" : ""}">
        <span class="rk-notification-dot" aria-hidden="true"></span>
        <div class="rk-notification-item-content"><strong>${title}</strong><p>${message}</p><time>${date}</time><div class="rk-notification-item-actions">${postLink}${readAction}</div></div>
      </article>`;
    }).join("");
    updateNotificationCount(rows);

    const footer = document.createElement("a");
    footer.className = "rk-notification-view-all";
    footer.href = "phase4-account.html#p4-notifications";
    footer.textContent = "View all notifications →";
    list.appendChild(footer);
  }

  async function loadHeaderNotifications(context = activeHeaderContext) {
    const list = document.getElementById("rkNotificationList");
    if (!list) return;

    if (!context?.session?.user?.id) {
      headerNotificationRows = [];
      renderNotificationPanel([], context);
      return;
    }

    const db = getClient();
    if (!db) {
      list.innerHTML = `<p class="rk-notification-empty">Notifications are unavailable because the database connection is not ready.</p>`;
      updateNotificationCount([]);
      return;
    }

    list.innerHTML = `<p class="rk-notification-empty">Loading your notifications…</p>`;
    try {
      const { data, error } = await db
        .from("notifications")
        .select("*")
        .eq("user_id", context.session.user.id)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      headerNotificationRows = Array.isArray(data) ? data : [];
      renderNotificationPanel(headerNotificationRows.slice(0, 8), context);
      updateNotificationCount(headerNotificationRows);
    } catch (error) {
      console.warn("RK BlogSphere header notifications could not be loaded:", error);
      list.innerHTML = `<div class="rk-notification-empty"><strong>Notifications unavailable</strong><p>Please try again from My Account.</p><button type="button" class="rk-notification-retry" data-rk-notification-retry>Try again</button></div>`;
      updateNotificationCount([]);
    }
  }

  function subscribeHeaderNotifications(context = activeHeaderContext) {
    const db = getClient();
    const userId = context?.session?.user?.id;
    if (headerNotificationChannel && db?.removeChannel) {
      try { db.removeChannel(headerNotificationChannel); } catch (_) {}
      headerNotificationChannel = null;
    }
    if (!db || !userId || typeof db.channel !== "function") return;

    try {
      headerNotificationChannel = db
        .channel(`rkb-header-notifications-${userId}`)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`
        }, () => {
          // Refresh only the notification bell; never reload the current page.
          loadHeaderNotifications(activeHeaderContext);
        })
        .subscribe();
    } catch (error) {
      console.warn("RK BlogSphere notification live updates are unavailable:", error);
      headerNotificationChannel = null;
    }
  }


  const LANGUAGE_STORAGE_KEY = "rkb_site_language";
  const SUPPORTED_SITE_LANGUAGES = new Set(["en", "hi"]);
  let siteTranslationBusy = false;
  let siteTranslationObserver = null;
  let siteTranslationQueued = false;

  function setLanguageStatus(message, isError = false) {
    const status = document.getElementById("rkLanguageStatus");
    if (!status) return;
    status.hidden = !message;
    status.textContent = message || "";
    status.classList.toggle("is-error", !!isError);
  }

  function getTranslatableTextNodes() {
    const skipSelector = "script,style,noscript,textarea,input,select,option,code,pre,svg,.notranslate,[translate='no'],[contenteditable='true'],.rk-auth-area,#rkNotificationPanel,#p5-vault,.p5-vault-media-viewer,.p5-vault-reveal,.p5-vault-notes,.p5-vault-record,.p5-vault-file,.p5-vault-media-card,.p5-vault-media-copy,#p5UserTable,#p5UserDetail";
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest(skipSelector)) continue;
      const original = node.__rkOriginalText ?? node.nodeValue;
      if (!String(original || "").trim()) continue;
      nodes.push({ node, original: String(original) });
      if (node.__rkOriginalText === undefined) node.__rkOriginalText = String(node.nodeValue || "");
    }
    return nodes;
  }

  async function describeTranslationRequestError(error) {
    const context = error?.context;
    if (context && typeof context.clone === "function") {
      const response = context.clone();
      let payload = null;
      try { payload = await response.json(); } catch (_) {}
      if (response.status === 404) {
        return "Translation service rk-translate-site was not found. Deploy this Supabase Edge Function, then refresh the website.";
      }
      if (response.status === 401 || response.status === 403) {
        return "Supabase blocked translation. Set Verify JWT to OFF for rk-translate-site, then redeploy the function.";
      }
      if (payload?.error) return String(payload.error);
      if (response.status >= 500) {
        return "Translation service returned a server error. Check rk-translate-site logs and the GOOGLE_TRANSLATE_API_KEY secret in Supabase.";
      }
    }
    if (error?.name === "FunctionsFetchError" || /Failed to send a request to the Edge Function/i.test(String(error?.message || ""))) {
      return "Cannot reach rk-translate-site. Confirm this function is deployed in the same Supabase project, Verify JWT is OFF, and the browser/network is not blocking Supabase requests.";
    }
    return error?.message || "Translation service request failed.";
  }

  const RK_BUILTIN_HI_MAP = new Map([
    ["Home", "होम"],
    ["Articles", "लेख"],
    ["Write Article", "लेख लिखें"],
    ["Dashboard", "डैशबोर्ड"],
    ["Article Moderation", "लेख मॉडरेशन"],
    ["Super Admin", "सुपर एडमिन"],
    ["Analytics", "एनालिटिक्स"],
    ["Reader", "रीडर"],
    ["My Account", "मेरा खाता"],
    ["About", "हमारे बारे में"],
    ["Contact", "संपर्क करें"],
    ["FAQ", "सामान्य प्रश्न"],
    ["Sign In", "साइन इन करें"],
    ["Sign In / Sign Up", "साइन इन / साइन अप"],
    ["Log Out", "लॉग आउट"],
    ["Notifications", "सूचनाएं"],
    ["Dark mode", "डार्क मोड"],
    ["Light", "लाइट मोड"],
    ["Dark", "डार्क मोड"],
    ["Menu", "मेनू"],
    ["Updates", "अपडेट्स"],
    ["Read • Learn • Grow", "पढ़ें • सीखें • आगे बढ़ें"],
    ["About", "हमारे बारे में"],
    ["Privacy Policy", "गोपनीयता नीति"],
    ["Terms & Conditions", "नियम और शर्तें"],
    ["Disclaimer", "अस्वीकरण"],
    ["Cookie Policy", "कुकी नीति"],
    ["Back to Top", "ऊपर जाएं"],
    ["Useful Website Links", "उपयोगी वेबसाइट लिंक"],
    ["Latest Articles", "नवीनतम लेख"],
    ["Featured Articles", "विशेष लेख"],
    ["Read More", "और पढ़ें"],
    ["Search", "खोजें"],
    ["Categories", "श्रेणियाँ"],
    ["Overview", "अवलोकन"],
    ["Article Management", "लेख प्रबंधन"],
    ["User Management", "उपयोगकर्ता प्रबंधन"],
    ["Roles & Permissions", "भूमिकाएं और अनुमतियां"],
    ["Admin Management", "एडमिन प्रबंधन"],
    ["Audit Logs", "ऑडिट लॉग"],
    ["Website Settings", "वेबसाइट सेटिंग्स"],
    ["Private Vault", "प्राइवेट वॉल्ट"],
    ["Security & MPIN", "सुरक्षा और MPIN"],
    ["Ad Studio", "विज्ञापन स्टूडियो"],
    ["System Status", "सिस्टम स्थिति"],
    ["Media Gallery", "मीडिया गैलरी"]
  ]);

  function translateFragmentLocally(text, targetLanguage) {
    const raw = String(text || "");
    if (targetLanguage !== "hi") return raw;
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    if (RK_BUILTIN_HI_MAP.has(trimmed)) {
      return raw.replace(trimmed, RK_BUILTIN_HI_MAP.get(trimmed));
    }
    // Word/phrase replacement fallback for common UI strings
    let out = raw;
    RK_BUILTIN_HI_MAP.forEach((hiVal, enVal) => {
      if (enVal.length >= 4 && out.includes(enVal)) {
        out = out.split(enVal).join(hiVal);
      }
    });
    return out;
  }

  async function invokeSiteTranslation(texts, targetLanguage) {
    const client = getClient();
    if (client?.functions?.invoke) {
      try {
        const { data, error } = await client.functions.invoke("rk-translate-site", {
          body: { targetLanguage, texts }
        });
        if (!error && Array.isArray(data?.translations) && data.translations.length === texts.length) {
          return data.translations.map(item => String(item?.translatedText ?? item ?? ""));
        }
      } catch (_) {}
    }
    // Instant local bilingual fallback so header multi-language toggle NEVER fails
    return texts.map(t => translateFragmentLocally(t, targetLanguage));
  }

  function splitTranslationText(text, maxLength = 3500) {
    const chunks = [];
    let remaining = String(text || "");
    while (remaining.length > maxLength) {
      let cut = remaining.lastIndexOf(" ", maxLength);
      if (cut < Math.floor(maxLength * 0.55)) cut = maxLength;
      else cut += 1;
      chunks.push(remaining.slice(0, cut));
      remaining = remaining.slice(cut);
    }
    if (remaining) chunks.push(remaining);
    return chunks.length ? chunks : [""];
  }

  async function translateTextNodes(nodes, language, onProgress = null) {
    const entries = [];
    for (const item of nodes) {
      splitTranslationText(item.original).forEach((fragment, partIndex) => {
        entries.push({ node: item.node, fragment, partIndex });
      });
    }

    const translatedByNode = new Map();
    let batch = [];
    let batchCharacters = 0;
    let completed = 0;
    const flush = async () => {
      if (!batch.length) return;
      const activeBatch = batch;
      const translated = await invokeSiteTranslation(activeBatch.map(entry => entry.fragment), language);
      activeBatch.forEach((entry, index) => {
        if (!translatedByNode.has(entry.node)) translatedByNode.set(entry.node, []);
        translatedByNode.get(entry.node)[entry.partIndex] = translated[index] || entry.fragment;
      });
      completed += activeBatch.length;
      if (onProgress) onProgress(completed, entries.length);
      batch = [];
      batchCharacters = 0;
    };

    for (const entry of entries) {
      const length = entry.fragment.length;
      if (batch.length && (batch.length >= 45 || batchCharacters + length > 8000)) await flush();
      batch.push(entry);
      batchCharacters += length;
    }
    await flush();

    translatedByNode.forEach((parts, node) => {
      node.nodeValue = parts.join("");
      node.__rkTranslatedLang = language;
    });
  }

  function restoreOriginalSiteText() {
    siteTranslationBusy = true;
    try {
      getTranslatableTextNodes().forEach(({ node, original }) => {
        node.nodeValue = original;
        node.__rkTranslatedLang = "en";
      });
      document.documentElement.lang = "en";
    } finally { siteTranslationBusy = false; }
  }

  async function translateSiteContent(targetLanguage, options = {}) {
    const language = SUPPORTED_SITE_LANGUAGES.has(targetLanguage) ? targetLanguage : "en";
    const select = document.getElementById("rkLanguageSelect");
    if (select) select.value = language;
    if (language === "en") {
      restoreOriginalSiteText();
      try { localStorage.setItem(LANGUAGE_STORAGE_KEY, "en"); } catch (_) {}
      setLanguageStatus("Original language");
      return true;
    }

    if (!options.silent) setLanguageStatus("Translating page…");
    if (select) select.disabled = true;
    siteTranslationBusy = true;
    const nodes = getTranslatableTextNodes();
    try {
      await translateTextNodes(nodes, language, (done, total) => setLanguageStatus(`Translating page… ${done}/${total} text fragments`));
      document.documentElement.lang = language;
      try { localStorage.setItem(LANGUAGE_STORAGE_KEY, language); } catch (_) {}
      setLanguageStatus(nodes.length ? "Website content translated" : "No page text found");
      return true;
    } catch (error) {
      // Avoid leaving the page half translated if the service is not configured or a request fails.
      getTranslatableTextNodes().forEach(({ node, original }) => { node.nodeValue = original; node.__rkTranslatedLang = "en"; });
      document.documentElement.lang = "en";
      try { localStorage.setItem(LANGUAGE_STORAGE_KEY, "en"); } catch (_) {}
      if (select) select.value = "en";
      setLanguageStatus(error?.message || "Translation failed. Please try again.", true);
      return false;
    } finally {
      siteTranslationBusy = false;
      if (select) select.disabled = false;
      // Watch for modules that render article cards/navigation after the header.
      if (language !== "en") {
        observeNewSiteText();
        window.setTimeout(() => translatePendingSiteText(language), 180);
      }
    }
  }

  async function translatePendingSiteText(language) {
    if (siteTranslationBusy) return;
    const currentLanguage = document.getElementById("rkLanguageSelect")?.value || "en";
    if (currentLanguage !== language || language === "en") return;
    const pending = getTranslatableTextNodes().filter(item => item.node.__rkTranslatedLang !== language);
    if (!pending.length) return;
    siteTranslationBusy = true;
    try {
      await translateTextNodes(pending, language);
    } catch (error) {
      setLanguageStatus(error?.message || "Some newly loaded text could not be translated.", true);
    } finally { siteTranslationBusy = false; }
  }

  function observeNewSiteText() {
    if (siteTranslationObserver || !document.body) return;
    siteTranslationObserver = new MutationObserver(() => {
      if (siteTranslationBusy || siteTranslationQueued) return;
      const language = document.getElementById("rkLanguageSelect")?.value || "en";
      if (language === "en") return;
      siteTranslationQueued = true;
      window.setTimeout(async () => {
        siteTranslationQueued = false;
        await translatePendingSiteText(language);
      }, 250);
    });
    siteTranslationObserver.observe(document.body, { childList: true, subtree: true });
  }

  function initializeSiteLanguage() {
    const select = document.getElementById("rkLanguageSelect");
    if (!select) return;
    let saved = "en";
    try { saved = localStorage.getItem(LANGUAGE_STORAGE_KEY) || "en"; } catch (_) {}
    if (!SUPPORTED_SITE_LANGUAGES.has(saved)) saved = "en";
    select.value = saved;
    select.addEventListener("change", () => translateSiteContent(select.value));
    if (saved !== "en") {
      // Wait until the first page paint; shared header and page-specific scripts can then mount.
      window.setTimeout(() => translateSiteContent(saved, { silent: true }), 120);
    }
  }

  function loadQrCodeLibrary() {
    if (window.RKQRCode?.toCanvas) return Promise.resolve(window.RKQRCode);
    if (window.__rkQrCodeLoading) return window.__rkQrCodeLoading;
    window.__rkQrCodeLoading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("rk-qrcode.js?v=20261213-local-qr-v2", document.baseURI).href;
      script.async = true;
      script.onload = () => {
        if (window.RKQRCode?.toCanvas) resolve(window.RKQRCode);
        else {
          window.__rkQrCodeLoading = null;
          reject(new Error("Local QR generator failed to initialize."));
        }
      };
      script.onerror = () => {
        // Fallback to jsDelivr QRCode bundle if local rk-qrcode.js is not yet deployed
        const cdn = document.createElement("script");
        cdn.src = "https://cdn.jsdelivr.net/npm/qrcode@1.5.4/build/qrcode.min.js";
        cdn.async = true;
        cdn.onload = () => {
          if (window.QRCode?.toCanvas) {
            window.RKQRCode = { toCanvas: (c, u, o) => window.QRCode.toCanvas(c, u, o) };
            resolve(window.RKQRCode);
          } else {
            window.__rkQrCodeLoading = null;
            reject(new Error("Local QR generator file is missing. Upload rk-qrcode.js to the website root and redeploy."));
          }
        };
        cdn.onerror = () => {
          window.__rkQrCodeLoading = null;
          reject(new Error("Local QR generator file is missing. Upload rk-qrcode.js to the website root and redeploy."));
        };
        document.head.appendChild(cdn);
      };
      document.head.appendChild(script);
    });
    return window.__rkQrCodeLoading;
  }

  function getWebsiteShareUrl() {
    return new URL("index.html", location.href).href;
  }

  function getQrCardPalette(style) {
    const palettes = {
      royal: ["#071b3d", "#3758c8", "#8b5cf6", "#ffffff"],
      ocean: ["#063b4b", "#087e8b", "#39b6c8", "#ffffff"],
      sunset: ["#5a1e32", "#d65342", "#f3a64a", "#ffffff"],
      midnight: ["#080d20", "#1d2d50", "#5f3bb5", "#ffffff"]
    };
    return palettes[style] || palettes.royal;
  }

  function syncQrCardBrand(url) {
    const brandName = document.getElementById("rkQrBrandName");
    const brandLogo = document.getElementById("rkQrBrandLogo");
    const displayUrl = document.getElementById("rkQrDisplayUrl");
    const name = currentSiteName || "RK BlogSphere";
    const logo = currentSiteLogoURL || document.getElementById("rkHeaderLogo")?.src || DEFAULT_LOGO;
    if (brandName) brandName.textContent = name;
    if (brandLogo && brandLogo.src !== logo) brandLogo.src = logo;
    if (displayUrl) displayUrl.textContent = url;
    const card = document.getElementById("rkQrFlashcard");
    if (card) card.dataset.style = window.RK_HEADER_QR_STYLE || "royal";
  }

  async function openWebsiteQrCard() {
    const modal = document.getElementById("rkShareModal");
    const canvas = document.getElementById("rkShareQrCanvas");
    const loading = document.getElementById("rkShareQrLoading");
    const urlInput = document.getElementById("rkShareUrl");
    const status = document.getElementById("rkShareStatus");
    if (!modal || !canvas || !urlInput) return;
    modal.hidden = false;
    document.body.classList.add("rk-share-open");
    const url = getWebsiteShareUrl();
    urlInput.value = url;
    syncQrCardBrand(url);
    if (status) status.textContent = "";
    if (loading) { loading.hidden = false; loading.textContent = "Preparing QR code…"; }
    canvas.hidden = true;
    try {
      const QRGenerator = await loadQrCodeLibrary();
      await QRGenerator.toCanvas(canvas, url, { width: 320, margin: 2, errorCorrectionLevel: "H", color: { dark: "#092653", light: "#ffffff" } });
      canvas.hidden = false;
      if (loading) loading.hidden = true;
    } catch (error) {
      if (loading) { loading.hidden = false; loading.textContent = error?.message || "QR code unavailable."; }
      if (status) status.textContent = "QR code could not be prepared. Check that rk-qrcode.js is uploaded.";
    }
  }

  function closeWebsiteQrCard() {
    const modal = document.getElementById("rkShareModal");
    if (modal) modal.hidden = true;
    document.body.classList.remove("rk-share-open");
  }

  function roundRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 2) {
    const words = String(text || "").split(/\s+/);
    let line = "", lineCount = 0;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, y + lineCount * lineHeight);
        lineCount += 1;
        line = word;
        if (lineCount >= maxLines - 1) break;
      } else line = test;
    }
    if (lineCount < maxLines && line) ctx.fillText(line, x, y + lineCount * lineHeight);
  }

  async function loadQrLogoForExport() {
    const logoURL = currentSiteLogoURL || document.getElementById("rkHeaderLogo")?.src || DEFAULT_LOGO;
    return new Promise(resolve => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      let settled = false;
      const finish = value => { if (settled) return; settled = true; resolve(value); };
      image.onload = () => finish(image);
      image.onerror = () => finish(null);
      image.src = logoURL;
      window.setTimeout(() => finish(null), 2200);
    });
  }

  async function createQrFlashcardBlob() {
    const qr = document.getElementById("rkShareQrCanvas");
    if (!qr || qr.hidden || !qr.width) throw new Error("QR code is not ready yet.");
    const url = getWebsiteShareUrl();
    const name = currentSiteName || "RK BlogSphere";
    const palette = getQrCardPalette(window.RK_HEADER_QR_STYLE || "royal");
    const [start, middle, end, foreground] = palette;
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 1260;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser could not create the QR share image.");

    // Keep the downloadable/shareable card visually aligned with the on-screen card:
    // one full gradient panel, white logo/QR tiles and a translucent website-link panel.
    const bg = ctx.createLinearGradient(0, 0, 900, 1260);
    bg.addColorStop(0, start); bg.addColorStop(.58, middle); bg.addColorStop(1, end);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 900, 1260);
    ctx.globalAlpha = .13;
    for (let i = 0; i < 9; i += 1) {
      ctx.beginPath(); ctx.arc(70 + i * 105, 125 + (i % 4) * 260, 82, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff"; ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(255,255,255,.2)"; ctx.lineWidth = 3;
    roundRect(ctx, 28, 28, 844, 1204, 36); ctx.stroke();

    const logo = await loadQrLogoForExport();
    ctx.save();
    roundRect(ctx, 90, 82, 150, 150, 28); ctx.fillStyle = "rgba(255,255,255,.97)"; ctx.fill();
    if (logo) {
      const scale = Math.min(122 / logo.width, 122 / logo.height);
      const w = logo.width * scale, h = logo.height * scale;
      ctx.drawImage(logo, 165 - w / 2, 157 - h / 2, w, h);
    } else {
      ctx.fillStyle = foreground; ctx.font = "900 48px Arial"; ctx.textAlign = "center";
      ctx.fillText(name.split(/\s+/).map(part => part[0]).join("").slice(0, 3).toUpperCase(), 165, 176);
    }
    ctx.restore();

    ctx.textAlign = "left"; ctx.fillStyle = foreground;
    ctx.font = "800 18px Arial"; ctx.fillText("OFFICIAL WEBSITE", 278, 112);
    ctx.font = "900 42px Arial"; wrapCanvasText(ctx, name, 278, 176, 505, 48, 2);
    ctx.font = "600 19px Arial"; ctx.fillText("Read  •  Learn  •  Grow", 278, 236);

    ctx.textAlign = "center"; ctx.fillStyle = foreground;
    ctx.font = "900 38px Arial"; ctx.fillText("Scan to open the website", 450, 350);
    ctx.fillStyle = "rgba(255,255,255,.88)"; ctx.font = "500 20px Arial";
    ctx.fillText("Scan this QR code with your phone camera", 450, 390);

    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.2)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 9;
    roundRect(ctx, 190, 438, 520, 520, 30); ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.restore();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qr, 220, 468, 460, 460);
    ctx.imageSmoothingEnabled = true;

    ctx.save();
    roundRect(ctx, 90, 1000, 720, 126, 18);
    ctx.fillStyle = "rgba(5,13,35,.24)"; ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    ctx.textAlign = "left"; ctx.fillStyle = "rgba(255,255,255,.82)";
    ctx.font = "800 16px Arial"; ctx.fillText("WEBSITE LINK", 120, 1040);
    ctx.fillStyle = "#ffffff"; ctx.font = "700 22px Arial";
    wrapCanvasText(ctx, url, 120, 1080, 660, 30, 2);
    ctx.textAlign = "center"; ctx.fillStyle = foreground; ctx.font = "800 15px Arial";
    ctx.fillText("THANK YOU FOR VISITING", 450, 1190);

    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not export the QR share card.")), "image/png"));
  }

  async function handleQrShareAction(action) {
    const url = document.getElementById("rkShareUrl")?.value || getWebsiteShareUrl();
    const status = document.getElementById("rkShareStatus");
    try {
      if (action === "copy") {
        if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
        else {
          const field = document.getElementById("rkShareUrl"); field?.select();
          if (!document.execCommand("copy")) throw new Error("Copy was blocked by this browser.");
        }
        if (status) status.textContent = "Website link copied.";
      } else if (action === "share" || action === "download") {
        const blob = await createQrFlashcardBlob();
        const file = new File([blob], "RK-BlogSphere-QR-Share-Card.png", { type: "image/png" });
        if (action === "share") {
          if (navigator.canShare?.({ files: [file] }) && navigator.share) {
            await navigator.share({ title: currentSiteName, text: `Visit ${currentSiteName}: ${url}`, files: [file] });
            if (status) status.textContent = "Styled QR share card shared.";
          } else {
            const blobUrl = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = blobUrl; anchor.download = file.name; anchor.click();
            window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
            if (status) status.textContent = "This browser cannot share image files directly. The same styled QR card has been downloaded; share that PNG from your Downloads.";
          }
        } else {
          const anchor = document.createElement("a");
          const blobUrl = URL.createObjectURL(blob);
          anchor.href = blobUrl; anchor.download = file.name; anchor.click();
          window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
          if (status) status.textContent = "Styled QR flash card downloaded.";
        }
      }
    } catch (error) {
      if (status) status.textContent = error?.message || "Could not complete this share action.";
    }
  }

  function setupHeaderTools() {
    applyDisplayMode(getInitialDisplayMode());
    initializeSiteLanguage();
    document.getElementById("rkShareCopy")?.setAttribute("data-rk-qr-action", "copy");
    document.getElementById("rkShareNative")?.setAttribute("data-rk-qr-action", "share");
    document.getElementById("rkShareDownload")?.setAttribute("data-rk-qr-action", "download");

    document.addEventListener("click", async event => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;

      const shareButton = target.closest("[data-rk-open-qr]");
      if (shareButton) { event.preventDefault(); await openWebsiteQrCard(); return; }
      if (target.closest("#rkShareClose") || target.id === "rkShareModal") { event.preventDefault(); closeWebsiteQrCard(); return; }
      const qrAction = target.closest("[data-rk-qr-action]");
      if (qrAction) { event.preventDefault(); await handleQrShareAction(qrAction.dataset.rkQrAction); return; }

      const modeButton = target.closest("[data-rk-mode-toggle]");
      if (modeButton) {
        event.preventDefault();
        const next = document.documentElement.dataset.rkMode === "dark" ? "light" : "dark";
        applyDisplayMode(next, true);
        return;
      }

      const notificationToggle = target.closest("[data-rk-notification-toggle]");
      if (notificationToggle) {
        event.preventDefault();
        const panel = document.getElementById("rkNotificationPanel");
        if (!panel) return;
        const opening = panel.hidden;
        panel.hidden = !opening;
        notificationToggle.setAttribute("aria-expanded", String(opening));
        if (opening) await loadHeaderNotifications();
        return;
      }

      const retry = target.closest("[data-rk-notification-retry]");
      if (retry) {
        event.preventDefault();
        await loadHeaderNotifications();
        return;
      }

      const readButton = target.closest("[data-rk-read-id]");
      if (readButton) {
        event.preventDefault();
        const row = headerNotificationRows.find(item => String(item.id) === String(readButton.dataset.rkReadId));
        const userId = activeHeaderContext?.session?.user?.id;
        const db = getClient();
        if (!row || !userId || !db) return;
        readButton.disabled = true;
        try {
          const { error } = await db.from("notifications")
            .update({ is_read: true })
            .eq("id", row.id)
            .eq("user_id", userId);
          if (error) throw error;
          row.is_read = true;
          renderNotificationPanel(headerNotificationRows.slice(0, 8), activeHeaderContext);
          updateNotificationCount(headerNotificationRows);
        } catch (error) {
          console.warn("Unable to mark notification as read:", error);
          readButton.disabled = false;
          alert("Unable to update this notification. Please try again.");
        }
        return;
      }

      if (!target.closest("#rkNotificationWrap")) {
        const panel = document.getElementById("rkNotificationPanel");
        const toggle = document.getElementById("rkNotificationToggle");
        if (panel && !panel.hidden) panel.hidden = true;
        if (toggle) toggle.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      closeWebsiteQrCard();
      const panel = document.getElementById("rkNotificationPanel");
      const toggle = document.getElementById("rkNotificationToggle");
      if (panel && !panel.hidden) panel.hidden = true;
      if (toggle) toggle.setAttribute("aria-expanded", "false");
    });
  }

  function setupAuthActions() {
    // All pages use the same dedicated login page. This avoids depending on a
    // page-specific modal or on app.js being present on every page.
    document.addEventListener("click", async event => {
      const button = event.target instanceof Element
        ? event.target.closest("#siteHeader [data-action]")
        : null;
      if (!button) return;

      const action = button.dataset.action;
      if (!['login', 'signup', 'logout'].includes(action)) return;

      event.preventDefault();
      event.stopImmediatePropagation();

      if (action === 'login' || action === 'signup') {
        if (action === 'signup') {
          const db = getClient();
          if (!db) { alert("Registration status is unavailable. Please try again later."); return; }
          try {
            const { data, error } = await db.rpc("get_public_registration_status");
            if (error) throw error;
            if (!(data === true || String(data).toLowerCase() === "true")) { alert("New account registrations are currently disabled."); location.href = "login.html?mode=login"; return; }
          } catch (error) { console.warn("Signup availability check failed:", error); alert("Unable to verify registration availability. Please try again later."); return; }
        }
        try {
          const currentPage = location.pathname.split("/").pop() || "index.html";
          const returnPath = `${currentPage}${location.search}${location.hash}`;
          if (currentPage && currentPage !== "login.html" && currentPage !== "reset-password.html") {
            localStorage.setItem("rkb_auth_return_to", returnPath);
          }
        } catch (_) {}
        location.href = `login.html?mode=${action}`;
        return;
      }

      // Logout continues to use the shared Supabase session/client.
      try {
        if (window.BLOGSPHERE && typeof window.BLOGSPHERE.logout === 'function') {
          await window.BLOGSPHERE.logout();
          return;
        }
        const db = getClient();
        if (!db) throw new Error('Login service is unavailable.');
        const { error } = await db.auth.signOut();
        if (error) throw error;
        location.href = 'index.html';
      } catch (error) {
        console.error('RK BlogSphere logout failed:', error);
        alert('Logout failed: ' + (error?.message || 'Please try again.'));
      }
    }, true);
  }

  function settingValue(value) {
    return value == null ? "" : (typeof value === "string" ? value : String(value));
  }

  let siteLogoObserver = null;
  let currentSiteLogoURL = "";

  function isSiteLogoImage(img) {
    if (!(img instanceof HTMLImageElement)) return false;
    if (img.dataset.rkSiteLogo === "true") return true;
    if (img.matches(
      ".rk-header-logo-img, .rk-footer-logo, .rkb-logo-image, .rkb-home-brandline img, .rk-home-brand-logo, .brand img, .mobile-brand img, .rk-footer-brand-link img"
    )) return true;
    const src = (img.getAttribute("src") || "").split("?")[0].toLowerCase();
    return /(?:^|\/)rk-(?:blogspheere-logo|blogsphere-header-logo)\.png$/.test(src);
  }

  function applySiteLogoToImage(img, logoURL) {
    if (!isSiteLogoImage(img)) return;
    img.dataset.rkSiteLogo = "true";
    if (img.getAttribute("src") !== logoURL) img.src = logoURL;
    img.onerror = () => {
      const fallback = DEFAULT_LOGO;
      if (!img.src.endsWith(fallback)) img.src = fallback;
    };
  }

  const SITE_LOGO_SELECTOR = [
    "img.rk-header-logo-img", "img.rk-footer-logo", "img.rkb-logo-image",
    "img.rk-home-brand-logo", ".rkb-home-brandline img", ".brand img",
    ".mobile-brand img", ".rk-footer-brand-link img",
    'img[src*="rk-blogspheere-logo.png"]',
    'img[src*="rk-blogsphere-header-logo.png"]'
  ].join(",");

  function scanSiteLogoNodes(root, logoURL) {
    if (!root || !logoURL) return;
    if (root instanceof HTMLImageElement && isSiteLogoImage(root)) {
      applySiteLogoToImage(root, logoURL);
    }
    if (typeof root.querySelectorAll === "function") {
      root.querySelectorAll(SITE_LOGO_SELECTOR).forEach(img => applySiteLogoToImage(img, logoURL));
    }
  }

  function applySiteLogoEverywhere(rawURL) {
    const logoURL = settingValue(rawURL).trim();
    if (!logoURL) return;
    currentSiteLogoURL = logoURL;
    window.RK_SITE_LOGO_URL = logoURL;

    // Update only known brand-logo nodes instead of scanning every image on every page.
    scanSiteLogoNodes(document, logoURL);

    // Keep browser tab icon and share previews in sync with the selected brand logo.
    const iconLinks = document.querySelectorAll('link[rel~="icon"]');
    if (iconLinks.length) iconLinks.forEach(link => { if (link.href !== logoURL) link.href = logoURL; });
    else {
      const icon = document.createElement("link");
      icon.rel = "icon";
      icon.href = logoURL;
      document.head.appendChild(icon);
    }
    const ogImage = document.querySelector('meta[property="og:image"]');
    if (ogImage && ogImage.content !== logoURL) ogImage.content = logoURL;
    const twitterImage = document.querySelector('meta[name="twitter:image"]');
    if (twitterImage && twitterImage.content !== logoURL) twitterImage.content = logoURL;

    // Observe inserted logo nodes only; ordinary article images are ignored.
    if (!siteLogoObserver && document.body && "MutationObserver" in window) {
      siteLogoObserver = new MutationObserver(records => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (node instanceof Element) scanSiteLogoNodes(node, currentSiteLogoURL);
          }
        }
      });
      siteLogoObserver.observe(document.body, { childList: true, subtree: true });
    }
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
      try {
        // Do not turn internal site pages into footer navigation buttons.
        if (new URL(item.url, location.href).hostname === location.hostname) return;
      } catch { return; }
      const link = document.createElement("a");
      link.textContent = item.title;
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      section.appendChild(link);
    });

    if (section.querySelector("a")) {
      const footer = document.getElementById("rkSiteFooter");
      if (footer) {
        section.classList.add("rk-footer-public-links");
        footer.querySelector(".rk-footer-inner")?.appendChild(section);
      } else {
        document.body.appendChild(section);
      }
    }
  }

  async function loadPublicRunningMessages(db) {
    // Read only the public announcement value through a narrowly-scoped RPC.
    // This avoids requiring anon users to SELECT the entire site_settings table.
    try {
      const { data, error } = await db.rpc("get_public_header_ticker");
      if (error) throw error;
      renderRunningMessages(data);
      return true;
    } catch (error) {
      console.warn("RK BlogSphere public announcements could not be loaded:", error);
      // Keep a visible fallback. Saved announcements will appear after the
      // get_public_header_ticker SQL function has been deployed.
      renderRunningMessages(DEFAULT_RUNNING_MESSAGES);
      return false;
    }
  }

  async function loadPublicSiteLogo(db) {
    try {
      const { data, error } = await db.rpc("get_public_site_logo");
      if (error) throw error;
      const logoURL = settingValue(data).trim();
      if (logoURL && /^https:\/\/[^\s]+$/i.test(logoURL)) {
        applySiteLogoEverywhere(logoURL);
        return true;
      }
    } catch (error) {
      console.warn("RK BlogSphere public logo RPC unavailable; trying protected settings for signed-in admins:", error);
    }
    return false;
  }

  function parseHeaderAppearance(raw) {
    if (typeof raw === "string") { try { raw = JSON.parse(raw); } catch (_) { raw = {}; } }
    const value = raw && typeof raw === "object" ? raw : {};
    return {
      utility: { color: value.utility?.color || "#071f45", style: value.utility?.style || "solid" },
      brand: { color: value.brand?.color || "#0b2e62", style: value.brand?.style || "gradient" },
      nav: { color: value.nav?.color || "#123d73", style: value.nav?.style || "solid" },
      buttons: { color: value.buttons?.color || "#164276", pressedColor: value.buttons?.pressedColor || "#0b2d58", textColor: value.buttons?.textColor || "#ffffff" },
      logo: { animation: value.logo?.animation || "glow", outlineColor: value.logo?.outlineColor || "#75d5ff", background: value.logo?.background ?? "transparent" },
      name: { animation: value.name?.animation || "glow", outlineColor: value.name?.outlineColor || "#ffd166", background: value.name?.background ?? "transparent" },
      qrCardStyle: value.qrCardStyle || "royal"
    };
  }

  function applyHeaderAppearance(raw) {
    const settings = parseHeaderAppearance(raw);
    const mount = document.getElementById("siteHeader");
    if (!mount) return settings;
    const parts = [
      [".rk-utility-header", settings.utility],
      [".rk-top-header", settings.brand],
      [".rk-nav-header", settings.nav]
    ];
    parts.forEach(([selector, config]) => {
      const node = mount.querySelector(selector);
      if (!node) return;
      node.dataset.rkHeaderStyle = ["solid", "gradient", "raised"].includes(config.style) ? config.style : "solid";
      node.style.setProperty("--rk-part-bg", config.color);
    });
    mount.style.setProperty("--rk-header-button-bg", settings.buttons.color);
    mount.style.setProperty("--rk-header-button-pressed-bg", settings.buttons.pressedColor);
    mount.style.setProperty("--rk-header-button-text", settings.buttons.textColor);

    const logo = document.getElementById("rkHeaderLogo");
    if (logo) {
      logo.dataset.rkLogoAnimation = settings.logo.animation;
      logo.style.setProperty("--rk-logo-outline", settings.logo.outlineColor);
      logo.style.setProperty("--rk-logo-backplate", settings.logo.background === "transparent" ? "transparent" : settings.logo.background);
      logo.dataset.rkLogoBg = settings.logo.background === "transparent" ? "transparent" : "custom";
    }
    const name = mount.querySelector(".rk-brand-name");
    if (name) {
      name.dataset.rkNameAnimation = settings.name.animation;
      name.style.setProperty("--rk-name-outline", settings.name.outlineColor);
      name.style.setProperty("--rk-name-backplate", settings.name.background === "transparent" ? "transparent" : settings.name.background);
      name.dataset.rkNameBg = settings.name.background === "transparent" ? "transparent" : "custom";
    }
    window.RK_HEADER_QR_STYLE = settings.qrCardStyle;
    const flashcard = document.getElementById("rkQrFlashcard");
    if (flashcard) flashcard.dataset.style = settings.qrCardStyle;
    return settings;
  }

  async function loadPublicRegistrationStatus(db) {
    try {
      const { data, error } = await db.rpc("get_public_registration_status");
      if (error) throw error;
      publicRegistrationEnabled = data === true || String(data).toLowerCase() === "true";
    } catch (error) {
      // Fail closed in the interface. A database trigger is the authoritative block.
      publicRegistrationEnabled = false;
      console.warn("RK BlogSphere registration status could not be read:", error);
    }
    renderAuth(activeHeaderContext);
    return publicRegistrationEnabled;
  }

  async function applySiteSettings() {
    const db = getClient();
    if (!db) {
      renderRunningMessages(DEFAULT_RUNNING_MESSAGES);
      return;
    }

    // Run independent public RPCs and the small settings query concurrently.
    // The previous sequential flow added multiple network round-trips to every page load.
    const settingsKeys = [
      "site_name", "site_logo_url", "ui_theme", "login_ui_theme", "header_color", "footer_color",
      "text_color", "background_color", "primary_color", "public_links", "header_appearance",
      "footer_blocks", "footer_layout_style", "home_poster_design", "global_2fa_enabled", "global_mpin_enabled", "site_ads"
    ];
    const results = await Promise.allSettled([
      loadPublicRunningMessages(db),
      loadPublicSiteLogo(db),
      db.from("site_settings").select("key,value").in("key", settingsKeys),
      loadPublicRegistrationStatus(db)
    ]);

    const settingsResult = results[2];
    const settings = {};
    if (settingsResult.status === "fulfilled" && !settingsResult.value?.error) {
      (settingsResult.value.data || []).forEach(row => { settings[row.key] = row.value; });
    } else {
      const error = settingsResult.status === "rejected"
        ? settingsResult.reason
        : settingsResult.value?.error;
      console.warn("RK BlogSphere public site settings table restricted; using public RPCs & cached ads:", error);
    }

    const logo = document.getElementById("rkHeaderLogo");
    const footerLogo = document.querySelector(".rk-footer-logo");
    const brandName = document.querySelector(".rk-brand-name");
    const footerBrandName = document.querySelector(".rk-footer-site-name");
    const footerCopyrightName = document.querySelector(".rk-footer-copyright-name");
    if (brandName && settingValue(settings.site_name).trim()) {
      currentSiteName = settingValue(settings.site_name).trim();
      window.RK_SITE_NAME = currentSiteName;
      brandName.textContent = currentSiteName;
    }
    if (footerBrandName && settingValue(settings.site_name).trim()) {
      footerBrandName.textContent = settingValue(settings.site_name).trim();
    }
    if (footerCopyrightName && settingValue(settings.site_name).trim()) {
      footerCopyrightName.textContent = settingValue(settings.site_name).trim();
    }
    const logoURL = settingValue(settings.site_logo_url).trim();
    // The public logo RPC already applies the same URL. Apply the table value only when it differs.
    if (logoURL && logoURL !== currentSiteLogoURL) applySiteLogoEverywhere(logoURL);
    if (logo) logo.dataset.rkSiteLogo = "true";
    if (footerLogo) footerLogo.dataset.rkSiteLogo = "true";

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

    const isAuthPage = ["login.html", "reset-password.html"].includes(currentPage());
    const activeThemeId = isAuthPage
      ? (settingValue(settings.login_ui_theme) || settingValue(settings.ui_theme))
      : settingValue(settings.ui_theme);

    const theme = themeMap[activeThemeId];
    if (theme) {
      document.documentElement.dataset.rkTheme = activeThemeId;
      document.documentElement.style.setProperty("--rk-custom-background_color", theme[0]);
      document.documentElement.style.setProperty("--rk-custom-primary_color", theme[1]);
      document.documentElement.style.setProperty("--rk-custom-surface_color", theme[2]);
      document.documentElement.style.setProperty("--rk-custom-text_color", theme[3]);
      document.body.style.backgroundColor = theme[0];
      document.body.style.color = theme[3];

      let faceStyle = document.getElementById("rkDynamicFaceThemeStyle");
      if (!faceStyle) {
        faceStyle = document.createElement("style");
        faceStyle.id = "rkDynamicFaceThemeStyle";
        document.head.appendChild(faceStyle);
      }
      const isDarkFace = ["dark", "neon"].includes(activeThemeId);
      const cardBorder = activeThemeId === "neon"
        ? "1px solid rgba(168,85,247,0.48)"
        : (isDarkFace ? "1px solid rgba(148,163,184,0.24)" : "1px solid rgba(15,35,71,0.10)");
      const cardShadow = activeThemeId === "neon"
        ? "0 18px 42px rgba(168,85,247,0.22)"
        : "0 14px 34px rgba(15,35,71,0.08)";

      faceStyle.textContent = `
        body { background: ${theme[0]} !important; color: ${theme[3]} !important; }
        .card, .p2-card, .p3-container, .p4-card, .p5-card, .p5-flash-card, .p5-stat, .mod-card, .mod-stat-card,
        .auth-card, .login-card, .rk-auth-card, main form, section.card {
          background: ${theme[2]} !important;
          color: ${theme[3]} !important;
          border: ${cardBorder} !important;
          box-shadow: ${cardShadow} !important;
        }
        .btn:not(.secondary), button[type="submit"] {
          background: ${theme[1]} !important;
          border-color: ${theme[1]} !important;
        }
        ${isDarkFace ? `
          input, select, textarea {
            background: rgba(15,23,42,0.78) !important;
            color: #f8fafc !important;
            border-color: rgba(148,163,184,0.35) !important;
          }
          h1, h2, h3, h4, label, strong { color: ${theme[3]} !important; }
        ` : ""}
      `;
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
    applyHeaderAppearance(settings.header_appearance || {});
    renderCustomFooterBlocks(settings.footer_blocks || [], settingValue(settings.footer_layout_style) || "glass-cards");
    applyHomepagePosterAndFlipLogo(settingValue(settings.home_poster_design) || "royal-wave");
    injectGlobalHeaderSizeAndFlipStyles();
    renderLiveSiteAds(settings.site_ads !== undefined ? settings.site_ads : null);
  }


  function injectGlobalHeaderSizeAndFlipStyles() {
    let st = document.getElementById("rkEnhancedUiStyles");
    if (!st) {
      st = document.createElement("style");
      st.id = "rkEnhancedUiStyles";
      document.head.appendChild(st);
    }
    st.textContent = `
      /* 4. Larger 3rd Navigation Header */
      .rk-nav-header {
        min-height: 62px !important;
        padding: 10px 0 !important;
      }
      .rk-nav-header .rk-nav-inner {
        min-height: 44px !important;
        gap: 10px !important;
      }
      .rk-nav-header .rk-navigation a,
      .rk-nav-header .rk-menu-toggle {
        padding: 11px 17px !important;
        font-size: 14.5px !important;
        font-weight: 800 !important;
        border-radius: 12px !important;
        letter-spacing: 0.2px !important;
      }

      /* 1. Continuous 3D Flip Animation for Homepage Hero Poster Logo */
      @keyframes rkHeroLogoContinuousFlip {
        0%   { transform: perspective(900px) rotateY(0deg) scale(1); }
        50%  { transform: perspective(900px) rotateY(180deg) scale(1.04); }
        100% { transform: perspective(900px) rotateY(360deg) scale(1); }
      }
      .rk-hero-flip-logo-wrap {
        display: flex;
        align-items: center;
        justify-content: center;
        perspective: 1000px;
        margin: 12px auto;
      }
      .rk-hero-flip-logo {
        width: clamp(145px, 24vw, 215px);
        height: auto;
        border-radius: 36% 64% 58% 42% / 44% 48% 52% 56%;
        filter: drop-shadow(0 16px 32px rgba(15, 35, 71, 0.32));
        animation: rkHeroLogoContinuousFlip 5.5s linear infinite;
        transform-style: preserve-3d;
        will-change: transform;
      }
      .rk-hero-flip-logo:hover {
        animation-play-state: paused;
      }

      /* 3. Footer Custom Content Styles */
      .rk-footer-custom-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 14px;
        margin: 18px 0 14px;
        text-align: left;
      }
      .rk-fblock {
        padding: 15px 16px;
        border-radius: 16px;
        transition: transform 0.2s ease;
      }
      .rk-fblock h4 { margin: 0 0 6px; font-size: 15px; font-weight: 800; }
      .rk-fblock p { margin: 0 0 8px; font-size: 13px; line-height: 1.55; opacity: 0.92; }
      .rk-fblock a {
        display: inline-block; font-size: 12.5px; font-weight: 800;
        padding: 6px 12px; border-radius: 999px; text-decoration: none;
      }
      .rk-fblock-glass {
        background: rgba(255, 255, 255, 0.10);
        border: 1px solid rgba(255, 255, 255, 0.22);
        backdrop-filter: blur(8px);
        color: #ffffff;
      }
      .rk-fblock-glass a { background: #ffffff; color: #0f2347; }
      .rk-fblock-gradient {
        background: linear-gradient(135deg, rgba(37, 99, 235, 0.55), rgba(124, 58, 237, 0.55));
        border: 1px solid rgba(196, 181, 253, 0.35);
        color: #ffffff;
      }
      .rk-fblock-gradient a { background: #fde047; color: #1e1b4b; }
      .rk-fblock-neon {
        background: #0b1120;
        border: 1px solid #38bdf8;
        box-shadow: 0 0 18px rgba(56, 189, 248, 0.25);
        color: #e0f2fe;
      }
      .rk-fblock-neon a { background: #38bdf8; color: #082f49; }
      .rk-fblock-gold {
        background: linear-gradient(135deg, #292112, #453518);
        border: 1px solid #f59e0b;
        color: #fef3c7;
      }
      .rk-fblock-gold a { background: #f59e0b; color: #1c1917; }
      .rk-fblock-minimal {
        background: rgba(0, 0, 0, 0.24);
        border-left: 4px solid #60a5fa;
        border-radius: 8px;
        color: #f8fafc;
      }
      .rk-fblock-minimal a { background: rgba(255,255,255,0.16); color: #fff; }
    `;
  }

  function renderCustomFooterBlocks(rawBlocks, defaultStyle) {
    let blocks = rawBlocks;
    if (typeof blocks === "string") {
      try { blocks = JSON.parse(blocks || "[]"); } catch { blocks = []; }
    }
    const footerInner = document.querySelector("#rkSiteFooter .rk-footer-inner");
    if (!footerInner) return;
    let host = document.getElementById("rkFooterCustomBlocksHost");
    if (!Array.isArray(blocks) || !blocks.length) {
      if (host) host.remove();
      return;
    }
    if (!host) {
      host = document.createElement("section");
      host.id = "rkFooterCustomBlocksHost";
      host.className = "rk-footer-custom-grid";
      host.setAttribute("aria-label", "Website highlights");
      const legal = footerInner.querySelector(".rk-footer-legal-links");
      if (legal) footerInner.insertBefore(host, legal);
      else footerInner.appendChild(host);
    }
    const validStyles = new Set(["glass", "gradient", "neon", "gold", "minimal"]);
    host.innerHTML = blocks.slice(0, 12).map(b => {
      const styleKey = validStyles.has(b.style) ? b.style : (validStyles.has(defaultStyle) ? defaultStyle : "glass");
      const title = escapeHTML(b.title || "");
      const body = escapeHTML(b.content || "");
      const linkText = escapeHTML(b.link_text || "Learn More ↗");
      let safeUrl = "";
      if (b.link_url) {
        try {
          const u = new URL(String(b.link_url).trim(), location.href);
          if (["http:", "https:"].includes(u.protocol)) safeUrl = u.href;
        } catch (_) {}
      }
      return `
        <article class="rk-fblock rk-fblock-${styleKey}">
          ${title ? `<h4>${title}</h4>` : ""}
          ${body ? `<p>${body}</p>` : ""}
          ${safeUrl ? `<a href="${escapeHTML(safeUrl)}" rel="noopener noreferrer">${linkText}</a>` : ""}
        </article>
      `;
    }).join("");
  }

  function applyHomepagePosterAndFlipLogo(posterDesignId) {
    const page = currentPage();
    if (page !== "index.html" && page !== "") return;

    const POSTER_THEMES = {
      "royal-wave": "linear-gradient(135deg, #0d2149 0%, #1d4ed8 55%, #3b82f6 100%)",
      "cosmic-aurora": "linear-gradient(135deg, #090d16 0%, #312e81 48%, #0d9488 100%)",
      "sunset-horizon": "linear-gradient(135deg, #7c2d12 0%, #ea580c 52%, #f59e0b 100%)",
      "emerald-pulse": "linear-gradient(135deg, #064e3b 0%, #059669 52%, #10b981 100%)",
      "cyber-magenta": "linear-gradient(135deg, #1e1b4b 0%, #7e22ce 50%, #ec4899 100%)",
      "midnight-gold": "linear-gradient(135deg, #18181b 0%, #422006 55%, #b45309 100%)",
      "ocean-depth": "linear-gradient(135deg, #082f49 0%, #0369a1 52%, #06b6d4 100%)",
      "crimson-velvet": "linear-gradient(135deg, #4c0519 0%, #9f1239 52%, #e11d48 100%)",
      "arctic-glass": "linear-gradient(135deg, #1e293b 0%, #334155 52%, #0284c7 100%)",
      "galaxy-indigo": "linear-gradient(135deg, #0f172a 0%, #4338ca 52%, #6366f1 100%)"
    };

    const bgGradient = POSTER_THEMES[posterDesignId] || POSTER_THEMES["royal-wave"];
    const hero = document.querySelector(".hero, .rk-hero, main > section:first-of-type");
    if (hero) {
      hero.style.background = bgGradient;
      hero.style.color = "#ffffff";
      hero.style.borderRadius = "26px";
      hero.style.transition = "background 0.4s ease";

      // Use the exact same Website Header Logo for the Homepage Hero Flip Logo
      const headerLogoEl = document.getElementById("rkHeaderLogo");
      const activeHeaderLogoSrc = currentSiteLogoURL || headerLogoEl?.getAttribute("src") || DEFAULT_LOGO;
      const existingVisual = hero.querySelector(
        ".hero-visual, .hero-art, .hero-badge, .hero-right, .hero-logo, .rk-hero-logo, .hero-emblem, .hero-media, svg, img"
      );
      if (existingVisual) {
        if (existingVisual.tagName === "IMG") {
          existingVisual.src = activeHeaderLogoSrc;
          existingVisual.alt = currentSiteName || "RK BlogSphere";
          existingVisual.dataset.rkSiteLogo = "true";
          existingVisual.classList.add("rk-hero-flip-logo");
          existingVisual.style.display = "";
          if (existingVisual.parentElement) {
            existingVisual.parentElement.style.perspective = "1000px";
          }
        } else {
          existingVisual.classList.add("rk-hero-flip-logo-wrap");
          existingVisual.innerHTML = `<img class="rk-hero-flip-logo" data-rk-site-logo="true" src="${escapeHTML(activeHeaderLogoSrc)}" alt="${escapeHTML(currentSiteName || "RK BlogSphere")}">`;
        }
      }
    }
  }


  async function renderLiveSiteAds(rawAds) {
    // Clean up any existing inline or popup ads first
    document.querySelectorAll(".rk-live-ad-slot, #rkPopupAdOverlay").forEach(el => el.remove());

    // Rule 1: Never show advertisements when user is logged into an account
    if (activeHeaderContext?.session?.user || (activeHeaderContext?.role && activeHeaderContext.role !== "guest")) {
      return;
    }
    const db = getClient();
    if (db?.auth?.getSession) {
      try {
        const { data: sData } = await db.auth.getSession();
        if (sData?.session?.user) return;
      } catch (_) {}
    }

    // Fetch authoritative ads list (DB / RPC). If empty, clear stale cache immediately!
    let ads = null;
    if (Array.isArray(rawAds)) {
      ads = rawAds;
    } else if (typeof rawAds === "string" && rawAds.trim()) {
      try { ads = JSON.parse(rawAds); } catch { ads = []; }
    }

    if (ads === null && db) {
      try {
        const { data, error } = await db.rpc("get_public_site_ads");
        if (!error && data !== null && data !== undefined) {
          ads = typeof data === "string" ? JSON.parse(data || "[]") : data;
        }
      } catch (_) {}
    }

    if (!Array.isArray(ads)) ads = [];
    try { localStorage.setItem("rkb_cached_site_ads", JSON.stringify(ads)); } catch (_) {}

    const active = ads.filter(a => a && a.enabled !== false);
    if (!active.length) return;

    const page = currentPage();
    const isHomePage = page === "index.html" || page === "" || page === "/";
    const eligible = active.filter(ad => {
      const place = String(ad.placement || "home").toLowerCase();
      if (place === "home" && !isHomePage) return false;
      if (place === "article" && !["phase2-articles.html", "phase3-reader.html"].includes(page)) return false;
      return true;
    });
    if (!eligible.length) return;

    // Pick the first eligible active ad and show as a sleek Pop-Up Ad Modal (once per session unless re-opened)
    const ad = eligible[0];
    if (sessionStorage.getItem("rkb_popup_ad_closed_" + ad.id) === "1") return;

    let adCss = document.getElementById("rkLiveAdSlotCss");
    if (!adCss) {
      adCss = document.createElement("style");
      adCss.id = "rkLiveAdSlotCss";
      adCss.textContent = `
        @keyframes rkAdPopIn {
          from { opacity: 0; transform: scale(0.92) translateY(14px); }
          to   { opacity: 1; transform: scale(1) translateY(0); }
        }
        #rkPopupAdOverlay {
          position: fixed; inset: 0; z-index: 99990;
          background: rgba(7, 18, 42, 0.72);
          backdrop-filter: blur(6px);
          display: flex; align-items: center; justify-content: center;
          padding: 16px;
        }
        .rk-popup-ad-card {
          position: relative;
          width: min(100%, 480px);
          background: #ffffff;
          color: #0f2347;
          border-radius: 22px;
          padding: 18px 18px 16px;
          box-shadow: 0 26px 60px rgba(0, 0, 0, 0.38);
          border: 1px solid rgba(255, 255, 255, 0.35);
          text-align: center;
          animation: rkAdPopIn 0.28s ease-out;
        }
        .rk-popup-ad-top {
          display: flex; align-items: center; justify-content: space-between;
          margin-bottom: 10px;
        }
        .rk-live-ad-tag {
          font-size: 10.5px; font-weight: 800; letter-spacing: 0.9px;
          text-transform: uppercase; color: #1d4ed8;
          background: #eff6ff; padding: 4px 10px; border-radius: 999px;
        }
        .rk-popup-ad-close {
          width: 32px; height: 32px; border-radius: 50%; border: 0;
          background: #f1f5f9; color: #0f2347; font-size: 19px; font-weight: 800;
          cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
        }
        .rk-popup-ad-close:hover { background: #e2e8f0; }
        .rk-popup-ad-media img, .rk-popup-ad-media video {
          width: 100%; max-height: 310px; border-radius: 14px;
          object-fit: cover; display: block; margin: 0 auto;
        }
        .rk-popup-ad-cta {
          display: inline-block; margin-top: 12px; padding: 9px 20px;
          border-radius: 999px; background: linear-gradient(135deg, #1d4ed8, #4f46e5);
          color: #fff; font-size: 13px; font-weight: 800; text-decoration: none;
        }
      `;
      document.head.appendChild(adCss);
    }

    const overlay = document.createElement("div");
    overlay.id = "rkPopupAdOverlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", ad.title || "Sponsored Advertisement");

    const card = document.createElement("div");
    card.className = "rk-popup-ad-card";

    const topBar = document.createElement("div");
    topBar.className = "rk-popup-ad-top";
    topBar.innerHTML = `<span class="rk-live-ad-tag">Sponsored · ${escapeHTML(ad.title || "Offer")}</span>`;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "rk-popup-ad-close";
    closeBtn.setAttribute("aria-label", "Close advertisement");
    closeBtn.textContent = "×";
    closeBtn.onclick = () => {
      try { sessionStorage.setItem("rkb_popup_ad_closed_" + ad.id, "1"); } catch (_) {}
      overlay.remove();
    };
    topBar.appendChild(closeBtn);
    card.appendChild(topBar);

    const mediaBox = document.createElement("div");
    mediaBox.className = "rk-popup-ad-media";

    const safeHref = (() => {
      if (!ad.target_url) return "";
      try {
        const u = new URL(String(ad.target_url).trim());
        return ["http:", "https:"].includes(u.protocol) ? u.href : "";
      } catch { return ""; }
    })();

    if (ad.type === "video" && ad.media_url) {
      const vid = document.createElement("video");
      vid.src = ad.media_url;
      vid.controls = true;
      vid.playsInline = true;
      vid.preload = "metadata";
      mediaBox.appendChild(vid);
    } else if (ad.type === "adsense" && ad.adsense_client && ad.adsense_slot) {
      const ins = document.createElement("ins");
      ins.className = "adsbygoogle";
      ins.style.display = "block";
      ins.dataset.adClient = ad.adsense_client;
      ins.dataset.adSlot = ad.adsense_slot;
      ins.dataset.adFormat = "auto";
      ins.dataset.fullWidthResponsive = "true";
      mediaBox.appendChild(ins);
      if (!document.querySelector('script[src*="pagead2.googlesyndication.com"]')) {
        const s = document.createElement("script");
        s.async = true;
        s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ad.adsense_client)}`;
        s.crossOrigin = "anonymous";
        document.head.appendChild(s);
      }
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {}
    } else if (ad.image_url) {
      const img = document.createElement("img");
      img.src = ad.image_url;
      img.alt = ad.alt || ad.title || "Advertisement";
      if (safeHref) {
        const a = document.createElement("a");
        a.href = safeHref;
        a.target = "_blank";
        a.rel = "noopener noreferrer sponsored";
        a.appendChild(img);
        mediaBox.appendChild(a);
      } else {
        mediaBox.appendChild(img);
      }
    }

    card.appendChild(mediaBox);
    if (safeHref) {
      const cta = document.createElement("a");
      cta.className = "rk-popup-ad-cta";
      cta.href = safeHref;
      cta.target = "_blank";
      cta.rel = "noopener noreferrer sponsored";
      cta.textContent = "Learn More ↗";
      card.appendChild(cta);
    }

    overlay.appendChild(card);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeBtn.click();
    });
    document.body.appendChild(overlay);
  }


  // Global Username/Email Login Helper + Automatic Read-Only Lock on Username Inputs
  window.RK_AUTH_LOGIN = async function(identifierInput, password) {
    const db = getClient();
    if (!db) throw new Error("Supabase client unavailable.");
    const raw = String(identifierInput || "").trim();
    if (!raw || !password) throw new Error("Enter your Username or Email and Password.");
    let loginEmail = raw;
    if (!raw.includes("@")) {
      const { data: resolvedEmail, error: rpcErr } = await db.rpc("rkb_resolve_login_email", {
        p_identifier: raw
      });
      if (rpcErr || !resolvedEmail) {
        throw new Error("Invalid username or account not found.");
      }
      loginEmail = resolvedEmail;
    }
    const { data, error } = await db.auth.signInWithPassword({ email: loginEmail, password });
    if (error) throw error;
    return data;
  };

  function lockUsernameFieldsOnPage() {
    const uField = document.getElementById("p4-username");
    if (uField && !uField.readOnly) {
      uField.readOnly = true;
      uField.style.background = "#eef2f7";
      uField.style.color = "#475569";
      uField.style.cursor = "not-allowed";
      uField.title = "Your unique username is auto-assigned from your name and cannot be changed.";
    }
    // Also convert login email field on login.html to accept both Email and Username automatically
    const page = currentPage();
    if (page === "login.html") {
      const emailInput = document.querySelector('#loginForm input[type="email"], input[name="email"], #loginEmail');
      if (emailInput && emailInput.type === "email") {
        emailInput.type = "text";
        emailInput.placeholder = "Enter Email or Username";
        const lbl = emailInput.id ? document.querySelector(`label[for="${emailInput.id}"]`) : null;
        if (lbl && /email/i.test(lbl.textContent || "") && !/username/i.test(lbl.textContent || "")) {
          lbl.textContent = "Email or Username";
        }
      }
      const loginForm = emailInput?.closest("form");
      if (loginForm && !loginForm.dataset.rkUsernameIntercepted) {
        loginForm.dataset.rkUsernameIntercepted = "true";
        loginForm.addEventListener("submit", async (ev) => {
          const val = (emailInput?.value || "").trim();
          if (val && !val.includes("@")) {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            const passInput = loginForm.querySelector('input[type="password"]');
            const msgEl = document.querySelector("#loginMessage, #authMessage, .auth-message, [role='status']");
            try {
              if (msgEl) msgEl.textContent = "Verifying username...";
              await window.RK_AUTH_LOGIN(val, passInput?.value || "");
              const ret = localStorage.getItem("rkb_auth_return_to") || "dashboard.html";
              localStorage.removeItem("rkb_auth_return_to");
              location.replace(ret);
            } catch (err) {
              if (msgEl) {
                msgEl.style.color = "#dc2626";
                msgEl.textContent = err.message || "Username login failed.";
              } else {
                alert(err.message || "Username login failed.");
              }
            }
          }
        }, true);
      }
    }
  }


  function renderVerificationTickHtml(colorInput) {
    const c = String(colorInput || "none").toLowerCase().trim();
    if (!["gold", "blue", "black", "green"].includes(c)) return "";
    const palette = {
      gold:  { bg: "#f59e0b", ring: "#fef3c7", title: "Verified Super Admin (Gold Tick)" },
      blue:  { bg: "#2563eb", ring: "#dbeafe", title: "Verified Account (Blue Tick)" },
      black: { bg: "#111827", ring: "#e5e7eb", title: "Verified Official (Black Tick)" },
      green: { bg: "#16a34a", ring: "#dcfce7", title: "Verified Creator (Green Tick)" }
    }[c];
    return `<span class="rk-verify-tick rk-tick-${c}" title="${palette.title}" aria-label="${palette.title}" style="display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;margin-left:5px;border-radius:50%;background:${palette.bg};box-shadow:0 0 0 2px ${palette.ring};vertical-align:middle;flex-shrink:0;"><svg viewBox="0 0 20 20" width="11" height="11" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="4.5 10.5 8.2 14.2 15.5 6.5"/></svg></span>`;
  }
  window.RK_RENDER_TICK = renderVerificationTickHtml;

  async function mountUserAccountRequestStudio(context) {
    const page = currentPage();
    if (!["phase4-account.html", "my-account.html", "dashboard.html"].includes(page)) return;
    if (!context?.session?.user) return;
    const isSuper = ["super_admin", "superadmin"].includes(context.role);

    const mainEl = document.querySelector("main");
    if (!mainEl || document.getElementById("rkUserRequestsStudioCard")) return;

    const card = document.createElement("section");
    card.id = "rkUserRequestsStudioCard";
    card.className = "p4-card card";
    card.style.cssText = "margin:20px auto;max-width:960px;padding:22px;border-radius:20px;border:1px solid #dbe6f8;background:#ffffff;box-shadow:0 12px 30px rgba(15,35,71,0.07);";

    const currentBadge = isSuper ? "gold" : String(context.profile?.verification_badge || "none").toLowerCase();
    const currentUsername = context.profile?.username || "";

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
        <div>
          <h2 style="margin:0 0 4px;font-size:20px;color:#0f2347;">✅ Verification Tick &amp; Username Controls</h2>
          <p style="margin:0;font-size:13px;color:#526584;">Current Username: <strong>@${escapeHTML(currentUsername || "pending")}</strong> ${renderVerificationTickHtml(currentBadge)}</p>
        </div>
      </div>

      ${isSuper ? `
        <div style="padding:14px;border-radius:14px;background:#fffbeb;border:1px solid #fde68a;margin-bottom:12px;">
          <strong style="color:#92400e;">👑 Super Admin Permanent Golden Verification Active</strong>
          <p style="margin:4px 0 10px;font-size:13px;color:#78350f;">Your Super Admin account permanently displays the Golden Verification Tick, and you can update your own username directly anytime.</p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            <input id="rkSuperOwnNewUsername" type="text" maxlength="30" value="${escapeHTML(currentUsername)}" placeholder="new_username" style="padding:10px 12px;border-radius:10px;border:1px solid #cbd7ee;max-width:240px;">
            <button id="rkSuperSaveOwnUsernameBtn" type="button" class="btn" style="padding:10px 16px;border-radius:10px;">Update My Username</button>
            <a href="phase5-admin.html#p5-requests" class="btn secondary" style="padding:10px 16px;border-radius:10px;">Manage User Requests ↗</a>
          </div>
          <p id="rkSuperOwnUsernameMsg" style="margin:8px 0 0;font-size:13px;font-weight:700;"></p>
        </div>
      ` : `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:16px;margin-top:12px;">
          <div style="padding:16px;border-radius:16px;background:#f8faff;border:1px solid #dbe6f8;">
            <h3 style="margin:0 0 6px;font-size:16px;color:#0f2347;">🔄 Request Username Change</h3>
            <p style="margin:0 0 10px;font-size:12.5px;color:#526584;">Your username is locked by default. Submit a request to Super Admin to change it.</p>
            <input id="rkReqNewUsername" type="text" maxlength="30" placeholder="Enter desired username (e.g. rahul_dev)" style="width:100%;padding:10px;border-radius:10px;border:1px solid #cbd7ee;margin-bottom:8px;">
            <input id="rkReqUsernameReason" type="text" maxlength="200" placeholder="Reason for change (optional)" style="width:100%;padding:10px;border-radius:10px;border:1px solid #cbd7ee;margin-bottom:10px;">
            <button id="rkSubmitUsernameReqBtn" type="button" class="btn" style="width:100%;">Send Username Request</button>
          </div>

          <div style="padding:16px;border-radius:16px;background:#f8faff;border:1px solid #dbe6f8;">
            <h3 style="margin:0 0 6px;font-size:16px;color:#0f2347;">☑️ Request Verification Tick</h3>
            <p style="margin:0 0 10px;font-size:12.5px;color:#526584;">Apply for a Blue, Black, or Green verification tick. Super Admin reviews &amp; approves requests.</p>
            <select id="rkReqBadgeColor" style="width:100%;padding:10px;border-radius:10px;border:1px solid #cbd7ee;margin-bottom:8px;">
              <option value="blue">🔵 Blue Verification Tick (Standard Verified)</option>
              <option value="black">⚫ Black Verification Tick (Official / Editorial)</option>
              <option value="green">🟢 Green Verification Tick (Trusted Creator)</option>
            </select>
            <input id="rkReqBadgeReason" type="text" maxlength="200" placeholder="Why should your account be verified?" style="width:100%;padding:10px;border-radius:10px;border:1px solid #cbd7ee;margin-bottom:10px;">
            <button id="rkSubmitBadgeReqBtn" type="button" class="btn" style="width:100%;">Send Verification Request</button>
          </div>
        </div>
        <p id="rkUserReqStatusMsg" style="margin:10px 0 0;font-size:13px;font-weight:700;"></p>
        <div id="rkMyRequestsHistory" style="margin-top:14px;"></div>
      `}
    `;

    mainEl.appendChild(card);
    const db = getClient();

    if (isSuper) {
      document.getElementById("rkSuperSaveOwnUsernameBtn")?.addEventListener("click", async () => {
        const nextU = (document.getElementById("rkSuperOwnNewUsername")?.value || "").trim().toLowerCase();
        const msg = document.getElementById("rkSuperOwnUsernameMsg");
        try {
          if (msg) { msg.style.color = "#1d4ed8"; msg.textContent = "Updating Super Admin username..."; }
          const { error } = await db.rpc("rkb_admin_update_username", {
            p_target_user_id: context.session.user.id,
            p_new_username: nextU
          });
          if (error) throw error;
          if (msg) { msg.style.color = "#15803d"; msg.textContent = `Username updated to @${nextU}!`; }
        } catch (e) {
          if (msg) { msg.style.color = "#dc2626"; msg.textContent = e.message || "Update failed."; }
        }
      });
      return;
    }

    const loadMyReqs = async () => {
      const box = document.getElementById("rkMyRequestsHistory");
      if (!box || !db) return;
      try {
        const { data } = await db.from("rkb_user_requests")
          .select("id,request_type,requested_value,status,admin_note,created_at")
          .eq("user_id", context.session.user.id)
          .order("created_at", { ascending: false })
          .limit(10);
        if (!data?.length) {
          box.innerHTML = '<p style="font-size:12.5px;color:#64748b;">No requests submitted yet.</p>';
          return;
        }
        box.innerHTML = `<h4 style="margin:0 0 8px;font-size:14px;color:#0f2347;">My Submitted Requests</h4>` + data.map(r => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-radius:10px;background:#fff;border:1px solid #e2e8f0;margin-bottom:6px;font-size:12.5px;">
            <span><strong>${r.request_type === "username_change" ? "Username → @" + escapeHTML(r.requested_value) : "Verification → " + escapeHTML(r.requested_value.toUpperCase()) + " Tick"}</strong></span>
            <span style="font-weight:800;text-transform:uppercase;color:${r.status === "approved" ? "#16a34a" : (r.status === "pending" ? "#d97706" : "#dc2626")};">${escapeHTML(r.status)}</span>
          </div>
        `).join("");
      } catch (_) {}
    };
    await loadMyReqs();

    document.getElementById("rkSubmitUsernameReqBtn")?.addEventListener("click", async () => {
      const desired = (document.getElementById("rkReqNewUsername")?.value || "").trim().toLowerCase();
      const reason = (document.getElementById("rkReqUsernameReason")?.value || "").trim();
      const st = document.getElementById("rkUserReqStatusMsg");
      if (!/^[a-z0-9_]{3,30}$/.test(desired)) {
        if (st) { st.style.color = "#dc2626"; st.textContent = "Username must be 3–30 lowercase letters, numbers, or underscores."; }
        return;
      }
      try {
        const { error } = await db.from("rkb_user_requests").insert({
          user_id: context.session.user.id,
          request_type: "username_change",
          requested_value: desired,
          reason
        });
        if (error) throw error;
        document.getElementById("rkReqNewUsername").value = "";
        document.getElementById("rkReqUsernameReason").value = "";
        if (st) { st.style.color = "#15803d"; st.textContent = "Username change request sent to Super Admin!"; }
        await loadMyReqs();
      } catch (e) {
        if (st) { st.style.color = "#dc2626"; st.textContent = e.message || "Request failed."; }
      }
    });

    document.getElementById("rkSubmitBadgeReqBtn")?.addEventListener("click", async () => {
      const color = document.getElementById("rkReqBadgeColor")?.value || "blue";
      const reason = (document.getElementById("rkReqBadgeReason")?.value || "").trim();
      const st = document.getElementById("rkUserReqStatusMsg");
      try {
        const { error } = await db.from("rkb_user_requests").insert({
          user_id: context.session.user.id,
          request_type: "verification_tick",
          requested_value: color,
          reason
        });
        if (error) throw error;
        document.getElementById("rkReqBadgeReason").value = "";
        if (st) { st.style.color = "#15803d"; st.textContent = `${color.toUpperCase()} verification tick request sent to Super Admin!`; }
        await loadMyReqs();
      } catch (e) {
        if (st) { st.style.color = "#dc2626"; st.textContent = e.message || "Request failed."; }
      }
    });
  }

  async function initializeHeader() {
    const mount = createHeader();
    setupMenu();
    setupHeaderTools();
    setupAuthActions();

    // 1. Instant non-blocking first paint so 3rd navigation bar & account controls never hang
    let cachedRole = "guest";
    try {
      const savedRole = localStorage.getItem("rkb_cached_header_role");
      if (savedRole && Object.prototype.hasOwnProperty.call(ROLE_NAMES, savedRole)) {
        cachedRole = savedRole;
      }
    } catch (_) {}

    renderNavigation(cachedRole);
    renderAuth({ role: "guest", session: null, profile: null });
    renderFooter(cachedRole);
    applyDisplayMode(getInitialDisplayMode());

    // Expose RK_HEADER immediately so page scripts can access it without waiting
    window.RK_HEADER = {
      role: cachedRole,
      getContext: () => activeHeaderContext,
      getSession: () => activeHeaderContext?.session || null,
      applySiteLogo: rawURL => applySiteLogoEverywhere(rawURL),
      applyHeaderAppearance: raw => applyHeaderAppearance(raw),
      getSiteName: () => currentSiteName,
      isRegistrationEnabled: () => publicRegistrationEnabled,
      setRunningMessages: raw => renderRunningMessages(raw),
      refreshRunningMessages: async () => {
        const db = getClient();
        if (!db) return false;
        return loadPublicRunningMessages(db);
      },
      refresh: async () => {
        const next = await getAuthContext();
        activeHeaderContext = next;
        window.RK_HEADER.role = next.role;
        renderNavigation(next.role);
        renderAuth(next);
        renderFooter(next.role);
        applyDisplayMode(getInitialDisplayMode());
        await Promise.allSettled([
          applySiteSettings(),
          loadHeaderNotifications(next)
        ]);
        return next.role;
      }
    };

    const authClient = getClient();
    if (authClient && !window.__rkHeaderAuthListener) {
      window.__rkHeaderAuthListener = true;
      authClient.auth.onAuthStateChange((_event, session) => {
        // Defer profile queries outside the auth callback to avoid lock contention.
        setTimeout(async () => {
          try {
            let next = { role: "guest", session: null, profile: null };
            if (session?.user) {
              document.querySelectorAll(".rk-live-ad-slot, #rkPopupAdOverlay").forEach(el => el.remove());
              next = await getAuthContext();
            }
            if (await enforceOptionalMfa(next)) return;
            activeHeaderContext = next;
            if (window.RK_HEADER) window.RK_HEADER.role = next.role;
            try {
              if (next.session?.user) localStorage.setItem("rkb_cached_header_role", next.role || "user");
              else localStorage.removeItem("rkb_cached_header_role");
            } catch (_) {}
            renderNavigation(next.role);
            renderAuth(next);
            renderFooter(next.role);
            await loadHeaderNotifications(next);
            subscribeHeaderNotifications(next);
          } catch (error) {
            console.warn("RK BlogSphere header session refresh failed:", error);
            activeHeaderContext = { role: "guest", session: null, profile: null };
            if (window.RK_HEADER) window.RK_HEADER.role = "guest";
            renderAuth(activeHeaderContext);
            renderNavigation("guest");
            await loadHeaderNotifications(activeHeaderContext);
            subscribeHeaderNotifications(activeHeaderContext);
          }
        }, 0);
      });
    }

    // 2. Background non-blocking session, profile, badges & site settings sync
    (async () => {
      let context = { role: "guest", session: null, profile: null };
      try {
        context = await Promise.race([
          getAuthContext(),
          new Promise(resolve => setTimeout(() => resolve({ role: "guest", session: null, profile: null }), 4500))
        ]);
      } catch (error) {
        console.warn("RK BlogSphere header account lookup:", error);
      }

      if (await enforceOptionalMfa(context)) return;
      activeHeaderContext = context;
      if (window.RK_HEADER) window.RK_HEADER.role = context.role;
      try {
        if (context.session?.user) localStorage.setItem("rkb_cached_header_role", context.role || "user");
        else localStorage.removeItem("rkb_cached_header_role");
      } catch (_) {}

      renderNavigation(context.role);
      renderAuth(context);
      renderFooter(context.role);
      mountUserAccountRequestStudio(context);
      lockUsernameFieldsOnPage();

      await Promise.allSettled([
        applySiteSettings(),
        loadHeaderNotifications(context)
      ]);
      subscribeHeaderNotifications(context);

      // Run role-based page access guard ONLY AFTER real auth context has resolved!
      const pageName = currentPage();
      const allowedRoles = PAGE_ACCESS[pageName];
      if (pageName !== "dashboard.html" && allowedRoles && !allowedRoles.includes(context.role)) {
        location.replace(pageName === "gallery.html" ? "dashboard.html" : "index.html");
      }
    })();
    return mount;
  }


  // Load 4-digit MPIN App Lock & Sensitive Action Guard across all pages
  if (!window.__rkMpinLoaderAttached && !document.querySelector('script[src^="mpin-guard.js"]')) {
    window.__rkMpinLoaderAttached = true;
    const mpinScript = document.createElement("script");
    mpinScript.src = "mpin-guard.js?v=20261213-mpin-v1";
    mpinScript.defer = true;
    document.head.appendChild(mpinScript);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeHeader);
  } else {
    initializeHeader();
  }
})();
