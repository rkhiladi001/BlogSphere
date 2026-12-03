/* RK BlogSphere - Two independent responsive headers
   Header 1: logo, site name, profile and authentication controls
   Header 2: role-based page navigation
*/
(() => {
  "use strict";

  const ROLE_NAMES = {
    user: "Reader",
    author: "Author",
    editor: "Editor",
    admin: "Admin",
    super_admin: "Super Admin"
  };

  const NAV_ITEMS = [
    ["Home", "index.html", ["*"]],
    ["Articles", "phase2-articles.html", ["*"]],
    ["Write Article", "write.html", ["author", "editor", "admin", "super_admin"]],
    ["Dashboard", "dashboard.html", ["author", "editor", "admin", "super_admin"]],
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
    "write.html": ["author", "editor", "admin", "super_admin"],
    "dashboard.html": ["author", "editor", "admin", "super_admin"],
    "phase2-write.html": ["author", "editor", "admin", "super_admin"],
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
    const cfg = window.BLOGSPHERE_CONFIG || {};
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return null;
    if (!supabaseClient) {
      supabaseClient = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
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
          <div class="rk-account-tools">
            <div id="authArea" class="rk-auth-area" aria-label="Account controls">
              <button class="rk-auth-btn" type="button" data-action="login">Sign In</button>
              <button class="rk-auth-btn rk-signup-btn" type="button" data-action="signup">Sign Up</button>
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
        <button class="rk-auth-btn" type="button" data-action="login">Sign In</button>
        <button class="rk-auth-btn rk-signup-btn" type="button" data-action="signup">Sign Up</button>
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
    const mount = document.getElementById("siteHeader");
    if (!mount || mount.dataset.rkAuthActionsReady === "true") return;
    mount.dataset.rkAuthActionsReady = "true";

    // Handle header actions directly instead of relying on app.js delegated clicks.
    // This works on both pages that load app.js and static pages that only load this header.
    mount.addEventListener("click", async event => {
      const button = event.target instanceof Element
        ? event.target.closest("[data-action]")
        : null;
      if (!button || !mount.contains(button)) return;

      const action = button.dataset.action;
      if (!["login", "signup", "logout", "profile"].includes(action)) return;

      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === "function") {
        event.stopImmediatePropagation();
      }

      const app = window.BLOGSPHERE;

      if (action === "login") {
        if (typeof app?.openLogin === "function") {
          app.openLogin();
        } else {
          location.href = "index.html?auth=login";
        }
        return;
      }

      if (action === "signup") {
        if (typeof app?.openSignup === "function") {
          app.openSignup();
        } else {
          location.href = "index.html?auth=signup";
        }
        return;
      }

      if (action === "profile") {
        if (typeof app?.openProfile === "function") {
          app.openProfile();
        } else {
          location.href = "phase4-account.html";
        }
        return;
      }

      if (action === "logout") {
        if (typeof app?.logout === "function") {
          await app.logout();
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
      const link = document.createElement("a");
      link.textContent = item.title;
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      section.appendChild(link);
    });

    if (section.querySelector("a")) document.body.appendChild(section);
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
