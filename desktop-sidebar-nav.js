/* RK BlogSphere — Desktop Header Page Buttons -> Left Sidebar (`desktop-sidebar-nav.js`) */
(() => {
  "use strict";

  const DESKTOP_BP = 1024;
  const SIDEBAR_ID = "rkDesktopSidebar";
  const STYLE_ID = "rkDesktopSidebarStyle";
  const COLLAPSE_KEY = "rk_desktop_sidebar_collapsed_v1";

  let movedLinks = [];
  let sourceContainer = null;

  function isDesktop() {
    return window.innerWidth >= DESKTOP_BP;
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      @media (min-width: ${DESKTOP_BP}px) {
        body.rk-has-desktop-sidebar {
          padding-left: 256px !important;
          transition: padding-left 0.2s ease;
        }
        body.rk-has-desktop-sidebar.rk-sidebar-collapsed {
          padding-left: 72px !important;
        }
        #${SIDEBAR_ID} {
          position: fixed;
          top: 0;
          left: 0;
          bottom: 0;
          width: 256px;
          z-index: 990;
          background: #0b1936;
          color: #e2e8f0;
          border-right: 1px solid rgba(148, 163, 184, 0.22);
          box-shadow: 10px 0 30px rgba(2, 6, 23, 0.14);
          display: flex;
          flex-direction: column;
          padding: 16px 12px;
          box-sizing: border-box;
          transition: width 0.2s ease;
          font-family: inherit;
        }
        body.rk-sidebar-collapsed #${SIDEBAR_ID} {
          width: 72px;
        }
        .rk-ds-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 4px 6px 14px;
          border-bottom: 1px solid rgba(148, 163, 184, 0.18);
          margin-bottom: 10px;
        }
        .rk-ds-brand {
          font-size: 14px;
          font-weight: 800;
          color: #ffffff;
          letter-spacing: 0.02em;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          text-decoration: none;
        }
        body.rk-sidebar-collapsed .rk-ds-brand {
          display: none;
        }
        .rk-ds-toggle {
          border: 1px solid rgba(148, 163, 184, 0.35);
          background: rgba(255, 255, 255, 0.08);
          color: #fff;
          border-radius: 10px;
          width: 34px;
          height: 34px;
          cursor: pointer;
          font-size: 14px;
          font-weight: 800;
          flex: 0 0 auto;
        }
        .rk-ds-toggle:hover {
          background: rgba(255, 255, 255, 0.16);
        }
        .rk-ds-nav {
          display: flex;
          flex-direction: column;
          gap: 6px;
          overflow-y: auto;
          padding-right: 2px;
        }
        .rk-ds-nav a,
        .rk-ds-nav button {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          box-sizing: border-box;
          padding: 10px 12px;
          border-radius: 12px;
          color: #e2e8f0;
          background: transparent;
          border: 1px solid transparent;
          text-decoration: none;
          font-size: 13.5px;
          font-weight: 700;
          text-align: left;
          cursor: pointer;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .rk-ds-nav a:hover,
        .rk-ds-nav button:hover {
          background: rgba(59, 130, 246, 0.18);
          border-color: rgba(96, 165, 250, 0.35);
          color: #ffffff;
        }
        .rk-ds-nav a[aria-current="page"],
        .rk-ds-nav a.active,
        .rk-ds-nav a.is-active {
          background: linear-gradient(135deg, #2563eb, #4f46e5);
          color: #ffffff;
        }
        body.rk-sidebar-collapsed .rk-ds-nav a,
        body.rk-sidebar-collapsed .rk-ds-nav button {
          justify-content: center;
          padding: 10px 6px;
          font-size: 11px;
        }
        /* Hide empty top nav rail on desktop once moved */
        body.rk-has-desktop-sidebar #siteHeader nav.rk-nav-moved,
        body.rk-has-desktop-sidebar .rk-nav-links.rk-nav-moved,
        body.rk-has-desktop-sidebar #rkHeaderNav.rk-nav-moved {
          display: none !important;
        }
      }
      @media (max-width: ${DESKTOP_BP - 1}px) {
        #${SIDEBAR_ID} {
          display: none !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function findHeaderNav() {
    const selectors = [
      "#siteHeader nav",
      "#siteHeader .rk-nav-links",
      "#rkHeaderNav",
      "header.topbar nav",
      "header nav"
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.querySelector("a, button")) return el;
    }
    return null;
  }

  function ensureSidebar() {
    let aside = document.getElementById(SIDEBAR_ID);
    if (aside) return aside;

    aside = document.createElement("aside");
    aside.id = SIDEBAR_ID;
    aside.setAttribute("aria-label", "Desktop Navigation Sidebar");

    const head = document.createElement("div");
    head.className = "rk-ds-head";

    const brand = document.createElement("a");
    brand.className = "rk-ds-brand";
    brand.href = "index.html";
    brand.textContent = "RK BlogSphere";

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "rk-ds-toggle";
    toggle.title = "Toggle Sidebar";
    toggle.setAttribute("aria-label", "Toggle Sidebar");
    toggle.textContent = "☰";
    toggle.addEventListener("click", () => {
      const collapsed = document.body.classList.toggle("rk-sidebar-collapsed");
      try { localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0"); } catch (_) {}
    });

    head.appendChild(brand);
    head.appendChild(toggle);

    const nav = document.createElement("nav");
    nav.className = "rk-ds-nav";
    nav.id = "rkDesktopSidebarNav";

    aside.appendChild(head);
    aside.appendChild(nav);
    document.body.appendChild(aside);
    return aside;
  }

  function restoreToHeader() {
    const aside = document.getElementById(SIDEBAR_ID);
    if (sourceContainer && movedLinks.length) {
      for (const item of movedLinks) {
        if (item.el && item.el.parentElement !== sourceContainer) {
          sourceContainer.appendChild(item.el);
        }
      }
      sourceContainer.classList.remove("rk-nav-moved");
    }
    if (aside) aside.remove();
    document.body.classList.remove("rk-has-desktop-sidebar", "rk-sidebar-collapsed");
    movedLinks = [];
    sourceContainer = null;
  }

  function syncSidebar() {
    injectStyles();
    if (!document.body) return;

    if (!isDesktop()) {
      restoreToHeader();
      return;
    }

    const headerNav = findHeaderNav();
    const aside = ensureSidebar();
    const sidebarNav = aside.querySelector("#rkDesktopSidebarNav");
    if (!sidebarNav) return;

    try {
      if (localStorage.getItem(COLLAPSE_KEY) === "1") {
        document.body.classList.add("rk-sidebar-collapsed");
      }
    } catch (_) {}

    if (headerNav) {
      const items = Array.from(headerNav.children).filter(el => {
        if (!(el instanceof HTMLElement)) return false;
        if (el.matches("a[href], button")) return true;
        return Boolean(el.querySelector("a[href], button"));
      });

      if (items.length) {
        sourceContainer = headerNav;
        movedLinks = items.map(el => ({ el }));
        for (const el of items) {
          sidebarNav.appendChild(el);
        }
        headerNav.classList.add("rk-nav-moved");
      }
    }

    // Mark active current page link
    const currentFile = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    sidebarNav.querySelectorAll("a[href]").forEach(a => {
      const hrefFile = (a.getAttribute("href") || "").split("?")[0].split("/").pop().toLowerCase();
      if (hrefFile && hrefFile === currentFile) {
        a.setAttribute("aria-current", "page");
      }
    });

    document.body.classList.add("rk-has-desktop-sidebar");
  }

  function scheduleSync() {
    syncSidebar();
    setTimeout(syncSidebar, 350);
    setTimeout(syncSidebar, 1100);
    setTimeout(syncSidebar, 2300);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scheduleSync);
  } else {
    scheduleSync();
  }

  window.addEventListener("resize", () => {
    clearTimeout(window.__rkSidebarResizeTimer);
    window.__rkSidebarResizeTimer = setTimeout(syncSidebar, 120);
  });
})();
