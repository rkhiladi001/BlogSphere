/* RK BlogSphere - Shared two-row header and reliable authentication links */
(() => {
  "use strict";

  const ROLE_NAMES = {
    user: "Reader",
    contributor: "Contributor",
    author: "Author",
    editor: "Editor",
    admin: "Admin",
    super_admin: "Super Admin"
  };

  const NAV_ITEMS = [
    ["Home", "index.html", ["*"]],
    // Public discovery links are visible only before sign-in. Keep them out of every role panel.
    ["Content", "phase2-articles.html", ["guest"]],
    ["About", "about.html", ["guest"]],
    ["FAQ", "faq.html", ["guest"]],
    ["Write Article", "phase2-write.html", ["contributor", "author", "editor", "admin", "super_admin"]],
    ["Dashboard", "dashboard.html", ["user", "contributor", "author", "editor", "admin", "super_admin"]],
    ["Article Moderation", "dashboard.html#moderation", ["editor", "admin", "super_admin"]],
    ["Super Admin", "phase5-admin.html", ["super_admin"]],
    ["Gallery", "gallery.html", ["super_admin"]],
    ["Analytics", "phase6-analytics.html", ["super_admin"]],
    ["Reader", "phase3-reader.html", ["user", "contributor", "author", "editor", "admin", "super_admin"]],
    ["My Account", "phase4-account.html", ["user", "contributor", "author", "editor", "admin", "super_admin"]]
  ];

  const PAGE_ACCESS = {
    "write.html": ["contributor", "author", "editor", "admin", "super_admin"],
    "dashboard.html": ["user", "contributor", "author", "editor", "admin", "super_admin"],
    "phase2-write.html": ["contributor", "author", "editor", "admin", "super_admin"],
    "phase4-account.html": ["user", "contributor", "author", "editor", "admin", "super_admin"],
    "my-account.html": ["user", "contributor", "author", "editor", "admin", "super_admin"],
    "phase5-admin.html": ["super_admin"],
    "gallery.html": ["super_admin"],
    "phase6-analytics.html": ["super_admin"]
  };

  const DEFAULT_LOGO = "rk-blogspheere-logo.png";
  let supabaseClient = null;

  const currentPage = () => location.pathname.split("/").pop() || "index.html";
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

  function getClient() {
    const cfg = window.BLOGSPHERE_CONFIG || {};
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return null;
    if (!supabaseClient) {
      supabaseClient = window.RK_SUPABASE_CLIENT || window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
      window.RK_SUPABASE_CLIENT = supabaseClient;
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
      const result = await db.from("profiles")
        .select("role,full_name,username,avatar_url")
        .eq("id", session.user.id)
        .maybeSingle();
      if (!result.error) profile = result.data || null;
    } catch (error) {
      console.warn("RK BlogSphere profile lookup:", error);
    }

    return { role: normalizeRole(profile?.role), session, profile };
  }

  function authURL(mode) {
    const returnTo = currentPage();
    return `auth.html?mode=${mode}&returnTo=${encodeURIComponent(returnTo)}`;
  }

  function createHeader() {
    const previous = document.getElementById("siteHeader");
    if (previous) previous.remove();

    // Every page uses one shared header. Remove legacy page-level headers
    // (article-level headers inside main/article are intentionally untouched).
    document.querySelectorAll("body > header").forEach(header => header.remove());

    const mount = document.createElement("div");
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
              <a class="rk-auth-btn rk-signup-btn" href="${authURL("login")}">Sign In / Sign Up</a>
            </div>
          </div>
        </div>
      </header>
      <header class="rk-nav-header" aria-label="Main website navigation">
        <div class="rk-nav-inner">
          <button class="rk-menu-toggle" id="rkMenuToggle" type="button" aria-expanded="false" aria-controls="rkNavigation" aria-label="Open page navigation">☰ <span>Menu</span></button>
          <nav id="rkNavigation" class="rk-navigation" aria-label="Page links"></nav>
        </div>
      </header>`;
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
      }).join("");
  }

  function renderAuth(context) {
    const area = document.getElementById("authArea");
    if (!area) return;

    if (!context.session?.user) {
      area.innerHTML = `
        <a class="rk-auth-btn rk-signup-btn" href="${authURL("login")}">Sign In / Sign Up</a>`;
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
      <button class="rk-auth-btn rk-logout-btn" type="button" data-action="logout">Log Out</button>`;
  }

  function createFooter() {
    document.querySelectorAll("body > footer").forEach(footer => footer.remove());
    const previous = document.getElementById("rkSiteFooter");
    if (previous) previous.remove();

    const yearId = currentPage() === "phase5-admin.html" ? "p5Year" : "year";
    const footer = document.createElement("footer");
    footer.id = "rkSiteFooter";
    footer.className = "rk-site-footer";
    footer.innerHTML = `
      <div class="rk-footer-inner">
        <a class="rk-footer-brand" href="index.html" aria-label="RK BlogSphere home">
          <img src="${DEFAULT_LOGO}" alt="RK BlogSphere logo" onerror="this.style.display='none'">
          <span><strong>RK BlogSphere</strong><small>Read · Learn · Grow</small></span>
        </a>
        <p class="rk-footer-copy">© <span id="${yearId}">${new Date().getFullYear()}</span> RK BlogSphere · Made for readers and writers</p>
        <nav class="rk-footer-links" aria-label="Footer links">
          <a href="index.html">Home</a>
          <a href="phase2-articles.html">Articles</a>
          <a href="about.html">About</a>
          <a href="contact.html">Contact</a>
          <a href="faq.html">FAQ</a>
          <a href="privacy.html">Privacy</a>
          <a href="terms.html">Terms</a>
          <a href="disclaimer.html">Disclaimer</a>
          <a href="cookie-policy.html">Cookie Policy</a>
        </nav>
      </div>`;
    document.body.appendChild(footer);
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

  function setupLogout() {
    const mount = document.getElementById("siteHeader");
    if (!mount || mount.dataset.rkLogoutReady === "true") return;
    mount.dataset.rkLogoutReady = "true";
    mount.addEventListener("click", async event => {
      const button = event.target instanceof Element ? event.target.closest('[data-action="logout"]') : null;
      if (!button || !mount.contains(button)) return;
      event.preventDefault();
      event.stopPropagation();
      button.disabled = true;
      try {
        const app = window.BLOGSPHERE;
        if (typeof app?.logout === "function") {
          await app.logout();
          return;
        }
        const db = getClient();
        if (!db) throw new Error("Supabase is not configured. Check config.js.");
        const { error } = await db.auth.signOut();
        if (error) throw error;
        location.href = "index.html";
      } catch (error) {
        alert("Logout failed: " + (error?.message || "Unknown error"));
        button.disabled = false;
      }
    });
  }

  function settingValue(value) {
    if (value == null) return "";
    if (typeof value === "string") return value;
    if (typeof value === "object" && typeof value.url === "string") return value.url;
    return String(value);
  }

  function renderPublicLinks(raw) {
    const old = document.getElementById("rkPublicLinks");
    if (old) old.remove();
    let links = raw;
    if (typeof links === "string") {
      try { links = JSON.parse(links || "[]"); }
      catch {
        const text = links.trim();
        if (/^https?:\/\//i.test(text)) {
          try { links = [{ title: new URL(text).hostname, url: text }]; }
          catch { links = []; }
        } else links = [];
      }
    }
    if (links && !Array.isArray(links) && typeof links === "object") links = [links];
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
      const footer = document.getElementById("rkSharedFooter") ||
        document.getElementById("rkSiteFooter") ||
        document.querySelector("body > footer");
      if (footer) footer.before(section);
      else document.body.appendChild(section);
    }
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
      if (brandName && settingValue(settings.site_name).trim()) brandName.textContent = settingValue(settings.site_name).trim();
      const logoURL = settingValue(settings.site_logo_url).trim() || DEFAULT_LOGO;
      if (logo) logo.src = logoURL;
      applyBrandLogo(logoURL);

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

  function createSharedFooter() {
    document.querySelectorAll("body > footer").forEach(node => node.remove());
    const previous = document.getElementById("rkSharedFooter");
    if (previous) previous.remove();
    const footer = document.createElement("footer");
    footer.id = "rkSharedFooter";
    footer.className = "rk-shared-footer";
    footer.innerHTML = `
      <div class="rk-footer-inner">
        <a class="rk-footer-brand" href="index.html" aria-label="RK BlogSphere home">
          <img id="rkFooterLogo" data-rk-site-logo src="${DEFAULT_LOGO}" alt="RK BlogSphere logo">
          <span class="rk-footer-brand-copy"><strong>RK BlogSphere</strong><small>Read · Learn · Grow</small></span>
        </a>
        <nav class="rk-footer-links" aria-label="Footer links">
          <a href="about.html">About</a><a href="contact.html">Contact</a>
          <a href="privacy.html">Privacy</a><a href="terms.html">Terms</a>
          <a href="disclaimer.html">Disclaimer</a><a href="faq.html">FAQ</a>
        </nav>
        <button id="rkShareWebsiteButton" class="rk-share-website-btn" type="button">▦ Share Website QR</button>
        <p>© ${new Date().getFullYear()} RK BlogSphere. All rights reserved.</p>
      </div>`;
    document.body.appendChild(footer);

    const existingDialog = document.getElementById("rkWebsiteShareDialog");
    if (existingDialog) existingDialog.remove();
    const dialog = document.createElement("div");
    dialog.id = "rkWebsiteShareDialog";
    dialog.className = "rk-share-overlay";
    dialog.hidden = true;
    dialog.innerHTML = `
      <section class="rk-share-dialog" role="dialog" aria-modal="true" aria-labelledby="rkShareTitle">
        <button type="button" class="rk-share-close" id="rkShareClose" aria-label="Close">×</button>
        <span class="rk-share-kicker">READ · LEARN · GROW</span>
        <h2 id="rkShareTitle">Share RK BlogSphere</h2>
        <p>Scan this QR code to open the official website.</p>
        <div id="rkShareQrCode" class="rk-share-qr-code"></div>
        <input id="rkShareWebsiteUrl" type="url" readonly aria-label="Website address">
        <div class="rk-share-actions">
          <button type="button" id="rkCopyWebsiteLink">Copy Link</button>
          <button type="button" id="rkNativeShareWebsite">Share</button>
          <button type="button" id="rkDownloadWebsiteQr">Download QR</button>
        </div>
        <p id="rkShareFeedback" class="rk-share-feedback" aria-live="polite"></p>
      </section>`;
    document.body.appendChild(dialog);
  }

  function loadQrCodeLibrary() {
    if (window.QRCode) return Promise.resolve();
    if (window.__rkQrLibPromise) return window.__rkQrLibPromise;
    window.__rkQrLibPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
      script.async = true;
      script.onload = () => window.QRCode ? resolve() : reject(new Error("QR library loaded but QRCode is unavailable."));
      script.onerror = () => reject(new Error("Could not load the QR generator. Check your internet connection."));
      document.head.appendChild(script);
    });
    return window.__rkQrLibPromise;
  }

  function setupSiteShare() {
    const button = document.getElementById("rkShareWebsiteButton");
    const dialog = document.getElementById("rkWebsiteShareDialog");
    if (!button || !dialog || button.dataset.bound === "true") return;
    button.dataset.bound = "true";
    const websiteUrl = "https://rkblogsphere.netlify.app/";
    const close = () => { dialog.hidden = true; document.body.classList.remove("rk-share-open"); };
    const feedback = text => { const node = document.getElementById("rkShareFeedback"); if (node) node.textContent = text; };
    const qrNode = document.getElementById("rkShareQrCode");
    const urlInput = document.getElementById("rkShareWebsiteUrl");
    urlInput.value = websiteUrl;

    button.addEventListener("click", async () => {
      dialog.hidden = false;
      document.body.classList.add("rk-share-open");
      feedback("Preparing website QR code…");
      try {
        await loadQrCodeLibrary();
        qrNode.innerHTML = "";
        new window.QRCode(qrNode, {
          text: websiteUrl, width: 224, height: 224,
          colorDark: "#172554", colorLight: "#ffffff",
          correctLevel: window.QRCode.CorrectLevel.H
        });
        feedback("Ready. Scan, copy, share or download this QR code.");
      } catch (error) { feedback(error.message || "QR code could not be generated."); }
    });
    document.getElementById("rkShareClose")?.addEventListener("click", close);
    dialog.addEventListener("click", event => { if (event.target === dialog) close(); });
    document.getElementById("rkCopyWebsiteLink")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(websiteUrl);
        feedback("Website link copied.");
      } catch (_) {
        urlInput.focus(); urlInput.select();
        feedback("Select and copy the website link above.");
      }
    });
    document.getElementById("rkNativeShareWebsite")?.addEventListener("click", async () => {
      try {
        if (navigator.share) { await navigator.share({ title: "RK BlogSphere", text: "Read · Learn · Grow", url: websiteUrl }); }
        else { await navigator.clipboard.writeText(websiteUrl); feedback("Sharing is unavailable here; link copied instead."); return; }
        feedback("Share sheet opened.");
      } catch (error) { if (error?.name !== "AbortError") feedback("Share failed. Copy the link instead."); }
    });
    document.getElementById("rkDownloadWebsiteQr")?.addEventListener("click", () => {
      const canvas = qrNode.querySelector("canvas");
      const image = qrNode.querySelector("img");
      const dataUrl = canvas?.toDataURL("image/png") || image?.src;
      if (!dataUrl) { feedback("Generate the QR code first."); return; }
      const a = document.createElement("a");
      a.href = dataUrl; a.download = "RK-BlogSphere-Website-QR.png";
      document.body.appendChild(a); a.click(); a.remove();
      feedback("QR image downloaded.");
    });
  }

  function applyBrandLogo(rawURL) {
    const logoURL = settingValue(rawURL).trim() || DEFAULT_LOGO;
    document.querySelectorAll("img.rkb-logo-image, .brand img, .home-article-brand img, .p2-reader-brand img, .rk-header-logo-img, .rk-footer-brand img, [data-rk-site-logo], #siteLogo, #rkHeaderLogo").forEach(img => {
      img.onerror = () => {
        if (img.dataset.rkFallbackApplied !== "true") {
          img.dataset.rkFallbackApplied = "true";
          img.src = DEFAULT_LOGO;
        }
      };
      img.dataset.rkFallbackApplied = "false";
      img.src = logoURL;
    });
    const socialImage = document.querySelector('meta[property="og:image"]');
    const twitterImage = document.querySelector('meta[name="twitter:image"]');
    if (socialImage) socialImage.setAttribute("content", new URL(logoURL, location.href).href);
    if (twitterImage) twitterImage.setAttribute("content", new URL(logoURL, location.href).href);
  }

  async function initializeHeader() {
    createHeader();
    createSharedFooter();
    setupSiteShare();
    setupMenu();
    setupLogout();

    let context = { role: "guest", session: null, profile: null };
    try { context = await getAuthContext(); }
    catch (error) { console.warn("RK BlogSphere header account lookup:", error); }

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
      session: context.session,
      profile: context.profile,
      refresh: async () => {
        const next = await getAuthContext();
        renderNavigation(next.role);
        renderAuth(next);
        await applySiteSettings();
        window.RK_HEADER.role = next.role;
        window.RK_HEADER.session = next.session;
        window.RK_HEADER.profile = next.profile;
        return next;
      }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initializeHeader);
  else initializeHeader();
})();
