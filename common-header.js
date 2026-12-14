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
    ["Gallery", "gallery.html", ["super_admin"]],
    ["Write Article", "write.html", ["contributor", "author", "editor", "admin", "super_admin"]],
    // Every authenticated role has a dashboard. The dashboard renders a role-specific
    // workspace; writing, moderation and administration tools remain separately gated.
    ["Dashboard", "dashboard.html", ["user", "contributor", "author", "editor", "admin", "super_admin"]],
    ["Article Moderation", "moderation.html", ["editor", "admin", "super_admin"]],
    ["Super Admin", "phase5-admin.html", ["super_admin"]],
    ["Analytics", "phase6-analytics.html", ["admin", "super_admin"]],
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
    "gallery.html": ["super_admin"],
    "phase5-admin.html": ["super_admin"],
    "phase5-users.html": ["super_admin"],
    "phase6-analytics.html": ["super_admin"],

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
      const result = await db
        .from("profiles")
        .select("role,full_name,username,avatar_url,is_active")
        .eq("id", session.user.id)
        .maybeSingle();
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
    if (!document.getElementById("rkNativeHeaderStyles")) {
      const headerStyles = document.createElement("link");
      headerStyles.id = "rkNativeHeaderStyles";
      headerStyles.rel = "stylesheet";
      headerStyles.href = "rk-header-native.css?v=20261212-header-3d-design-v2";
      document.head.appendChild(headerStyles);
    }
    if (!document.getElementById("rkHomeRedesignStyles")) {
      const designLink = document.createElement("link");
      designLink.id = "rkHomeRedesignStyles";
      designLink.rel = "stylesheet";
      designLink.href = "home-redesign.css";
      document.head.appendChild(designLink);
    }
    // Do not paint an old cached logo before the authoritative public setting loads.
    lockUsernameFieldsOnPage();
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
    const initials = String(fullName).trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase() || "U";
    const avatar = profile.avatar_url
      ? `<img class="rk-profile-avatar" src="${escapeHTML(profile.avatar_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
      : `<span class="rk-profile-avatar rk-avatar-fallback" aria-hidden="true">${escapeHTML(initials)}</span>`;
    area.dataset.authState = "signed-in";
    area.innerHTML = `
      <span class="rk-signed-in-label">${escapeHTML(ROLE_NAMES[context.role] || "Member")}</span>
      <span class="rk-account-name">${escapeHTML(fullName)}${getVerifiedTickHtml(context.role, profile)}</span>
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

  async function invokeSiteTranslation(texts, targetLanguage) {
    const client = getClient();
    if (!client?.functions?.invoke) throw new Error("Supabase is not connected. Check config.js and the Supabase client script.");
    const { data, error } = await client.functions.invoke("rk-translate-site", {
      body: { targetLanguage, texts }
    });
    if (error) throw new Error(await describeTranslationRequestError(error));
    if (!Array.isArray(data?.translations) || data.translations.length !== texts.length) {
      throw new Error(data?.error || "Translation service returned an incomplete result. Check the Supabase Edge Function response.");
    }
    return data.translations.map(item => String(item?.translatedText ?? item ?? ""));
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

  // Supabase may return this setting as a text value or as a JSONB string.
  // Normalize both shapes so the public logo always resolves to a usable URL.
  function normalizeSiteLogoURL(value) {
    if (value && typeof value === "object") {
      value = value.site_logo_url ?? value.value ?? "";
    }
    let logoURL = settingValue(value).trim();
    if (logoURL.startsWith('"') && logoURL.endsWith('"')) {
      try { logoURL = JSON.parse(logoURL); } catch (_) {}
    }
    return /^https:\/\/[^\s]+$/i.test(String(logoURL || "")) ? String(logoURL).trim() : "";
  }

  let siteLogoObserver = null;
  let currentSiteLogoURL = "";

  // All website-owned logo placements should use one shared marker/selector.
  // The ID/class selectors also cover legacy page-specific logos and sidebar logos.
  const SITE_LOGO_SELECTOR = [
    'img[data-rk-site-logo="true"]',
    'img.rk-site-logo', 'img.rk-header-logo-img', 'img.rk-footer-logo',
    'img.rkb-logo-image', 'img.rk-home-brand-logo',
    '.rkb-home-brandline img', '.rk-footer-brand-link img',
    '.rk-sidebar-brand img', '.rk-sidebar-logo img', '.sidebar-brand img',
    '.sidebar-logo img', '.mobile-brand img', '.mobile-logo img',
    '.site-logo img', '.website-logo img', '.brand-logo img',
    'img[id*="logo" i]', 'img[class*="logo" i]',
    'img[src*="rk-blogspheere-logo.png"]',
    'img[src*="rk-blogsphere-header-logo.png"]'
  ].join(",");

  function isSiteLogoImage(img) {
    if (!(img instanceof HTMLImageElement)) return false;
    if (img.dataset.rkSiteLogo === "true") return true;
    if (img.matches(SITE_LOGO_SELECTOR)) return true;
    const src = (img.getAttribute("src") || img.getAttribute("data-src") || "")
      .split("?")[0].toLowerCase();
    return /(?:^|\/)(?:rk-(?:blogspheere-logo|blogsphere-header-logo))\.png$/.test(src);
  }

  // This helper was missing in the earlier patch. Its absence threw a
  // ReferenceError and stopped propagation to the header, footer and side logos.
  function applySiteLogoToImage(img, logoURL) {
    if (!(img instanceof HTMLImageElement) || !logoURL) return;
    img.dataset.rkSiteLogo = "true";
    const currentSrc = img.getAttribute("src") || "";
    if (currentSrc !== logoURL) img.setAttribute("src", logoURL);

    // Prevent responsive/lazy-load attributes from restoring the old logo later.
    img.removeAttribute("srcset");
    img.removeAttribute("data-src");
    img.removeAttribute("data-lazy-src");
    img.removeAttribute("data-original");
    if (img.loading === "lazy") img.loading = "eager";

    // A <picture> source can override img.src, so clear it for this marked logo.
    const picture = img.closest("picture");
    if (picture) picture.querySelectorAll("source[srcset]").forEach(source => source.removeAttribute("srcset"));
  }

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
    const logoURL = normalizeSiteLogoURL(rawURL);
    if (!logoURL) return false;
    currentSiteLogoURL = logoURL;
    window.RK_SITE_LOGO_URL = logoURL;
    try { localStorage.setItem("rkb_site_logo_url", logoURL); } catch (_) {}

    // Update header, footer, sidebar, mobile and other explicitly marked logos.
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

    // Some pages render side/footer branding after the shared header starts.
    // Watch for inserted logos and for scripts trying to restore an old src/srcset.
    if (!siteLogoObserver && document.body && "MutationObserver" in window) {
      siteLogoObserver = new MutationObserver(records => {
        for (const record of records) {
          if (record.type === "attributes") {
            const target = record.target;
            if (target instanceof HTMLImageElement && isSiteLogoImage(target)) {
              applySiteLogoToImage(target, currentSiteLogoURL);
            }
            continue;
          }
          for (const node of record.addedNodes) {
            if (node instanceof Element) scanSiteLogoNodes(node, currentSiteLogoURL);
          }
        }
      });
      siteLogoObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["src", "srcset", "data-src", "data-lazy-src", "data-original"]
      });
    }
    return true;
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
    // Preferred path: a narrowly-scoped SECURITY DEFINER RPC that exposes only
    // the current logo URL to visitors (not the complete site_settings table).
    try {
      const { data, error } = await db.rpc("get_public_site_logo");
      if (error) throw error;
      const logoURL = normalizeSiteLogoURL(data);
      if (logoURL) {
        applySiteLogoEverywhere(logoURL);
        return true;
      }
      // RPC worked and confirms there is no currently saved logo. Clear stale
      // local cache instead of showing an old logo after refresh.
      try { localStorage.removeItem("rkb_site_logo_url"); } catch (_) {}
      currentSiteLogoURL = "";
      window.RK_SITE_LOGO_URL = "";
      return false;
    } catch (error) {
      console.warn("RK BlogSphere public logo RPC unavailable; trying the single-setting fallback:", error);
    }

    // Compatibility fallback for deployments where anon SELECT on this one
    // setting is permitted. Never request the full site_settings table here.
    try {
      const { data, error } = await db.from("site_settings")
        .select("value")
        .eq("key", "site_logo_url")
        .maybeSingle();
      if (error) throw error;
      const logoURL = normalizeSiteLogoURL(data?.value);
      if (logoURL) {
        applySiteLogoEverywhere(logoURL);
        return true;
      }
      try { localStorage.removeItem("rkb_site_logo_url"); } catch (_) {}
      currentSiteLogoURL = "";
      window.RK_SITE_LOGO_URL = "";
      return false;
    } catch (error) {
      console.warn("RK BlogSphere single-setting logo lookup unavailable; using this browser's cached logo:", error);
    }

    // Use cache only when the remote source is unavailable (for example offline).
    try {
      const cachedLogo = normalizeSiteLogoURL(localStorage.getItem("rkb_site_logo_url"));
      if (cachedLogo) return applySiteLogoEverywhere(cachedLogo);
    } catch (_) {}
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


  async function applyPublishedWebsiteManagementConfig(db) {
    try {
      const { data, error } = await db.rpc("get_public_website_management_config");
      if (error || !data || typeof data !== "object") return;
      const cfg = data;
      const title = String(cfg.seo_title || cfg.site_name || "").trim();
      const description = String(cfg.seo_description || cfg.site_description || "").trim();
      if (title) document.title = title;
      if (description) {
        let meta = document.querySelector('meta[name="description"]');
        if (!meta) { meta = document.createElement("meta"); meta.name = "description"; document.head.appendChild(meta); }
        meta.content = description;
      }
      const nav = document.getElementById("rkNavigation");
      if (nav && Array.isArray(cfg.menu_items)) {
        nav.querySelectorAll("[data-rk-custom-menu]").forEach(node => node.remove());
        cfg.menu_items.forEach(item => {
          const label = String(item?.label || "").trim();
          const href = String(item?.url || "").trim();
          if (!label || !href) return;
          let safe = false;
          try { const url = new URL(href, location.href); safe = url.protocol === "https:" || url.origin === location.origin; } catch (_) {}
          if (!safe) return;
          const a = document.createElement("a"); a.className = "rk-nav-link"; a.textContent = label; a.href = href; a.dataset.rkCustomMenu = "true";
          if (/^https:\/\//i.test(href) && new URL(href).origin !== location.origin) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
          nav.appendChild(a);
        });
      }
      const homeFile = currentPage();
      if (homeFile === "index.html" && Array.isArray(cfg.homepage_sections) && cfg.homepage_sections.length) {
        let root = document.getElementById("rkManagedHomepageSections");
        if (root) root.remove();
        root = document.createElement("div"); root.id = "rkManagedHomepageSections"; root.className = "rk-managed-homepage-sections";
        cfg.homepage_sections.forEach(item => {
          if (!item?.title || !item?.content) return;
          const section = document.createElement("section");
          section.style.cssText = "max-width:1100px;margin:18px auto;padding:22px;border-radius:18px;background:#fff;color:#172033;box-shadow:0 10px 28px rgba(15,35,71,.08)";
          const h = document.createElement("h2"); h.textContent = item.title;
          const p = document.createElement("p"); p.textContent = item.content; p.style.whiteSpace = "pre-wrap";
          section.append(h,p);
          if (item.button_label && item.url) {
            try { const u = new URL(item.url, location.href); if (u.protocol === "https:" || u.origin === location.origin) { const a=document.createElement("a");a.textContent=item.button_label;a.href=item.url;a.style.cssText="display:inline-block;margin-top:8px;padding:9px 14px;border-radius:9px;background:"+(cfg.primary_color||"#1d4ed8")+";color:white;text-decoration:none";if(u.origin!==location.origin){a.target="_blank";a.rel="noopener noreferrer";}section.appendChild(a); } } catch (_) {}
          }
          root.appendChild(section);
        });
        const header = document.getElementById("siteHeader");
        if (header && root.childElementCount) header.insertAdjacentElement("afterend", root);
      }
    } catch (error) {
      console.warn("RK BlogSphere published Website Management settings could not be applied:", error);
    }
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
      "site_name", "ui_theme", "login_ui_theme", "header_color", "footer_color",
      "text_color", "background_color", "primary_color", "public_links", "header_appearance",
      "footer_blocks", "footer_layout_style", "home_poster_design", "global_2fa_enabled", "global_mpin_enabled", "site_ads", "tick_settings", "maintenance_mode"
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
    // The logo is loaded once through loadPublicSiteLogo() above. Do not
    // overwrite that authoritative value with a parallel settings/cache read.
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
    if (settings.tick_settings) {
      let ts = settings.tick_settings;
      if (typeof ts === "string") { try { ts = JSON.parse(ts); } catch { ts = null; } }
      if (ts && typeof ts === "object") {
        window.RK_TICK_CONFIG = {
          enabled: ts.enabled !== false,
          autoTeam: ts.autoTeam !== false,
          defaultStyle: ts.defaultStyle || "blue_scallop",
          userMap: (ts.userMap && typeof ts.userMap === "object") ? ts.userMap : {}
        };
        renderAuth(activeHeaderContext);
      }
    }
    await applyPublishedWebsiteManagementConfig(db);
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



  // RK BlogSphere Animated Verified Tick Logo Library
  const RK_TICK_STYLES = {
    gold: {
      id: "gold",
      label: "Gold Badge (Super Admin)",
      html: `<span class="rk-tick-badge rk-tick-anim-gold" title="Permanent Super Admin Gold Tick" aria-label="Permanent Super Admin Gold Tick"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true"><path d="M12 1.8L14.7 3.9L18.1 3.7L19.4 6.9L22.2 8.9L21.2 12.2L22.2 15.5L19.4 17.5L18.1 20.7L14.7 20.5L12 22.6L9.3 20.5L5.9 20.7L4.6 17.5L1.8 15.5L2.8 12.2L1.8 8.9L4.6 6.9L5.9 3.7L9.3 3.9L12 1.8Z" fill="url(#rkTickGoldG)" stroke="#92400e" stroke-width="1.2"/><circle cx="12" cy="12.2" r="6.4" fill="#ffffff" fill-opacity="0.22"/><path d="M8.2 12.3L10.8 14.9L16.1 9.5" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><defs><linearGradient id="rkTickGoldG" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#fef08a"/><stop offset="50%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs></svg></span>`
    },
    blue_scallop: {
      id: "blue_scallop",
      label: "Blue Scallop Tick",
      html: `<span class="rk-tick-badge rk-tick-anim-pulse" title="Blue Scallop Verified" aria-label="Blue Scallop Verified"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="M12 1.8L14.7 3.9L18.1 3.7L19.4 6.9L22.2 8.9L21.2 12.2L22.2 15.5L19.4 17.5L18.1 20.7L14.7 20.5L12 22.6L9.3 20.5L5.9 20.7L4.6 17.5L1.8 15.5L2.8 12.2L1.8 8.9L4.6 6.9L5.9 3.7L9.3 3.9L12 1.8Z" fill="#1d9bf0" stroke="#0369a1" stroke-width="1.1"/><path d="M8.1 12.3L10.7 14.9L16.2 9.4" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`
    },
    emerald_scallop: {
      id: "emerald_scallop",
      label: "Green Scallop Tick",
      html: `<span class="rk-tick-badge rk-tick-anim-float" title="Green Scallop Verified" aria-label="Green Scallop Verified"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="M12 1.8L14.7 3.9L18.1 3.7L19.4 6.9L22.2 8.9L21.2 12.2L22.2 15.5L19.4 17.5L18.1 20.7L14.7 20.5L12 22.6L9.3 20.5L5.9 20.7L4.6 17.5L1.8 15.5L2.8 12.2L1.8 8.9L4.6 6.9L5.9 3.7L9.3 3.9L12 1.8Z" fill="#10b981" stroke="#047857" stroke-width="1.1"/><path d="M8.1 12.3L10.7 14.9L16.2 9.4" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`
    },
    royal_gradient: {
      id: "royal_gradient",
      label: "Royal Blue Gradient Tick",
      html: `<span class="rk-tick-badge rk-tick-anim-spin-glow" title="Royal Gradient Verified" aria-label="Royal Gradient Verified"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="M12 1.8L14.7 3.9L18.1 3.7L19.4 6.9L22.2 8.9L21.2 12.2L22.2 15.5L19.4 17.5L18.1 20.7L14.7 20.5L12 22.6L9.3 20.5L5.9 20.7L4.6 17.5L1.8 15.5L2.8 12.2L1.8 8.9L4.6 6.9L5.9 3.7L9.3 3.9L12 1.8Z" fill="url(#rkTickRoyalG)" stroke="#1e40af" stroke-width="1.1"/><path d="M8.1 12.3L10.7 14.9L16.2 9.4" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><defs><linearGradient id="rkTickRoyalG" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#2563eb"/></linearGradient></defs></svg></span>`
    },
    crimson_badge: {
      id: "crimson_badge",
      label: "Crimson Pro Tick",
      html: `<span class="rk-tick-badge rk-tick-anim-pulse" title="Crimson Pro Verified" aria-label="Crimson Pro Verified"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="M12 1.8L14.7 3.9L18.1 3.7L19.4 6.9L22.2 8.9L21.2 12.2L22.2 15.5L19.4 17.5L18.1 20.7L14.7 20.5L12 22.6L9.3 20.5L5.9 20.7L4.6 17.5L1.8 15.5L2.8 12.2L1.8 8.9L4.6 6.9L5.9 3.7L9.3 3.9L12 1.8Z" fill="#e11d48" stroke="#9f1239" stroke-width="1.1"/><path d="M8.1 12.3L10.7 14.9L16.2 9.4" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`
    },
    violet_star: {
      id: "violet_star",
      label: "Violet Creator Tick",
      html: `<span class="rk-tick-badge rk-tick-anim-float" title="Violet Creator Verified" aria-label="Violet Creator Verified"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="M12 1.8L14.7 3.9L18.1 3.7L19.4 6.9L22.2 8.9L21.2 12.2L22.2 15.5L19.4 17.5L18.1 20.7L14.7 20.5L12 22.6L9.3 20.5L5.9 20.7L4.6 17.5L1.8 15.5L2.8 12.2L1.8 8.9L4.6 6.9L5.9 3.7L9.3 3.9L12 1.8Z" fill="#7c3aed" stroke="#5b21b6" stroke-width="1.1"/><path d="M8.1 12.3L10.7 14.9L16.2 9.4" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`
    }
  };

  function getTickLogoHtml(styleKey, role = "", profile = {}) {
    const cleanRole = String(role || profile?.role || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (cleanRole === "super_admin" || cleanRole === "superadmin") {
      return RK_TICK_STYLES.gold.html;
    }
    const key = String(styleKey || "").trim();
    if (key && RK_TICK_STYLES[key]) return RK_TICK_STYLES[key].html;
    return RK_TICK_STYLES.blue_scallop.html;
  }

  function getVerifiedTickHtml(role, profile = {}) {
    const cleanRole = String(role || profile?.role || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    // Super Admin ALWAYS has a permanent gold tick (cannot be disabled)
    if (cleanRole === "super_admin" || cleanRole === "superadmin") {
      return RK_TICK_STYLES.gold.html;
    }
    const cfg = window.RK_TICK_CONFIG || { enabled: true, autoTeam: true, defaultStyle: "blue_scallop", userMap: {} };
    if (cfg.enabled === false) return "";

    const uid = String(profile?.id || profile?.user_id || "");
    if (uid && Object.prototype.hasOwnProperty.call(cfg.userMap || {}, uid)) {
      const val = cfg.userMap[uid];
      if (!val) return "";
      const chosenStyle = (typeof val === "string" && RK_TICK_STYLES[val]) ? val : (cfg.defaultStyle || "blue_scallop");
      return getTickLogoHtml(chosenStyle, cleanRole, profile);
    }

    const isExplicitlyVerified = Boolean(
      profile?.is_verified === true ||
      profile?.verified_tick === true ||
      (cfg.autoTeam !== false && ["admin", "editor", "author", "contributor"].includes(cleanRole))
    );
    return isExplicitlyVerified ? getTickLogoHtml(cfg.defaultStyle || "blue_scallop", cleanRole, profile) : "";
  }

  function injectVerifiedTickStyles() {
    if (document.getElementById("rkVerifiedTickCss")) return;
    const st = document.createElement("style");
    st.id = "rkVerifiedTickCss";
    st.textContent = `
      .rk-tick-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        vertical-align: middle;
        margin-left: 5px;
        flex-shrink: 0;
      }
      .rk-tick-anim-gold svg {
        filter: drop-shadow(0 0 7px rgba(245, 158, 11, 0.85));
        animation: rkTickPopPulse 2.2s ease-in-out infinite;
      }
      .rk-tick-anim-pulse svg {
        filter: drop-shadow(0 0 6px rgba(29, 155, 240, 0.65));
        animation: rkTickBeat 2.4s ease-in-out infinite;
      }
      .rk-tick-anim-float svg {
        filter: drop-shadow(0 0 6px rgba(16, 185, 129, 0.65));
        animation: rkTickFloatTilt 2.8s ease-in-out infinite;
      }
      .rk-tick-anim-spin-glow svg {
        filter: drop-shadow(0 0 7px rgba(37, 99, 235, 0.72));
        animation: rkTickWobble 3s ease-in-out infinite;
      }
      @keyframes rkTickPopPulse {
        0%, 100% { transform: scale(1) rotate(0deg); }
        50% { transform: scale(1.14) rotate(4deg); }
      }
      @keyframes rkTickBeat {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.12); }
      }
      @keyframes rkTickFloatTilt {
        0%, 100% { transform: translateY(0px) rotate(0deg); }
        50% { transform: translateY(-2px) rotate(-5deg); }
      }
      @keyframes rkTickWobble {
        0%, 100% { transform: scale(1) rotate(0deg); }
        33% { transform: scale(1.08) rotate(-4deg); }
        66% { transform: scale(1.08) rotate(4deg); }
      }
    `;
    document.head.appendChild(st);
  }

  window.RK_VERIFIED_TICK = {
    styles: RK_TICK_STYLES,
    goldHtml: RK_TICK_STYLES.gold.html,
    verifiedHtml: RK_TICK_STYLES.blue_scallop.html,
    getBadgeHtml: getVerifiedTickHtml,
    getTickLogoHtml
  };


  // RK BlogSphere Website Maintenance Mode Controller
  const DEFAULT_MAINTENANCE_CFG = {
    enabled: false,
    title: "Website Under Scheduled Maintenance",
    message: "We are upgrading RK BlogSphere to deliver a faster and smoother experience. Please check back shortly.",
    estimatedReturn: "",
    allowSuperAdminBypass: true
  };

  window.RK_MAINTENANCE_CFG = { ...DEFAULT_MAINTENANCE_CFG };

  function renderMaintenanceOverlay(context = {}) {
    const cfg = window.RK_MAINTENANCE_CFG || DEFAULT_MAINTENANCE_CFG;
    const isSA = String(context?.role || "").trim().toLowerCase() === "super_admin";
    let overlay = document.getElementById("rkMaintenanceOverlay");
    let saBanner = document.getElementById("rkMaintenanceSaBanner");

    if (!cfg.enabled) {
      if (overlay) overlay.remove();
      if (saBanner) saBanner.remove();
      document.body.classList.remove("rk-maintenance-locked");
      return;
    }

    if (isSA && cfg.allowSuperAdminBypass !== false) {
      if (overlay) overlay.remove();
      document.body.classList.remove("rk-maintenance-locked");
      if (!saBanner) {
        saBanner = document.createElement("div");
        saBanner.id = "rkMaintenanceSaBanner";
        saBanner.style.cssText = "position:fixed;bottom:14px;right:14px;z-index:999990;background:linear-gradient(135deg,#92400e,#d97706);color:#fff;padding:10px 14px;border-radius:12px;font-weight:800;font-size:12.5px;box-shadow:0 10px 26px rgba(0,0,0,0.28);display:flex;align-items:center;gap:10px;";
        saBanner.innerHTML = '<span>🛠 Website Maintenance ON (Super Admin Bypass Active)</span><a href="phase5-admin.html#p5-maintenance" style="color:#fef08a;text-decoration:underline;">Manage</a>';
        document.body.appendChild(saBanner);
      }
      return;
    }

    if (saBanner) saBanner.remove();
    document.body.classList.add("rk-maintenance-locked");

    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "rkMaintenanceOverlay";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      document.body.appendChild(overlay);
    }

    const safeTitle = escapeHTML(cfg.title || DEFAULT_MAINTENANCE_CFG.title);
    const safeMsg = escapeHTML(cfg.message || DEFAULT_MAINTENANCE_CFG.message);
    const safeEta = cfg.estimatedReturn ? `<p style="margin:10px 0 0;font-size:13px;font-weight:700;color:#93c5fd;">⏱ Expected Return: ${escapeHTML(cfg.estimatedReturn)}</p>` : "";

    overlay.style.cssText = "position:fixed;inset:0;z-index:999995;background:linear-gradient(145deg,#071126 0%,#0f1e3d 55%,#1e1b4b 100%);color:#f8fafc;display:flex;align-items:center;justify-content:center;padding:20px;text-align:center;";
    overlay.innerHTML = `
      <div style="max-width:540px;width:100%;background:rgba(15,23,42,0.86);border:1.5px solid rgba(129,140,248,0.35);border-radius:24px;padding:30px 24px;box-shadow:0 28px 70px rgba(0,0,0,0.55);">
        <div style="font-size:44px;line-height:1;margin-bottom:12px;">🛠️</div>
        <div style="font-size:11px;letter-spacing:1.6px;text-transform:uppercase;font-weight:800;color:#60a5fa;margin-bottom:8px;">RK BLOGSPHERE MAINTENANCE</div>
        <h1 style="margin:0 0 10px;font-size:26px;color:#ffffff;">${safeTitle}</h1>
        <p style="margin:0;font-size:15px;line-height:1.65;color:#cbd5e1;">${safeMsg}</p>
        ${safeEta}
        <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:22px;">
          <button type="button" id="rkMaintRefreshBtn" style="padding:10px 18px;border-radius:12px;border:0;background:#2563eb;color:#fff;font-weight:800;cursor:pointer;">↻ Check Again</button>
          <a href="login.html" style="padding:10px 18px;border-radius:12px;border:1px solid rgba(255,255,255,0.25);background:rgba(255,255,255,0.08);color:#fff;font-weight:800;text-decoration:none;">Admin Sign In</a>
        </div>
      </div>
    `;

    const refBtn = document.getElementById("rkMaintRefreshBtn");
    if (refBtn && !refBtn.dataset.bound) {
      refBtn.dataset.bound = "true";
      refBtn.addEventListener("click", () => location.reload());
    }
  }

  window.RK_MAINTENANCE = {
    apply: (cfg, ctx) => {
      let parsed = cfg;
      if (typeof parsed === "string") { try { parsed = JSON.parse(parsed); } catch { parsed = null; } }
      window.RK_MAINTENANCE_CFG = {
        ...DEFAULT_MAINTENANCE_CFG,
        ...(parsed && typeof parsed === "object" ? parsed : {}),
        enabled: Boolean(parsed?.enabled)
      };
      renderMaintenanceOverlay(ctx || activeHeaderContext);
    }
  };

  async function initializeHeader() {
    injectVerifiedTickStyles();
    const mount = createHeader();
    setupMenu();
    setupHeaderTools();
    setupAuthActions();

    let context = { role: "guest", session: null, profile: null };
    try {
      context = await getAuthContext();
    } catch (error) {
      console.warn("RK BlogSphere header account lookup:", error);
    }

    if (await enforceOptionalMfa(context)) return;
    activeHeaderContext = context;
    renderNavigation(context.role);
    renderAuth(context);
    if (window.RK_MAINTENANCE) {
      window.RK_MAINTENANCE.apply(
        Object.prototype.hasOwnProperty.call(settings, "maintenance_mode") ? settings.maintenance_mode : DEFAULT_MAINTENANCE_CFG,
        context
      );
    }
    renderFooter(context.role);
    // The logo is applied by applySiteSettings() from the current server setting.
    applyDisplayMode(getInitialDisplayMode());
    await Promise.allSettled([
      applySiteSettings(),
      loadHeaderNotifications(context)
    ]);
    subscribeHeaderNotifications(context);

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
            renderNavigation(next.role);
            renderAuth(next);
            await loadHeaderNotifications(next);
            subscribeHeaderNotifications(next);
          } catch (error) {
            console.warn("RK BlogSphere header session refresh failed:", error);
            activeHeaderContext = { role: "guest", session: null, profile: null };
            renderAuth(activeHeaderContext);
            renderNavigation("guest");
            await loadHeaderNotifications(activeHeaderContext);
            subscribeHeaderNotifications(activeHeaderContext);
          }
        }, 0);
      });
    }

    const pageName = currentPage();
    const allowedRoles = PAGE_ACCESS[pageName];
    // Dashboard is intentionally exempt from the header's early role redirect.
    // app.js waits for the shared Supabase session, then renders a role-specific
    // dashboard or a sign-in prompt. This prevents false guest redirects.
    if (pageName !== "dashboard.html" && allowedRoles && !allowedRoles.includes(context.role)) {
      location.replace(pageName === "gallery.html" ? "dashboard.html" : "index.html");
      return;
    }

    window.RK_APPLY_SITE_LOGO = applySiteLogoEverywhere;
    window.RK_HEADER = {
      role: context.role,
      // Expose the exact auth context already verified by the shared header.
      // Dashboard and other modules can reuse this instead of creating a second
      // independent auth lookup during page startup.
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
