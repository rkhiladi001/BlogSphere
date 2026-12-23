/* RK BlogSphere — Fully Developed Round-Shape Panel-Aware AI Assistant (`rk-styles-chatbot.js`) */
(() => {
  "use strict";

  const ROOT_ID = "rkStylesChatbotRoot";
  const CSS_ID = "rkStylesChatbotCss";
  const STORAGE_KEY = "rkb_styles_chatbot_history_v2";
  const STYLE_KEY = "rkb_styles_chatbot_theme_v2";

  const STYLE_PRESETS = {
    aurora: { label: "Aurora Glass", badge: "Styles AI · Aurora" },
    vinyl:  { label: "Vinyl Neon",   badge: "Styles AI · Vinyl" },
    sunset: { label: "Sunset Gold",  badge: "Styles AI · Sunset" },
    minimal:{ label: "Clean Light",  badge: "Styles AI · Minimal" }
  };

  const PAGE_NAME = (location.pathname.split("/").pop() || "index.html").toLowerCase();

  // Panel definitions with tailored quick actions & executable helpers
  const PANEL_PROFILES = {
    "phase5-admin.html": {
      title: "Super Admin Panel",
      icon: "👑",
      greeting: "Super Admin AI ready hai! Main is panel ke **Website Management**, **Footer Social/Useful Logos**, **Ads**, **Ticker**, **User Mgmt**, aur **AI Bot Control** jaise sabhi kaamon mein turant madad kar sakta hoon.",
      chips: [
        { label: "AI Bot Settings", action: "scroll:#p5-ai-chatbot", reply: "Maine **AI Chatbot & Styles AI Control** section open/focus kar diya hai." },
        { label: "User Management", action: "nav:phase5-users.html", reply: "User Management (`phase5-users.html`) khol raha hoon…" },
        { label: "Save AI Config", action: "click:#p5SaveAiBotConfig", reply: "AI Chatbot settings save karne ka action trigger kar diya hai." },
        { label: "Footer & Logos Guide", q: "footer social logos useful links" }
      ]
    },
    "phase5-users.html": {
      title: "User Management",
      icon: "👥",
      greeting: "User Management AI ready hai! Yahan se aap **Full Name, `@username`, DOB, Gender, State, District** dekh aur (Super Admin hone par) edit, suspend, disable ya role change kar sakte hain.",
      chips: [
        { label: "Refresh Users", action: "click:#umRefresh", reply: "User list refresh kar raha hoon…" },
        { label: "Edit Basic Info", q: "locked basic details super admin edit" },
        { label: "Back to Super Admin", action: "nav:phase5-admin.html", reply: "Super Admin panel par le ja raha hoon…" },
        { label: "Instagram @Username", q: "username instagram handle rules" }
      ]
    },
    "phase4-account.html": {
      title: "My Account Panel",
      icon: "👤",
      greeting: "My Account AI ready hai! Aap yahan apna **Bio**, **Mobile**, **Profile Photo**, **2FA Authenticator**, **Password**, **Bookmarks** aur **Notifications** manage kar sakte hain. Basic Info locked rehti hai.",
      chips: [
        { label: "Account Security", action: "scroll:#p4-security-card", reply: "Account Security (2FA & Password) section par scroll kar diya hai." },
        { label: "Locked Info Help", q: "locked basic details super admin edit" },
        { label: "Open Gallery", action: "nav:gallery.html", reply: "Gallery khol raha hoon…" },
        { label: "Refresh Alerts", action: "click:#p4-refresh-notifications", reply: "Notifications refresh kar raha hoon…" }
      ]
    },
    "gallery.html": {
      title: "Gallery & Media Studio",
      icon: "🎧",
      greeting: "Gallery Studio AI ready hai! Yahan aap **Folders**, **Audio Studio Player** (live equalizer + vinyl spin), **PDF Book Reader** (swipe flip), aur **Video Player** use kar sakte hain.",
      chips: [
        { label: "Refresh Gallery", action: "click:#rkg-refresh", reply: "Gallery refresh kar raha hoon…" },
        { label: "Audio Player Features", q: "audio studio player equalizer vinyl" },
        { label: "PDF Reader Help", q: "pdf book reader swipe" },
        { label: "Go to Home", action: "nav:index.html", reply: "Home page khol raha hoon…" }
      ]
    },
    "write.html": {
      title: "Article Studio",
      icon: "✍️",
      greeting: "Article Studio AI ready hai! Yahan se aap naya article likh sakte hain, cover aur body mein **image/video** upload kar sakte hain, aur publish kar sakte hain.",
      chips: [
        { label: "Upload Image/Video", q: "article image video upload cover" },
        { label: "View Home Feed", action: "nav:index.html", reply: "Home page articles feed khol raha hoon…" },
        { label: "Open Dashboard", action: "nav:dashboard.html", reply: "Dashboard khol raha hoon…" },
        { label: "Need Help?", q: "contact support" }
      ]
    },
    "dashboard.html": {
      title: "Member Dashboard",
      icon: "📊",
      greeting: "Dashboard AI ready hai! Apne role ke hisaab se aap yahan se **Write Article**, **My Account**, **Gallery**, ya **Super Admin** panels par ja sakte hain.",
      chips: [
        { label: "Write Article", action: "nav:write.html", reply: "Article Studio khol raha hoon…" },
        { label: "My Account", action: "nav:phase4-account.html", reply: "My Account panel khol raha hoon…" },
        { label: "Open Gallery", action: "nav:gallery.html", reply: "Gallery khol raha hoon…" },
        { label: "Super Admin", action: "nav:phase5-admin.html", reply: "Super Admin panel khol raha hoon…" }
      ]
    },
    "login.html": {
      title: "Login & Signup",
      icon: "🔐",
      greeting: "Login/Signup AI ready hai! Sign in ke liye **Email ya `@username`** use karein. Naye account ke liye **Full Name, `@username`, DOB, Gender, State, District** zaroori hain.",
      chips: [
        { label: "Username (@) Rules", q: "username instagram handle rules" },
        { label: "Forgot Password", action: "click:#forgotPassword", reply: "Pehle apna email daalein, phir **Forgot password?** reset link bhej dega." },
        { label: "Why Locked Details?", q: "locked basic details super admin edit" },
        { label: "Back to Home", action: "nav:index.html", reply: "Home page khol raha hoon…" }
      ]
    },
    "default": {
      title: "RK BlogSphere",
      icon: "🤖",
      greeting: "Namaste! Main **RK BlogSphere Round AI Assistant** hoon. Jis panel ko aap login karke kholenge, main uske sabhi kaamon mein aapki madad karunga.",
      chips: [
        { label: "Login / Signup", action: "nav:login.html", reply: "Login page khol raha hoon…" },
        { label: "My Account", action: "nav:phase4-account.html", reply: "My Account khol raha hoon…" },
        { label: "Write Article", action: "nav:write.html", reply: "Article Studio khol raha hoon…" },
        { label: "Gallery & Audio", action: "nav:gallery.html", reply: "Gallery & Audio Studio khol raha hoon…" },
        { label: "Dashboard", action: "nav:dashboard.html", reply: "Dashboard khol raha hoon…" }
      ]
    }
  };

  const FEATURE_KB = [
    {
      keys: ["login", "signup", "sign in", "register", "account create"],
      answer: "**Login & Signup:**\n• `login.html` par Email ya `@username` se sign in karein.\n• Signup mein **Full Name, `@username`, DOB, Gender, State, District** bharna zaroori hai."
    },
    {
      keys: ["username", "instagram", "handle", "@"],
      answer: "**Instagram-style `@username` Rules:**\n• Length: **3–30 characters**.\n• Allowed: lowercase `a-z`, `0-9`, dot (`.`), aur underscore (`_`).\n• Har account ka `@username` unique hota hai."
    },
    {
      keys: ["basic", "name", "dob", "gender", "state", "district", "locked", "non editable", "super admin edit"],
      answer: "**Locked Basic Information:**\n• **Full Name, DOB, Gender, State, District** user profile (`phase4-account.html`) mein locked show hote hain.\n• Inhe **sirf Super Admin** hi User Management (`phase5-users.html`) se edit kar sakte hain."
    },
    {
      keys: ["article", "write", "post", "publish", "cover", "image", "video", "upload", "home", "feed"],
      answer: "**Articles & Home Feed:**\n• `write.html` se article likhein aur cover/body dono mein image ya video upload karein.\n• Home page (`index.html`) ke Featured aur Latest sections mein search, filter aur sort available hain."
    },
    {
      keys: ["gallery", "pdf", "book", "swipe", "audio", "studio", "player", "equalizer", "vinyl", "fullscreen"],
      answer: "**Gallery, Audio Studio & PDF Reader:**\n• **Audio Player:** Live equalizer, spinning vinyl disc, `-10s/+10s` seek, speed (`0.75x–2x`), loop aur 3 themes.\n• **PDF Reader:** Book-flip swipe reader.\n• **Video Player:** Fullscreen aur responsive controls."
    },
    {
      keys: ["footer", "social", "logo", "useful", "qr", "code"],
      answer: "**Footer Logos & QR Center Logo:**\n• Super Admin panel se footer mein **Social Media Pages** (original logos) aur **Useful Links** (website logos) manage hote hain.\n• Header ke **QR Code** ke center mein current website logo automatically draw hota hai."
    },
    {
      keys: ["password", "forgot", "reset", "mpin", "2fa", "authenticator", "security", "delete"],
      answer: "**Security, 2FA, MPIN & Reset:**\n• `login.html` → **Forgot password?** se reset link milta hai.\n• `phase4-account.html` → **Account Security** mein 2FA aur password change milta hai."
    },
    {
      keys: ["contact", "support", "help", "admin", "error", "bug", "problem", "issue"],
      answer: "**Support & Escalation:**\n• Ek baar hard refresh (`Ctrl + Shift + R`) try karein.\n• Direct help ke liye [Contact Page](contact.html) par apna issue bhej dein."
    }
  ];

  function getActivePanel() {
    return PANEL_PROFILES[PAGE_NAME] || PANEL_PROFILES.default;
  }

  function escHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
  }

  function formatText(text) {
    let html = escHtml(text);
    html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
    html = html.replace(
      /\[([^\]]+)\]\((contact\.html|faq\.html|login\.html|phase4-account\.html|phase5-admin\.html|phase5-users\.html|write\.html|gallery\.html|index\.html|dashboard\.html)\)/g,
      '<a href="$2" class="rk-scb-link">$1</a>'
    );
    html = html.replace(/\n/g, "<br>");
    return html;
  }

  function executeAction(action) {
    if (!action) return;
    if (action.startsWith("nav:")) {
      const target = action.slice(4).trim();
      setTimeout(() => { location.href = target; }, 350);
    } else if (action.startsWith("scroll:")) {
      const sel = action.slice(7).trim();
      const el = document.querySelector(sel);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (action.startsWith("click:")) {
      const sel = action.slice(6).trim();
      const el = document.querySelector(sel);
      if (el) el.click();
    }
  }

  function answerQuery(query) {
    const q = String(query || "").toLowerCase().trim();
    if (!q) return "Kripya apna sawal ya command likhein.";

    // Smart natural-language navigation/commands
    if (/open\s+(user|users|member)/.test(q) || q.includes("user management kholo")) {
      executeAction("nav:phase5-users.html");
      return "User Management (`phase5-users.html`) open kar raha hoon…";
    }
    if (/open\s+super\s*admin/.test(q) || q.includes("admin panel kholo")) {
      executeAction("nav:phase5-admin.html");
      return "Super Admin panel (`phase5-admin.html`) open kar raha hoon…";
    }
    if (/open\s+gallery|audio player kholo|pdf kholo/.test(q)) {
      executeAction("nav:gallery.html");
      return "Gallery & Media Studio (`gallery.html`) open kar raha hoon…";
    }
    if (/open\s+account|profile kholo|my account/.test(q)) {
      executeAction("nav:phase4-account.html");
      return "My Account (`phase4-account.html`) open kar raha hoon…";
    }
    if (/write article|article likh/.test(q)) {
      executeAction("nav:write.html");
      return "Article Studio (`write.html`) open kar raha hoon…";
    }
    if (/open\s+dashboard|dashboard kholo/.test(q)) {
      executeAction("nav:dashboard.html");
      return "Dashboard (`dashboard.html`) open kar raha hoon…";
    }
    if (/home\s*page|home kholo/.test(q)) {
      executeAction("nav:index.html");
      return "Home page (`index.html`) open kar raha hoon…";
    }

    let best = null, bestScore = 0;
    for (const item of FEATURE_KB) {
      let score = 0;
      for (const kw of item.keys) {
        if (q.includes(kw)) score += kw.includes(" ") ? 2 : 1;
      }
      if (score > bestScore) { bestScore = score; best = item; }
    }
    if (best && bestScore > 0) return best.answer;

    const panel = getActivePanel();
    return (
      `Aap abhi **${panel.title}** panel par hain. Main in kaamon mein help kar sakta hoon:\n` +
      `• **Commands:** "open user management", "open gallery", "write article", "open account", "open super admin"\n` +
      `• **Help:** Login/` + "`@username`" + `, Locked Basic Info, Articles, Audio/PDF Player, Footer/QR Logos, 2FA/MPIN.\n\n` +
      `Direct help ke liye [Contact Page](contact.html) dekhein.`
    );
  }

  function loadHistory() {
    try {
      const arr = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(arr) ? arr.slice(-30) : [];
    } catch { return []; }
  }
  function saveHistory(arr) {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(arr.slice(-30))); } catch {}
  }
  function loadStyleTheme() {
    try {
      const s = localStorage.getItem(STYLE_KEY) || "aurora";
      return STYLE_PRESETS[s] ? s : "aurora";
    } catch { return "aurora"; }
  }
  function saveStyleTheme(t) {
    try { localStorage.setItem(STYLE_KEY, t); } catch {}
  }

  function injectCss() {
    if (document.getElementById(CSS_ID)) return;
    const style = document.createElement("style");
    style.id = CSS_ID;
    style.textContent = `
      @keyframes rkRoundAiPulse {
        0%, 100% { box-shadow: 0 12px 28px rgba(79,70,229,0.42), 0 0 0 0 rgba(124,58,237,0.4); }
        50%      { box-shadow: 0 16px 36px rgba(79,70,229,0.52), 0 0 0 10px rgba(124,58,237,0); }
      }
      #${ROOT_ID} {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 99985;
        font-family: inherit;
      }
      /* Round circular AI floating button */
      .rk-scb-fab {
        width: 58px;
        height: 58px;
        padding: 0;
        border-radius: 50%;
        border: 2px solid rgba(255, 255, 255, 0.72);
        background: linear-gradient(135deg, #0f172a 0%, #3730a3 50%, #7c3aed 100%);
        color: #ffffff;
        font-size: 25px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        position: relative;
        cursor: pointer;
        animation: rkRoundAiPulse 3s ease-in-out infinite;
        transition: transform 0.18s ease;
      }
      .rk-scb-fab:hover { transform: scale(1.08); }
      .rk-scb-fab:active { transform: scale(0.95); }
      .rk-scb-online-dot {
        position: absolute;
        right: 2px;
        bottom: 2px;
        width: 13px;
        height: 13px;
        border-radius: 50%;
        background: #22c55e;
        border: 2px solid #ffffff;
      }
      .rk-scb-panel {
        position: fixed;
        right: 18px;
        bottom: 86px;
        width: min(385px, calc(100vw - 24px));
        height: min(545px, calc(100vh - 114px));
        border-radius: 24px;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        border: 1px solid rgba(99,102,241,0.3);
        box-shadow: 0 28px 66px rgba(15,23,42,0.36);
        background: rgba(255,255,255,0.97);
        backdrop-filter: blur(14px);
        color: #0f172a;
      }
      .rk-scb-panel[hidden] { display: none !important; }
      .rk-scb-panel[data-scb-theme="aurora"] .rk-scb-head { background: linear-gradient(135deg, #0f172a 0%, #312e81 55%, #6d28d9 100%); color: #fff; }
      .rk-scb-panel[data-scb-theme="vinyl"]  .rk-scb-head { background: linear-gradient(135deg, #18181b 0%, #831843 55%, #4c1d95 100%); color: #fff; }
      .rk-scb-panel[data-scb-theme="sunset"] .rk-scb-head { background: linear-gradient(135deg, #451a03 0%, #b45309 55%, #c2410c 100%); color: #fff; }
      .rk-scb-panel[data-scb-theme="minimal"] .rk-scb-head { background: #fff; color: #0f172a; border-bottom: 1px solid #e2e8f0; }
      .rk-scb-head {
        padding: 12px 14px;
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
      }
      .rk-scb-head-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
      .rk-scb-head-orb {
        width: 34px; height: 34px; border-radius: 50%;
        background: rgba(255,255,255,0.2);
        display: flex; align-items: center; justify-content: center;
        font-size: 17px; flex-shrink: 0;
      }
      .rk-scb-title strong { display: block; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .rk-scb-title small { display: block; font-size: 11px; opacity: 0.88; }
      .rk-scb-actions { display: flex; align-items: center; gap: 6px; }
      .rk-scb-select {
        border-radius: 9px; border: 1px solid rgba(148,163,184,0.45);
        background: rgba(255,255,255,0.94); color: #0f172a;
        font-size: 11px; font-weight: 700; padding: 4px 6px; cursor: pointer;
      }
      .rk-scb-btn {
        width: 28px; height: 28px; border-radius: 50%; border: 0;
        background: rgba(148,163,184,0.28); color: inherit;
        font-size: 15px; font-weight: 800; cursor: pointer;
      }
      .rk-scb-msgs {
        flex: 1; overflow-y: auto; padding: 12px;
        background: #f8fafc; display: flex; flex-direction: column; gap: 9px;
      }
      .rk-scb-msg {
        max-width: 88%; padding: 9px 12px; border-radius: 15px;
        font-size: 12.8px; line-height: 1.52; word-wrap: break-word;
      }
      .rk-scb-msg.is-bot { align-self: flex-start; background: #fff; color: #0f172a; border: 1px solid #e2e8f0; border-bottom-left-radius: 4px; }
      .rk-scb-msg.is-user { align-self: flex-end; background: #2563eb; color: #fff; border-bottom-right-radius: 4px; }
      .rk-scb-panel[data-scb-theme="vinyl"] .rk-scb-msg.is-user { background: #be185d; }
      .rk-scb-panel[data-scb-theme="sunset"] .rk-scb-msg.is-user { background: #b45309; }
      .rk-scb-link { color: #1d4ed8; font-weight: 700; text-decoration: underline; }
      .rk-scb-chips {
        display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 12px;
        background: #f1f5f9; border-top: 1px solid #e2e8f0;
      }
      .rk-scb-chip {
        border: 1px solid #cbd5e1; background: #fff; color: #1e293b;
        font-size: 11px; font-weight: 700; padding: 5px 10px; border-radius: 999px; cursor: pointer;
      }
      .rk-scb-chip:hover { background: #eef2ff; border-color: #6366f1; color: #3730a3; }
      .rk-scb-form { display: flex; gap: 8px; padding: 10px 12px; background: #fff; border-top: 1px solid #e2e8f0; }
      .rk-scb-input { flex: 1; border: 1px solid #cbd5e1; border-radius: 999px; padding: 9px 14px; font-size: 13px; outline: none; }
      .rk-scb-send { border: 0; border-radius: 999px; padding: 9px 15px; background: linear-gradient(135deg,#2563eb,#6d28d9); color: #fff; font-size: 13px; font-weight: 800; cursor: pointer; }
    `;
    document.head.appendChild(style);
  }

  function applyAiBotConfig(rawCfg) {
    const root = document.getElementById(ROOT_ID);
    if (!root) return;
    const cfg = rawCfg && typeof rawCfg === "object" ? rawCfg : {};
    const hiddenPages = Array.isArray(cfg.hidden_pages) ? cfg.hidden_pages.map(s => String(s).toLowerCase().trim()) : [];
    if (cfg.enabled === false || hiddenPages.includes(PAGE_NAME)) {
      root.style.display = "none";
      return;
    }
    root.style.display = "";

    const pos = String(cfg.position || "bottom-right").toLowerCase();
    const ox = Math.max(0, Math.min(160, Number(cfg.offset_x ?? 18)));
    const oy = Math.max(0, Math.min(160, Number(cfg.offset_y ?? 18)));
    const panel = root.querySelector("#rkScbPanel");
    const fab = root.querySelector("#rkScbToggle");

    root.style.top = root.style.bottom = root.style.left = root.style.right = "auto";
    if (pos.includes("top")) root.style.top = oy + "px"; else root.style.bottom = oy + "px";
    if (pos.includes("left")) root.style.left = ox + "px"; else root.style.right = ox + "px";

    if (panel) {
      panel.style.top = panel.style.bottom = panel.style.left = panel.style.right = "auto";
      if (pos.includes("top")) panel.style.top = (oy + 68) + "px"; else panel.style.bottom = (oy + 68) + "px";
      if (pos.includes("left")) panel.style.left = ox + "px"; else panel.style.right = ox + "px";
    }

    if (cfg.default_style && STYLE_PRESETS[cfg.default_style] && panel) {
      panel.dataset.scbTheme = cfg.default_style;
      const sel = root.querySelector("#rkScbThemeSelect");
      const badge = root.querySelector("#rkScbBadge");
      if (sel) sel.value = cfg.default_style;
      if (badge) badge.textContent = `${STYLE_PRESETS[cfg.default_style].badge} · ${getActivePanel().title}`;
    }

    if (fab && cfg.button_label) {
      fab.title = cfg.button_label;
      fab.setAttribute("aria-label", cfg.button_label);
    }

    const f = cfg.features || {};
    const selWrap = root.querySelector("#rkScbThemeSelect");
    const chipsWrap = root.querySelector("#rkScbChips");
    if (selWrap) selWrap.style.display = f.style_switcher === false ? "none" : "";
    if (chipsWrap) chipsWrap.style.display = f.quick_replies === false ? "none" : "";
  }

  async function loadRemoteAiBotConfig() {
    try {
      const cached = localStorage.getItem("rk_ai_bot_config");
      if (cached) applyAiBotConfig(JSON.parse(cached));
    } catch (_) {}
    try {
      const db = typeof window.getRKSupabaseClient === "function" ? window.getRKSupabaseClient() : window.RK_SUPABASE_CLIENT;
      if (!db) return;
      const { data, error } = await db.from("site_settings").select("value").eq("key", "ai_bot_config").maybeSingle();
      if (!error && data?.value) {
        applyAiBotConfig(data.value);
        try { localStorage.setItem("rk_ai_bot_config", JSON.stringify(data.value)); } catch (_) {}
      }
    } catch (_) {}
  }

  window.addEventListener("rk:ai-bot-config-updated", (ev) => applyAiBotConfig(ev.detail || {}));

  function initStylesChatbot() {
    if (document.getElementById(ROOT_ID) || !document.body) return;
    injectCss();

    const panelMeta = getActivePanel();
    const activeTheme = loadStyleTheme();
    const root = document.createElement("div");
    root.id = ROOT_ID;
    root.innerHTML = `
      <section class="rk-scb-panel" id="rkScbPanel" data-scb-theme="${escHtml(activeTheme)}" hidden aria-label="RK BlogSphere AI Assistant">
        <header class="rk-scb-head">
          <div class="rk-scb-head-left">
            <div class="rk-scb-head-orb" aria-hidden="true">${panelMeta.icon}</div>
            <div class="rk-scb-title">
              <strong>RK AI Assistant</strong>
              <small id="rkScbBadge">${escHtml(STYLE_PRESETS[activeTheme].badge)} · ${escHtml(panelMeta.title)}</small>
            </div>
          </div>
          <div class="rk-scb-actions">
            <select class="rk-scb-select" id="rkScbThemeSelect" aria-label="Chatbot style">
              ${Object.entries(STYLE_PRESETS).map(([k, v]) => `<option value="${k}" ${k === activeTheme ? "selected" : ""}>${escHtml(v.label)}</option>`).join("")}
            </select>
            <button type="button" class="rk-scb-btn" id="rkScbClear" title="Clear chat" aria-label="Clear chat">↺</button>
            <button type="button" class="rk-scb-btn" id="rkScbClose" title="Close chat" aria-label="Close chat">×</button>
          </div>
        </header>
        <div class="rk-scb-msgs" id="rkScbMsgs" aria-live="polite"></div>
        <div class="rk-scb-chips" id="rkScbChips">
          ${panelMeta.chips.map((c, i) => `<button type="button" class="rk-scb-chip" data-scb-idx="${i}">${escHtml(c.label)}</button>`).join("")}
        </div>
        <form class="rk-scb-form" id="rkScbForm">
          <input class="rk-scb-input" id="rkScbInput" type="text" maxlength="400" placeholder="Kisi bhi panel action ya sawal likhein..." autocomplete="off">
          <button class="rk-scb-send" type="submit">Send</button>
        </form>
      </section>
      <button type="button" class="rk-scb-fab" id="rkScbToggle" title="RK AI Assistant" aria-label="Open RK AI Assistant" aria-expanded="false" aria-controls="rkScbPanel">
        <span aria-hidden="true">🤖</span>
        <span class="rk-scb-online-dot" aria-hidden="true"></span>
      </button>
    `;
    document.body.appendChild(root);

    const panel = root.querySelector("#rkScbPanel");
    const toggle = root.querySelector("#rkScbToggle");
    const closeBtn = root.querySelector("#rkScbClose");
    const clearBtn = root.querySelector("#rkScbClear");
    const themeSel = root.querySelector("#rkScbThemeSelect");
    const badgeEl = root.querySelector("#rkScbBadge");
    const msgsEl = root.querySelector("#rkScbMsgs");
    const chipsEl = root.querySelector("#rkScbChips");
    const formEl = root.querySelector("#rkScbForm");
    const inputEl = root.querySelector("#rkScbInput");

    let history = loadHistory();

    function render() {
      if (!history.length) {
        history = [{ role: "bot", text: panelMeta.greeting }];
      }
      msgsEl.innerHTML = history.map(m =>
        `<div class="rk-scb-msg ${m.role === "user" ? "is-user" : "is-bot"}">${m.role === "user" ? escHtml(m.text) : formatText(m.text)}</div>`
      ).join("");
      msgsEl.scrollTop = msgsEl.scrollHeight;
    }

    function send(text, directReply) {
      const clean = String(text || "").trim();
      if (!clean) return;
      history.push({ role: "user", text: clean });
      history.push({ role: "bot", text: directReply || answerQuery(clean) });
      saveHistory(history);
      render();
      inputEl.value = "";
    }

    function setOpen(open) {
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      if (open) {
        render();
        setTimeout(() => inputEl?.focus(), 60);
      }
    }

    toggle.addEventListener("click", () => setOpen(panel.hidden));
    closeBtn.addEventListener("click", () => setOpen(false));
    clearBtn.addEventListener("click", () => { history = []; saveHistory(history); render(); });
    themeSel.addEventListener("change", () => {
      const val = STYLE_PRESETS[themeSel.value] ? themeSel.value : "aurora";
      panel.dataset.scbTheme = val;
      saveStyleTheme(val);
      if (badgeEl) badgeEl.textContent = `${STYLE_PRESETS[val].badge} · ${panelMeta.title}`;
    });
    chipsEl.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-scb-idx]");
      if (!btn) return;
      const chip = panelMeta.chips[Number(btn.dataset.scbIdx)];
      if (!chip) return;
      if (chip.action) {
        send(chip.label, chip.reply || "Done!");
        executeAction(chip.action);
      } else {
        send(chip.label, answerQuery(chip.q || chip.label));
      }
    });
    formEl.addEventListener("submit", (ev) => {
      ev.preventDefault();
      send(inputEl.value);
    });

    loadRemoteAiBotConfig();

    window.RK_STYLES_CHATBOT = {
      open: () => setOpen(true),
      close: () => setOpen(false),
      ask: (q) => { setOpen(true); send(q); },
      exec: (action) => executeAction(action),
      applyConfig: applyAiBotConfig
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initStylesChatbot);
  } else {
    initStylesChatbot();
  }
})();
