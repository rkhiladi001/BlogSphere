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
    ["Gallery", "gallery.html", ["*"]],
    ["Write Article", "write.html", ["contributor", "author", "editor", "admin", "super_admin"]],
    ["Dashboard", "dashboard.html", ["contributor", "author", "editor", "admin", "super_admin"]],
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
    "dashboard.html": ["contributor", "author", "editor", "admin", "super_admin"],
    "phase2-write.html": ["contributor", "author", "editor", "admin", "super_admin"],
    "phase4-account.html": ["user", "contributor", "author", "editor", "admin", "super_admin"],
    "my-account.html": ["user", "contributor", "author", "editor", "admin", "super_admin"],
    "phase5-admin.html": ["super_admin"],
    "phase5-users.html": ["super_admin"],
    "phase6-analytics.html": ["super_admin"]
  };

  const DEFAULT_LOGO = "rk-blogsphere-header-logo.png";
  const DEFAULT_FOOTER_LOGO = "rk-blogspheere-logo.png";
  const MODE_STORAGE_KEY = "rkb_ui_mode";
  const DEFAULT_TICKER_ITEMS = [{ text: "Welcome to RK BlogSphere • Read • Learn • Grow", url: "" }];

  let activeHeaderContext = { role: "guest", session: null, profile: null };
  let headerNotificationRows = [];

  // Footer intentionally contains no internal page-navigation buttons.
  // Admin-configured external links may still appear in the separate useful-links area.
  let supabaseClient = null;

  const currentPage = () => location.pathname.split("/").pop() || "index.html";
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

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

      <section id="rkRunningMessageBar" class="rk-running-message-bar" role="region" aria-label="Running website announcements" hidden>
        <span class="rk-running-message-label"><span aria-hidden="true">📢</span> <span>Updates</span></span>
        <div class="rk-running-message-viewport">
          <div id="rkRunningMessageTrack" class="rk-running-message-track"></div>
        </div>
      </section>
    `;
    document.body.prepend(mount);
    // Render a safe default immediately; the saved Super Admin messages replace it once settings load.
    renderRunningMessageBar(DEFAULT_TICKER_ITEMS);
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
      const message = escapeHTML(row.message || row.content || "You have a new update from RK BlogSphere.");
      const date = escapeHTML(formatNotificationDate(row.created_at));
      const unread = row.is_read !== true;
      const postLink = row.post_id
        ? `<a class="rk-notification-open" href="phase3-reader.html?id=${encodeURIComponent(row.post_id)}">Open article</a>`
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
    // Capture the shared-header action before any other page-level click handler.
    // When app.js is present, call its public auth API directly; otherwise route
    // the visitor to Home, where the login modal is available.
    document.addEventListener("click", async event => {
      const button = event.target instanceof Element
        ? event.target.closest("#siteHeader [data-action]")
        : null;
      if (!button) return;

      const action = button.dataset.action;
      if (!['login', 'signup', 'logout'].includes(action)) return;

      event.preventDefault();
      event.stopImmediatePropagation();

      if (window.BLOGSPHERE) {
        try {
          if (action === 'login') {
            if (typeof window.BLOGSPHERE.openLogin === 'function') {
              window.BLOGSPHERE.openLogin();
              return;
            }
          } else if (action === 'signup') {
            if (typeof window.BLOGSPHERE.openSignup === 'function') {
              window.BLOGSPHERE.openSignup();
              return;
            }
          } else if (action === 'logout') {
            if (typeof window.BLOGSPHERE.logout === 'function') {
              await window.BLOGSPHERE.logout();
              return;
            }
          }
        } catch (error) {
          console.error('RK BlogSphere authentication action failed:', error);
          alert('Authentication action failed: ' + (error?.message || 'Please try again.'));
          return;
        }
      }

      // Pages without app.js still support authentication through Home.
      if (action === 'login' || action === 'signup') {
        try {
          const returnPath = `${location.pathname.split("/").pop() || "index.html"}${location.search}${location.hash}`;
          if (returnPath && returnPath !== "index.html") localStorage.setItem("rkb_after_login", returnPath);
        } catch (_) {}
        location.href = `index.html?auth=${action === 'signup' ? 'signup' : 'login'}`;
        return;
      }

      if (action === 'logout') {
        const db = getClient();
        if (!db) {
          location.href = 'index.html';
          return;
        }
        const { error } = await db.auth.signOut();
        if (error) {
          alert('Logout failed: ' + error.message);
          return;
        }
        location.href = 'index.html';
      }
    }, true);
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

  function normalizeRunningMessages(raw) {
    let rows = raw;
    if (typeof rows === "string") {
      try { rows = JSON.parse(rows || "[]"); } catch { rows = []; }
    }
    if (!Array.isArray(rows)) return [];
    return rows.map(item => {
      if (typeof item === "string") return { text: item.trim(), url: "" };
      if (!item || typeof item.text !== "string") return null;
      let url = "";
      if (typeof item.url === "string" && item.url.trim()) {
        try {
          const parsed = new URL(item.url.trim(), location.href);
          if (["http:", "https:"].includes(parsed.protocol)) url = parsed.href;
        } catch { /* Invalid optional links are displayed as plain text. */ }
      }
      return { text: item.text.trim(), url };
    }).filter(item => item && item.text).slice(0, 30);
  }

  let runningMessageResizeObserver = null;
  let runningMessageResizeFrame = 0;
  let runningMessageLastWidth = 0;
  let runningMessageRenderToken = 0;
  let runningMessageSignature = "";
  let runningMessageRebuild = null;

  function renderRunningMessageBar(raw) {
    const bar = document.getElementById("rkRunningMessageBar");
    const track = document.getElementById("rkRunningMessageTrack");
    const viewport = bar?.querySelector(".rk-running-message-viewport");
    if (!bar || !track || !viewport) return;

    const messages = normalizeRunningMessages(raw);
    const signature = JSON.stringify(messages);
    if (!messages.length) {
      runningMessageSignature = "";
      bar.hidden = true;
      track.replaceChildren();
      track.style.removeProperty("--rk-running-message-duration");
      return;
    }

    // Do not rebuild an unchanged marquee: this prevents animation jumps when
    // site settings refresh or authentication state changes.
    const alreadyBuilt = track.children.length === 2;
    bar.hidden = false;
    if (signature === runningMessageSignature && alreadyBuilt) {
      attachTickerResizeObserver(viewport);
      return;
    }
    runningMessageSignature = signature;

    const token = ++runningMessageRenderToken;
    const makeGroup = (decorative = false) => {
      const group = document.createElement("div");
      group.className = "rk-running-message-group";
      if (decorative) group.setAttribute("aria-hidden", "true");

      messages.forEach(item => {
        const node = item.url ? document.createElement("a") : document.createElement("span");
        node.className = "rk-running-message-item";
        node.textContent = item.text;
        if (item.url) {
          node.href = item.url;
          if (new URL(item.url).origin !== location.origin) {
            node.target = "_blank";
            node.rel = "noopener noreferrer";
          }
          if (decorative) node.tabIndex = -1;
        }
        group.appendChild(node);

        const separator = document.createElement("span");
        separator.className = "rk-running-message-separator";
        separator.textContent = "✦";
        separator.setAttribute("aria-hidden", "true");
        group.appendChild(separator);
      });
      return group;
    };

    const scheduleBuild = () => {
      if (runningMessageResizeFrame) cancelAnimationFrame(runningMessageResizeFrame);
      runningMessageResizeFrame = requestAnimationFrame(() => {
        runningMessageResizeFrame = 0;
        if (token !== runningMessageRenderToken || !bar.isConnected || bar.hidden) return;

        const availableWidth = Math.max(220, Math.round(viewport.getBoundingClientRect().width));
        if (!availableWidth) return;

        // Keep exactly two identical cycles. CSS moves the track by -50%,
        // which is precisely one cycle, so the loop has no blank gap or reset jump.
        const cycle = document.createElement("div");
        cycle.className = "rk-running-message-cycle";
        cycle.appendChild(makeGroup(false));
        track.style.animation = "none";
        track.replaceChildren(cycle);
        void track.offsetWidth;

        let cycleWidth = Math.ceil(cycle.getBoundingClientRect().width);
        const targetWidth = availableWidth + Math.max(120, Math.round(availableWidth * 0.18));
        let safety = 0;
        while (cycleWidth < targetWidth && safety < 48) {
          const extraGroup = makeGroup(true);
          cycle.appendChild(extraGroup);
          const nextWidth = Math.ceil(cycle.getBoundingClientRect().width);
          if (nextWidth <= cycleWidth) break;
          cycleWidth = nextWidth;
          safety += 1;
        }

        const duplicate = cycle.cloneNode(true);
        duplicate.setAttribute("aria-hidden", "true");
        duplicate.querySelectorAll("a").forEach(link => { link.tabIndex = -1; });
        track.appendChild(duplicate);

        // 42 px/sec gives a calm, readable pace on desktop and mobile.
        const duration = Math.max(18, Math.min(120, cycleWidth / 42));
        track.style.setProperty("--rk-running-message-duration", `${duration}s`);
        track.style.animation = "";
        runningMessageLastWidth = availableWidth;
      });
    };

    runningMessageLastWidth = Math.round(viewport.getBoundingClientRect().width || 0);
    attachTickerResizeObserver(viewport, scheduleBuild);
    // Wait for web fonts and the first layout; this avoids measuring fallback fonts.
    if (document.fonts?.ready) {
      document.fonts.ready.then(scheduleBuild).catch(scheduleBuild);
    } else {
      scheduleBuild();
    }
  }

  function attachTickerResizeObserver(viewport, buildCallback) {
    if (buildCallback) runningMessageRebuild = buildCallback;

    if (typeof ResizeObserver !== "function") {
      if (!window.__rkTickerResizeBound) {
        window.__rkTickerResizeBound = true;
        window.addEventListener("resize", () => {
          const width = Math.round(viewport?.getBoundingClientRect().width || 0);
          if (!width || Math.abs(width - runningMessageLastWidth) < 24) return;
          runningMessageLastWidth = width;
          runningMessageRebuild?.();
        }, { passive: true });
      }
      return;
    }

    if (!runningMessageResizeObserver) {
      runningMessageResizeObserver = new ResizeObserver(entries => {
        const width = Math.round(entries[0]?.contentRect?.width || 0);
        if (!width || Math.abs(width - runningMessageLastWidth) < 24) return;
        runningMessageLastWidth = width;
        if (runningMessageResizeFrame) cancelAnimationFrame(runningMessageResizeFrame);
        runningMessageResizeFrame = requestAnimationFrame(() => {
          runningMessageResizeFrame = 0;
          runningMessageRebuild?.();
        });
      });
    }

    runningMessageResizeObserver.disconnect();
    runningMessageResizeObserver.observe(viewport);
  }

  async function applySiteSettings() {
    const db = getClient();
    if (!db) return;

    try {
      const { data, error } = await db.from("site_settings").select("key,value");
      if (error) throw error;

      const settings = {};
      (data || []).forEach(row => { settings[row.key] = row.value; });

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
      const logoURL = settingValue(settings.site_logo_url).trim() || DEFAULT_LOGO;
      if (logo) {
        logo.src = logoURL;
        logo.onerror = () => {
          if (logo.src.endsWith(DEFAULT_LOGO)) return;
          logo.src = DEFAULT_LOGO;
        };
      }
      if (footerLogo) {
        footerLogo.src = logoURL || DEFAULT_FOOTER_LOGO;
        footerLogo.onerror = () => { footerLogo.src = DEFAULT_FOOTER_LOGO; };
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

      // If the setting is absent, keep the default announcement. An explicit empty list hides the bar.
      renderRunningMessageBar(
        Object.prototype.hasOwnProperty.call(settings, "header_ticker_items")
          ? settings.header_ticker_items
          : DEFAULT_TICKER_ITEMS
      );
      renderPublicLinks(settings.public_links || []);
    } catch (error) {
      console.warn("RK BlogSphere site settings could not be loaded:", error);
    }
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

    activeHeaderContext = context;
    renderNavigation(context.role);
    renderAuth(context);
    renderFooter(context.role);
    await applySiteSettings();
    applyDisplayMode(getInitialDisplayMode());
    await loadHeaderNotifications(context);

    const authClient = getClient();
    if (authClient && !window.__rkHeaderAuthListener) {
      window.__rkHeaderAuthListener = true;
      authClient.auth.onAuthStateChange((_event, session) => {
        // Defer profile queries outside the auth callback to avoid lock contention.
        setTimeout(async () => {
          try {
            let next = { role: "guest", session: null, profile: null };
            if (session?.user) next = await getAuthContext();
            activeHeaderContext = next;
            renderNavigation(next.role);
            renderAuth(next);
            await loadHeaderNotifications(next);
          } catch (error) {
            console.warn("RK BlogSphere header session refresh failed:", error);
            activeHeaderContext = { role: "guest", session: null, profile: null };
            renderAuth(activeHeaderContext);
            renderNavigation("guest");
            await loadHeaderNotifications(activeHeaderContext);
          }
        }, 0);
      });
    }

    const allowedRoles = PAGE_ACCESS[currentPage()];
    if (allowedRoles && !allowedRoles.includes(context.role)) {
      location.replace("index.html");
      return;
    }

    window.RK_HEADER = {
      role: context.role,
      refresh: async () => {
        const next = await getAuthContext();
        activeHeaderContext = next;
        renderNavigation(next.role);
        renderAuth(next);
        renderFooter(next.role);
        await applySiteSettings();
        applyDisplayMode(getInitialDisplayMode());
        await loadHeaderNotifications(next);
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
