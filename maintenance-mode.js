/* RK BlogSphere — Global Maintenance Mode Enforcer (`maintenance-mode.js`) */
(() => {
  "use strict";

  const CACHE_KEY = "rk_maintenance_mode_v1";
  const OVERLAY_ID = "rkMaintenanceOverlay";
  const PAGE = (location.pathname.split("/").pop() || "index.html").toLowerCase();

  const DEFAULT_CFG = {
    enabled: false,
    title: "Website Under Maintenance",
    message: "RK BlogSphere par abhi scheduled maintenance chal raha hai. Kripya thodi der baad try karein.",
    eta: "",
    allow_admin_bypass: true,
    allow_login_page: true,
    allowed_pages: ["login.html", "reset-password.html"]
  };

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);
  }

  function getClient() {
    if (typeof window.getRKSupabaseClient === "function") return window.getRKSupabaseClient();
    if (window.RK_SUPABASE_CLIENT) return window.RK_SUPABASE_CLIENT;
    if (window.supabase?.createClient && window.BLOGSPHERE_CONFIG?.SUPABASE_URL && window.BLOGSPHERE_CONFIG?.SUPABASE_ANON_KEY) {
      return window.supabase.createClient(window.BLOGSPHERE_CONFIG.SUPABASE_URL, window.BLOGSPHERE_CONFIG.SUPABASE_ANON_KEY);
    }
    return null;
  }

  async function isPrivilegedUser(db, allowAdmin) {
    try {
      if (!db?.auth) return false;
      const { data: sess } = await db.auth.getSession();
      const user = sess?.session?.user;
      if (!user) return false;
      const { data: prof } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
      const role = String(prof?.role || "").toLowerCase();
      if (role === "super_admin" || role === "superadmin") return true;
      if (allowAdmin && (role === "admin" || role === "moderator")) return true;
      return false;
    } catch (_) {
      return false;
    }
  }

  function removeOverlay() {
    document.getElementById(OVERLAY_ID)?.remove();
    document.documentElement.style.overflow = "";
    document.body && (document.body.style.overflow = "");
  }

  function renderOverlay(cfg, isBypassed) {
    removeOverlay();
    if (!cfg.enabled) return;

    const allowed = Array.isArray(cfg.allowed_pages) ? cfg.allowed_pages.map(p => String(p).toLowerCase().trim()) : [];
    if (cfg.allow_login_page !== false && (PAGE === "login.html" || allowed.includes(PAGE))) {
      return;
    }

    if (isBypassed) {
      // Subtle top banner for Super Admin so they know Maintenance Mode is active
      if (!document.getElementById("rkMaintAdminBanner")) {
        const b = document.createElement("div");
        b.id = "rkMaintAdminBanner";
        b.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:99980;background:#7c2d12;color:#fff;padding:8px 14px;font-size:12.5px;font-weight:700;text-align:center;";
        b.innerHTML = `⚠ Maintenance Mode ACTIVE (Super Admin Bypass Enabled) — <a href="phase5-admin.html" style="color:#fde68a;text-decoration:underline;">Manage in Super Admin</a>`;
        document.body && document.body.appendChild(b);
      }
      return;
    }

    document.getElementById("rkMaintAdminBanner")?.remove();

    const ov = document.createElement("div");
    ov.id = OVERLAY_ID;
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.style.cssText = `
      position:fixed;inset:0;z-index:999999;
      background:linear-gradient(135deg,#0b1736 0%,#1e1b4b 55%,#0f172a 100%);
      color:#fff;display:flex;align-items:center;justify-content:center;padding:20px;
      font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;
    `;

    const etaHtml = cfg.eta
      ? `<p style="margin:10px 0 0;font-size:13px;color:#93c5fd;"><strong>Expected Back:</strong> ${esc(cfg.eta)}</p>`
      : "";

    ov.innerHTML = `
      <div style="width:min(520px,100%);background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.18);backdrop-filter:blur(14px);border-radius:24px;padding:30px 26px;text-align:center;box-shadow:0 28px 70px rgba(0,0,0,0.45);">
        <div style="width:62px;height:62px;margin:0 auto 14px;border-radius:50%;background:rgba(251,191,36,0.16);border:1px solid rgba(251,191,36,0.45);display:flex;align-items:center;justify-content:center;font-size:28px;">🛠️</div>
        <h1 style="margin:0 0 10px;font-size:clamp(22px,4vw,30px);color:#fff;">${esc(cfg.title || DEFAULT_CFG.title)}</h1>
        <p style="margin:0;font-size:15px;line-height:1.6;color:#e2e8f0;">${esc(cfg.message || DEFAULT_CFG.message)}</p>
        ${etaHtml}
        <div style="margin-top:22px;display:flex;flex-wrap:wrap;justify-content:center;gap:10px;">
          <button type="button" id="rkMaintRetryBtn" style="padding:10px 16px;border-radius:12px;border:0;background:#2563eb;color:#fff;font-weight:800;cursor:pointer;">Check Again</button>
          <a href="login.html" style="padding:10px 16px;border-radius:12px;border:1px solid rgba(255,255,255,0.3);color:#fff;text-decoration:none;font-weight:700;">Super Admin Login</a>
        </div>
      </div>
    `;

    document.body && document.body.appendChild(ov);
    document.documentElement.style.overflow = "hidden";
    document.body && (document.body.style.overflow = "hidden");

    ov.querySelector("#rkMaintRetryBtn")?.addEventListener("click", () => evaluate(true));
  }

  async function fetchRemoteConfig(db) {
    try {
      if (!db) return null;
      const { data, error } = await db
        .from("site_settings")
        .select("value")
        .eq("key", "maintenance_mode")
        .maybeSingle();
      if (!error && data && data.value && typeof data.value === "object") {
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(data.value)); } catch (_) {}
        return data.value;
      }
    } catch (_) {}
    return null;
  }

  async function evaluate(forceRemote) {
    let cfg = { ...DEFAULT_CFG };
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (cached && typeof cached === "object") cfg = { ...cfg, ...cached };
    } catch (_) {}

    const db = getClient();
    if (forceRemote || db) {
      const remote = await fetchRemoteConfig(db);
      if (remote) cfg = { ...cfg, ...remote };
    }

    const bypassed = cfg.enabled ? await isPrivilegedUser(db, cfg.allow_admin_bypass !== false) : false;
    renderOverlay(cfg, bypassed);
  }

  window.addEventListener("rk:maintenance-updated", (ev) => {
    const cfg = { ...DEFAULT_CFG, ...(ev.detail || {}) };
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(cfg)); } catch (_) {}
    evaluate(false);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => evaluate(true));
  } else {
    evaluate(true);
  }
})();
