/* RK BlogSphere - Shared iOS / Origin-inspired header
   Header 1: large site logo + one account control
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
    ["Write Article", "write.html", ["contributor", "author", "editor", "admin", "super_admin"]],
    // Every authenticated role has a dashboard. The dashboard renders a role-specific
    // workspace; writing, moderation and administration tools remain separately gated.
    ["Dashboard", "dashboard.html", ["user", "contributor", "author", "editor", "admin", "super_admin"]],
    ["Article Moderation", "dashboard.html#moderation", ["editor", "admin", "super_admin"]],
    ["Super Admin", "phase5-admin.html", ["super_admin"]],
    ["User Management", "phase5-users.html", ["super_admin"]],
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
    "phase5-admin.html": ["super_admin"],
    "phase5-users.html": ["super_admin"],
    "phase6-analytics.html": ["super_admin"],
    "gallery.html": ["super_admin"]
  };

  const DEFAULT_LOGO = "rk-blogsphere-header-logo.png";
  const DEFAULT_FOOTER_LOGO = "rk-blogspheere-logo.png";
  const MODE_STORAGE_KEY = "rkb_ui_mode";

  let activeHeaderContext = { role: "guest", session: null, profile: null };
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
      <header class="rk-top-header" aria-label="Website brand and account controls">
        <div class="rk-top-inner">
          <a class="rk-brand" href="index.html" aria-label="RK BlogSphere home">
            <img id="rkHeaderLogo" class="rk-header-logo-img" src="${DEFAULT_LOGO}" alt="RK BlogSphere logo" style="background:#fff!important;padding:6px;border:1px solid rgba(255,255,255,.95);border-radius:12px;box-shadow:0 3px 12px rgba(0,0,0,.16);box-sizing:border-box">
            <span class="rk-brand-copy">
              <strong class="rk-brand-name">RK BlogSphere</strong>
              <span class="rk-brand-tagline">Read <i>•</i> Learn <i>•</i> Grow</span>
            </span>
          </a>
          <div class="rk-account-tools" aria-label="Website tools and account">
            <button id="rkModeToggle" class="rk-header-tool rk-mode-toggle" type="button" data-rk-mode-toggle aria-label="Switch to dark mode" aria-pressed="false" title="Switch display mode">
              <span class="rk-tool-icon" aria-hidden="true">☾</span><span class="rk-tool-label">Dark</span>
            </button>
            <div id="rkNotificationWrap" class="rk-notification-wrap">
              <button id="rkNotificationToggle" class="rk-header-tool rk-notification-toggle" type="button" data-rk-notification-toggle aria-expanded="false" aria-controls="rkNotificationPanel" aria-label="Notifications">
                <span class="rk-tool-icon" aria-hidden="true">🔔</span><span class="rk-tool-label">Updates</span>
                <span id="rkNotificationCount" class="rk-notification-count" hidden>0</span>
              </button>
              <section id="rkNotificationPanel" class="rk-notification-panel" aria-label="Website notifications" hidden>
                <div class="rk-notification-panel-head"><strong>Notifications</strong><span>Website updates</span></div>
                <div id="rkNotificationList" class="rk-notification-list"><p class="rk-notification-empty">Loading notifications…</p></div>
              </section>
            </div>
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
    `;
    document.body.prepend(mount);
    renderRunningMessages(DEFAULT_RUNNING_MESSAGES);
    if (!document.getElementById("rkIOSOriginStyles")) {
      const themeLink = document.createElement("link");
      themeLink.id = "rkIOSOriginStyles";
      themeLink.rel = "stylesheet";
      themeLink.href = "ios-origin.css";
      document.head.appendChild(themeLink);
    }
    if (!document.getElementById("rkHomeRedesignStyles")) {
      const designLink = document.createElement("link");
      designLink.id = "rkHomeRedesignStyles";
      designLink.rel = "stylesheet";
      designLink.href = "home-redesign.css";
      document.head.appendChild(designLink);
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

    if (!context.session?.user) {
      area.dataset.authState = "guest";
      area.innerHTML = `
        <button class="rk-auth-btn rk-auth-combined" type="button" data-action="login">Sign In / Sign Up</button>
      `;
      return;
    }

    const profile = context.profile || {};
    const fullName = profile.full_name || profile.username || context.session.user.email || "Member";
    const initials = String(fullName).trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase() || "U";
    const avatar = profile.avatar_url
      ? `<img class="rk-profile-avatar" src="${escapeHTML(profile.avatar_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
      : `<span class="rk-profile-avatar rk-avatar-fallback" aria-hidden="true">${escapeHTML(initials)}</span>`;
    area.dataset.authState = "signed-in";
    area.innerHTML = `
      <span class="rk-signed-in-label">${escapeHTML(ROLE_NAMES[context.role] || "Member")}</span>
      <span class="rk-account-name">${escapeHTML(fullName)}</span>
      <a class="rk-profile-btn" href="phase4-account.html" aria-label="Open ${escapeHTML(fullName)} account" title="My Account">${avatar}</a>
      <button class="rk-auth-btn rk-logout-btn" type="button" data-action="logout">Log Out</button>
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

  function setupHeaderTools() {
    applyDisplayMode(getInitialDisplayMode());

    document.addEventListener("click", async event => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;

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

  async function applySiteSettings() {
    const db = getClient();
    if (!db) {
      renderRunningMessages(DEFAULT_RUNNING_MESSAGES);
      return;
    }

    // Run independent public RPCs and the small settings query concurrently.
    // The previous sequential flow added multiple network round-trips to every page load.
    const settingsKeys = [
      "site_name", "site_logo_url", "ui_theme", "header_color", "footer_color",
      "text_color", "background_color", "primary_color", "public_links"
    ];
    const results = await Promise.allSettled([
      loadPublicRunningMessages(db),
      loadPublicSiteLogo(db),
      db.from("site_settings").select("key,value").in("key", settingsKeys)
    ]);

    const settingsResult = results[2];
    if (settingsResult.status !== "fulfilled" || settingsResult.value?.error) {
      const error = settingsResult.status === "rejected"
        ? settingsResult.reason
        : settingsResult.value?.error;
      console.warn("RK BlogSphere public site settings unavailable:", error);
      return;
    }

    const settings = {};
    (settingsResult.value.data || []).forEach(row => { settings[row.key] = row.value; });

    const logo = document.getElementById("rkHeaderLogo");
    const footerLogo = document.querySelector(".rk-footer-logo");
    const brandName = document.querySelector(".rk-brand-name");
    const footerBrandName = document.querySelector(".rk-footer-site-name");
    const footerCopyrightName = document.querySelector(".rk-footer-copyright-name");
    if (brandName && settingValue(settings.site_name).trim()) {
      brandName.textContent = settingValue(settings.site_name).trim();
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
  }

  async function initializeHeader() {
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
    renderFooter(context.role);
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
            if (session?.user) next = await getAuthContext();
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

    window.RK_HEADER = {
      role: context.role,
      // Expose the exact auth context already verified by the shared header.
      // Dashboard and other modules can reuse this instead of creating a second
      // independent auth lookup during page startup.
      getContext: () => activeHeaderContext,
      getSession: () => activeHeaderContext?.session || null,
      applySiteLogo: rawURL => applySiteLogoEverywhere(rawURL),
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

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeHeader);
  } else {
    initializeHeader();
  }
})();
