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
    ["Dashboard", "dashboard.html", ["user", "contributor", "author", "editor", "admin", "super_admin"]],
    ["Article Moderation", "dashboard.html#moderation", ["editor", "admin", "super_admin"]],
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
    "dashboard.html": ["user", "contributor", "author", "editor", "admin", "super_admin"],
    "phase2-write.html": ["contributor", "author", "editor", "admin", "super_admin"],
    "phase4-account.html": ["user", "contributor", "author", "editor", "admin", "super_admin"],
    "my-account.html": ["user", "contributor", "author", "editor", "admin", "super_admin"],
    "phase5-admin.html": ["super_admin"],
    "phase6-analytics.html": ["super_admin"]
  };

  const DEFAULT_LOGO = "rk-blogsphere-logo.svg";
  const DEFAULT_FOOTER_LOGO = "rk-blogsphere-logo.svg";
  const MODE_STORAGE_KEY = "rkb_ui_mode";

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
    const normalized = String(role || "user").trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (normalized === "reader" || normalized === "member") return "user";
    if (normalized === "superadmin") return "super_admin";
    return Object.prototype.hasOwnProperty.call(ROLE_NAMES, normalized) ? normalized : "user";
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

    let roleValue = profile?.role || null;
    if (!roleValue && typeof db.rpc === "function") {
      try {
        const roleResult = await db.rpc("current_user_role");
        if (!roleResult.error) {
          const value = roleResult.data;
          roleValue = typeof value === "string" ? value : (Array.isArray(value)
            ? value[0]?.role || value[0]?.current_user_role
            : value?.role || value?.current_user_role);
        }
      } catch (roleError) {
        console.warn("RK BlogSphere role helper lookup:", roleError);
      }
    }

    return {
      role: normalizeRole(roleValue),
      session,
      profile: profile ? { ...profile, role: normalizeRole(profile.role || roleValue) } : null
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
      <div id="rkTickerBar" class="rk-ticker-bar" role="region" aria-label="Website announcements" hidden>
        <span class="rk-ticker-label">UPDATES</span>
        <div class="rk-ticker-viewport"><div id="rkTickerTrack" class="rk-ticker-track"></div></div>
      </div>
    `;
    document.body.prepend(mount);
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
    // Capture shared-header account actions before page-level click handlers.
    // Sign In / Sign Up use a dedicated page, so they never depend on a modal
    // being initialized by app.js first.
    document.addEventListener('click', async event => {
      const button = event.target instanceof Element
        ? event.target.closest('#siteHeader [data-action]')
        : null;
      if (!button) return;

      const action = button.dataset.action;
      if (!['login', 'signup', 'logout'].includes(action)) return;

      event.preventDefault();
      event.stopImmediatePropagation();

      if (action === 'login' || action === 'signup') {
        try {
          const currentPage = location.pathname.split('/').pop() || 'index.html';
          const returnPath = `${currentPage}${location.search}${location.hash}`;
          if (currentPage !== 'index.html' && currentPage !== 'auth.html' && !currentPage.includes('..')) {
            localStorage.setItem('rkb_after_login', returnPath);
          } else {
            localStorage.removeItem('rkb_after_login');
          }
        } catch (_) {}
        location.assign(`auth.html?mode=${action === 'signup' ? 'signup' : 'login'}`);
        return;
      }

      try {
        if (window.BLOGSPHERE && typeof window.BLOGSPHERE.logout === 'function') {
          await window.BLOGSPHERE.logout();
          return;
        }
        const db = getClient();
        if (!db) throw new Error('Supabase connection is not ready.');
        const { error } = await db.auth.signOut();
        if (error) throw error;
        location.assign('index.html');
      } catch (error) {
        console.error('RK BlogSphere logout failed:', error);
        alert('Logout failed: ' + (error?.message || 'Please try again.'));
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

    const grid = document.createElement("div");
    grid.className = "rk-public-links-grid";
    links.forEach(item => {
      if (!item?.title || !item?.url) return;
      let parsed;
      try { parsed = new URL(item.url, location.href); } catch { return; }
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.hostname === location.hostname) return;
      const link = document.createElement("a");
      link.className = "rk-public-link-card";
      link.textContent = item.title;
      link.href = parsed.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const arrow = document.createElement("span");
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "↗";
      link.appendChild(arrow);
      grid.appendChild(link);
    });
    section.appendChild(grid);

    if (grid.children.length) {
      const footer = document.getElementById("rkSiteFooter");
      if (footer) {
        section.classList.add("rk-footer-public-links");
        footer.querySelector(".rk-footer-inner")?.appendChild(section);
      } else {
        document.body.appendChild(section);
      }
    }
  }

  function normalizeTickerItems(value) {
    let rows = value;
    if (typeof rows === "string") {
      try { rows = JSON.parse(rows || "[]"); } catch (_) { rows = []; }
    }
    if (!Array.isArray(rows)) return [];
    return rows.filter(item => item && typeof item.text === "string" && item.text.trim()).slice(0, 30);
  }

  function renderHeaderTicker(value) {
    const bar = document.getElementById("rkTickerBar");
    const track = document.getElementById("rkTickerTrack");
    if (!bar || !track) return;
    const rows = normalizeTickerItems(value);
    if (!rows.length) {
      bar.hidden = true;
      track.replaceChildren();
      return;
    }
    const createItem = item => {
      const wrapper = document.createElement(item.url ? "a" : "span");
      wrapper.className = "rk-ticker-item";
      wrapper.textContent = item.text.trim();
      if (item.url) {
        try {
          const url = new URL(item.url, location.href);
          if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid URL protocol");
          wrapper.href = url.href;
          wrapper.target = "_blank";
          wrapper.rel = "noopener noreferrer";
          wrapper.setAttribute("aria-label", `${item.text.trim()} (opens in a new tab)`);
        } catch (_) {
          wrapper.removeAttribute("href");
          wrapper.removeAttribute("target");
        }
      }
      const dot = document.createElement("span");
      dot.className = "rk-ticker-separator";
      dot.textContent = "◆";
      const group = document.createElement("span");
      group.className = "rk-ticker-entry";
      group.append(wrapper, dot);
      return group;
    };
    track.replaceChildren(...rows.map(createItem));
    // Duplicate the entries for a seamless marquee loop; screen readers only
    // announce the first copy.
    const clone = track.cloneNode(true);
    clone.removeAttribute("id");
    clone.setAttribute("aria-hidden", "true");
    clone.querySelectorAll("a").forEach(anchor => anchor.setAttribute("tabindex", "-1"));
    track.append(...Array.from(clone.children));
    bar.hidden = false;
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

      renderPublicLinks(settings.public_links || []);
      renderHeaderTicker(settings.header_ticker_items || []);
    } catch (error) {
      console.warn("RK BlogSphere site settings could not be loaded:", error);
    }
  }

  async function refreshHeaderContext() {
    const next = await getAuthContext();
    activeHeaderContext = next;
    renderNavigation(next.role);
    renderAuth(next);
    renderFooter(next.role);
    await applySiteSettings();
    applyDisplayMode(getInitialDisplayMode());
    await loadHeaderNotifications(next);
    return next;
  }

  // Publish the bridge before asynchronous header initialization completes.
  // Dashboard and other modules consume this exact shared session object.
  window.RK_HEADER = {
    getContext: () => activeHeaderContext,
    refresh: refreshHeaderContext
  };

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
    // Let guests reach the Dashboard login prompt. Enforce role access only
    // after a real session has been identified; Readers have their own panel.
    if (allowedRoles && context.session && !allowedRoles.includes(context.role)) {
      location.replace("index.html");
      return;
    }

    window.RK_HEADER = {
      role: context.role,
      getContext: () => activeHeaderContext,
      refresh: refreshHeaderContext
    };

    return mount;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeHeader);
  } else {
    initializeHeader();
  }
})();
