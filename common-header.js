
/* RK BlogSphere - Role Based Common Header */
(() => {
  "use strict";

  const roles = {
    user: "Reader",
    author: "Author",
    editor: "Editor",
    admin: "Admin",
    super_admin: "Super Admin"
  };

  const links = [
    { label: "Home", href: "index.html", roles: "*" },
    { label: "Articles", href: "phase2-articles.html", roles: "*" },
    { label: "Write Article", href: "write.html", roles: ["author", "editor", "admin", "super_admin"] },
    { label: "Dashboard", href: "dashboard.html", roles: ["author", "editor", "admin", "super_admin"] },
    { label: "My Account", href: "phase4-account.html", roles: ["user", "author", "editor", "admin", "super_admin"] },
    { label: "Admin Panel", href: "phase5-admin.html", roles: ["admin", "super_admin"] },
    { label: "Super Admin", href: "phase5-admin.html", roles: ["super_admin"] },
    { label: "Analytics", href: "phase6-analytics.html", roles: ["super_admin"] },
    { label: "About", href: "about.html", roles: "*" },
    { label: "Contact", href: "contact.html", roles: "*" },
    { label: "FAQ", href: "faq.html", roles: "*" }
  ];

  const guestRoles = ["guest"];
  const restrictedPages = {
    "write.html": ["author", "editor", "admin", "super_admin"],
    "dashboard.html": ["author", "editor", "admin", "super_admin"],
    "phase4-account.html": ["user", "author", "editor", "admin", "super_admin"],
    "phase5-admin.html": ["admin", "super_admin"],
    "phase6-analytics.html": ["super_admin"]
  };

  function normalizeRole(role) {
    return roles[role] ? role : "user";
  }

  function currentPage() {
    return location.pathname.split("/").pop() || "index.html";
  }

  function createHeader() {
    const existing = document.getElementById("rkCommonHeader");
    if (existing) return existing;

    const header = document.createElement("header");
    header.id = "rkCommonHeader";
    header.className = "rk-common-header";

    header.innerHTML = `
      <div class="rk-header-inner">
        <a class="rk-brand" href="index.html">RK BlogSphere</a>

        <button id="rkMenuToggle"
                class="rk-menu-toggle"
                aria-label="Toggle navigation"
                aria-expanded="false">
          ☰
        </button>

        <nav id="rkNavigation" class="rk-navigation"></nav>

        <div id="authArea" class="rk-auth-area">
          <a href="login.html" class="rk-login-link">Login</a>
        </div>
      </div>
    `;

    const mount = document.getElementById("siteHeader");
    if (mount) mount.appendChild(header);
    else document.body.prepend(header);

    return header;
  }

  function renderNavigation(role) {
    const nav = document.getElementById("rkNavigation");
    if (!nav) return;

    const visibleLinks = links.filter(link =>
      link.roles === "*" || link.roles.includes(role)
    );

    nav.innerHTML = visibleLinks.map(link =>
      `<a href="${link.href}" class="rk-nav-link">${link.label}</a>`
    ).join("");
  }

  function setupMenu() {
    const button = document.getElementById("rkMenuToggle");
    const nav = document.getElementById("rkNavigation");

    if (!button || !nav) return;

    button.addEventListener("click", () => {
      const open = nav.classList.toggle("rk-nav-open");
      button.setAttribute("aria-expanded", String(open));
    });
  }

  async function getRole() {
    const cfg = window.BLOGSPHERE_CONFIG || {};

    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
      return "guest";
    }

    if (!window.supabase) return "guest";

    const client = window.supabase.createClient(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY
    );

    const { data: sessionData } = await client.auth.getSession();
    const session = sessionData?.session;

    if (!session) return "guest";

    const { data, error } = await client
      .from("profiles")
      .select("role")
      .eq("id", session.user.id)
      .maybeSingle();

    if (error || !data) return "user";

    return normalizeRole(data.role);
  }

  async function protectCurrentPage(role) {
    const page = currentPage();
    const allowed = restrictedPages[page];

    if (!allowed) return;

    if (!allowed.includes(role)) {
      location.replace("index.html");
    }
  }

  async function init() {
    createHeader();
    setupMenu();

    let role = "guest";

    try {
      role = await getRole();
    } catch (err) {
      console.error("Role lookup failed:", err);
    }

    renderNavigation(role);
    await protectCurrentPage(role);

    window.RK_HEADER = {
      role,
      roles,
      refresh: async () => {
        const newRole = await getRole();
        renderNavigation(newRole);
        return newRole;
      }
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
