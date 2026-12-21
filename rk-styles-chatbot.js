/* RK BlogSphere — Styles Chatbot (All-in-One Website Features Support + Live Style Themes) */
(() => {
  "use strict";

  const ROOT_ID = "rkStylesChatbotRoot";
  const CSS_ID = "rkStylesChatbotCss";
  const STORAGE_KEY = "rkb_styles_chatbot_history_v1";
  const STYLE_KEY = "rkb_styles_chatbot_theme_v1";

  const STYLE_PRESETS = {
    aurora: { label: "Aurora Glass", badge: "Styles AI · Aurora" },
    vinyl:  { label: "Vinyl Neon",   badge: "Styles AI · Vinyl" },
    sunset: { label: "Sunset Gold",  badge: "Styles AI · Sunset" },
    minimal:{ label: "Clean Light",  badge: "Styles AI · Minimal" }
  };

  const QUICK_CHIPS = [
    { label: "Login & @Username", q: "Login, signup aur instagram style @username kaise kaam karta hai?" },
    { label: "Locked Basic Info", q: "Name, DOB, Gender, State, District edit kyun nahi hote?" },
    { label: "Articles & Media", q: "Article kaise likhein aur cover/body image-video upload kaise karein?" },
    { label: "Gallery & Audio/PDF", q: "Gallery folders, PDF book reader aur audio studio player ke features?" },
    { label: "Footer & QR Logo", q: "Footer social media logos, useful links aur QR center logo kaise set karein?" },
    { label: "2FA / MPIN / Reset", q: "Forgot password, 2FA authenticator aur MPIN lock kaise use karein?" },
    { label: "Super Admin & Roles", q: "Dashboard, Super Admin flash cards, ads aur user management kaise chalate hain?" }
  ];

  const FEATURE_KB = [
    {
      keys: ["login", "signup", "sign in", "register", "username", "@", "instagram", "handle"],
      answer:
        "**Login, Signup & @Username:**\n" +
        "• Sign in ke liye **Email ya `@username`** aur Password daalein (`login.html`).\n" +
        "• Signup mein **Full Name, `@username`, DOB, Gender, State, District** zaroori hain.\n" +
        "• `@username` 3–30 chars (`a-z`, `0-9`, `.`, `_`) ka unique handle hota hai."
    },
    {
      keys: ["basic", "name", "dob", "gender", "state", "district", "locked", "non editable", "edit"],
      answer:
        "**Locked Basic Information:**\n" +
        "• **Full Name, DOB, Gender, State, District** profile (`phase4-account.html`) mein locked dikhte hain.\n" +
        "• Security ke liye inhe **sirf Super Admin** hi User Management (`phase5-users.html`) se edit kar sakte hain."
    },
    {
      keys: ["article", "write", "post", "publish", "cover", "home", "feed", "search", "filter"],
      answer:
        "**Articles & Home Feed:**\n" +
        "• `write.html` se article likhein aur cover/body dono mein image ya video upload karein.\n" +
        "• Home page (`index.html`) par **Featured stories** aur **Latest stories** mein search, category filter aur sort kaam karte hain."
    },
    {
      keys: ["gallery", "pdf", "book", "audio", "player", "video", "fullscreen", "folder", "equalizer", "vinyl"],
      answer:
        "**Gallery, PDF Book Reader & Audio Studio Player:**\n" +
        "• Gallery (`gallery.html`) folder-based media view deti hai.\n" +
        "• **PDF:** Swipe gesture ke saath book-flip reader.\n" +
        "• **Audio:** Live equalizer, spinning vinyl disc, `-10s/+10s` seek, speed (`0.75x–2x`), loop aur themes.\n" +
        "• **Video:** Custom studio controls, fullscreen aur landscape/portrait sizing."
    },
    {
      keys: ["footer", "social", "logo", "useful", "qr", "code", "link"],
      answer:
        "**Footer Socials, Useful Links & QR Logo:**\n" +
        "• Super Admin flash cards se footer mein **Social Media Pages** (original brand logos) aur **Useful Website Links** (logo/favicon) save kiye ja sakte hain.\n" +
        "• Header ke **QR Code** ke center mein website ka current logo automatically show hota hai."
    },
    {
      keys: ["password", "forgot", "reset", "mpin", "2fa", "authenticator", "security", "delete"],
      answer:
        "**Security, MPIN, 2FA & Account Deletion:**\n" +
        "• `login.html` → **Forgot password?** se reset link aata hai.\n" +
        "• `phase4-account.html` → **Account Security** mein 2FA authenticator aur password change milta hai.\n" +
        "• Account delete karne ke liye `DELETE MY ACCOUNT` confirm karein."
    },
    {
      keys: ["super admin", "admin", "dashboard", "role", "ads", "ticker", "flash", "vault", "analytics"],
      answer:
        "**Dashboard, Roles & Super Admin Controls:**\n" +
        "• `dashboard.html` aur `phase5-admin.html` role-based panels dete hain.\n" +
        "• Super Admin ke paas permanent **Gold Tick**, Website Management flash cards, Ads, Running Ticker, Vault aur User Management (`phase5-users.html`) hain."
    },
    {
      keys: ["style", "theme", "chatbot", "ai", "support", "help", "contact"],
      answer:
        "**Styles Chatbot Support:**\n" +
        "• Upar style selector se **Aurora Glass, Vinyl Neon, Sunset Gold, ya Clean Light** switch karein.\n" +
        "• Kisi bhi unresolved issue ke liye [Contact Support](contact.html) ya [FAQ](faq.html) open karein."
    }
  ];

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

  function answerQuery(query) {
    const q = String(query || "").toLowerCase().trim();
    if (!q) return "Kripya apna sawal ya feature ka naam likhein.";

    let best = null;
    let bestScore = 0;
    for (const item of FEATURE_KB) {
      let score = 0;
      for (const kw of item.keys) {
        if (q.includes(kw)) score += kw.includes(" ") ? 2 : 1;
      }
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }
    if (best && bestScore > 0) return best.answer;

    return (
      "Main **RK BlogSphere** ke sabhi features mein help kar sakta hoon:\n" +
      "• **Login / Signup / `@username`**\n" +
      "• **Locked Basic Info** (Super Admin edit)\n" +
      "• **Articles, Gallery, PDF Reader & Audio Player**\n" +
      "• **Footer Logos, QR Center Logo, Ads & 2FA/MPIN**\n\n" +
      "Zyada madad ke liye [Contact Page](contact.html) dekhein."
    );
  }

  function loadHistory() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.slice(-30) : [];
    } catch {
      return [];
    }
  }

  function saveHistory(arr) {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(arr.slice(-30))); } catch {}
  }

  function loadStyleTheme() {
    try {
      const s = localStorage.getItem(STYLE_KEY) || "aurora";
      return STYLE_PRESETS[s] ? s : "aurora";
    } catch {
      return "aurora";
    }
  }

  function saveStyleTheme(t) {
    try { localStorage.setItem(STYLE_KEY, t); } catch {}
  }

  function injectCss() {
    if (document.getElementById(CSS_ID)) return;
    const style = document.createElement("style");
    style.id = CSS_ID;
    style.textContent = `
      #${ROOT_ID} {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 99985;
        font-family: inherit;
      }
      .rk-scb-fab {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 11px 16px;
        border-radius: 999px;
        border: 1px solid rgba(255,255,255,0.28);
        background: linear-gradient(135deg, #0f172a 0%, #3730a3 52%, #7c3aed 100%);
        color: #fff;
        font-size: 13.5px;
        font-weight: 800;
        cursor: pointer;
        box-shadow: 0 14px 32px rgba(55, 48, 163, 0.38);
      }
      .rk-scb-pulse {
        width: 9px; height: 9px; border-radius: 50%;
        background: #4ade80; box-shadow: 0 0 0 3px rgba(74,222,128,0.28);
      }
      .rk-scb-panel {
        position: fixed;
        right: 18px;
        bottom: 72px;
        width: min(380px, calc(100vw - 24px));
        height: min(530px, calc(100vh - 106px));
        border-radius: 22px;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        border: 1px solid rgba(99,102,241,0.28);
        box-shadow: 0 28px 66px rgba(15,23,42,0.34);
        background: rgba(255,255,255,0.97);
        backdrop-filter: blur(14px);
        color: #0f172a;
      }
      .rk-scb-panel[hidden] { display: none !important; }
      .rk-scb-panel[data-scb-theme="aurora"] .rk-scb-head {
        background: linear-gradient(135deg, #0f172a 0%, #312e81 55%, #6d28d9 100%);
        color: #fff;
      }
      .rk-scb-panel[data-scb-theme="vinyl"] .rk-scb-head {
        background: linear-gradient(135deg, #18181b 0%, #831843 55%, #4c1d95 100%);
        color: #fff;
      }
      .rk-scb-panel[data-scb-theme="sunset"] .rk-scb-head {
        background: linear-gradient(135deg, #451a03 0%, #b45309 55%, #c2410c 100%);
        color: #fff;
      }
      .rk-scb-panel[data-scb-theme="minimal"] .rk-scb-head {
        background: #ffffff;
        color: #0f172a;
        border-bottom: 1px solid #e2e8f0;
      }
      .rk-scb-head {
        padding: 12px 14px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .rk-scb-title strong { display: block; font-size: 14px; }
      .rk-scb-title small { display: block; font-size: 11px; opacity: 0.88; }
      .rk-scb-actions { display: flex; align-items: center; gap: 6px; }
      .rk-scb-select {
        border-radius: 9px;
        border: 1px solid rgba(148,163,184,0.45);
        background: rgba(255,255,255,0.92);
        color: #0f172a;
        font-size: 11px;
        font-weight: 700;
        padding: 4px 6px;
        cursor: pointer;
      }
      .rk-scb-btn {
        width: 28px; height: 28px; border-radius: 8px; border: 0;
        background: rgba(148,163,184,0.28); color: inherit;
        font-size: 15px; font-weight: 800; cursor: pointer;
      }
      .rk-scb-msgs {
        flex: 1; overflow-y: auto; padding: 12px;
        background: #f8fafc; display: flex; flex-direction: column; gap: 9px;
      }
      .rk-scb-msg {
        max-width: 88%; padding: 9px 12px; border-radius: 14px;
        font-size: 12.8px; line-height: 1.52;
      }
      .rk-scb-msg.is-bot {
        align-self: flex-start; background: #fff; color: #0f172a;
        border: 1px solid #e2e8f0; border-bottom-left-radius: 4px;
      }
      .rk-scb-msg.is-user {
        align-self: flex-end; background: #2563eb; color: #fff;
        border-bottom-right-radius: 4px;
      }
      .rk-scb-panel[data-scb-theme="vinyl"] .rk-scb-msg.is-user { background: #be185d; }
      .rk-scb-panel[data-scb-theme="sunset"] .rk-scb-msg.is-user { background: #b45309; }
      .rk-scb-link { color: #1d4ed8; font-weight: 700; text-decoration: underline; }
      .rk-scb-chips {
        display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 12px;
        background: #f1f5f9; border-top: 1px solid #e2e8f0;
      }
      .rk-scb-chip {
        border: 1px solid #cbd5e1; background: #fff; color: #1e293b;
        font-size: 11px; font-weight: 700; padding: 5px 9px; border-radius: 999px; cursor: pointer;
      }
      .rk-scb-chip:hover { background: #eef2ff; border-color: #6366f1; color: #3730a3; }
      .rk-scb-form {
        display: flex; gap: 8px; padding: 10px 12px;
        background: #fff; border-top: 1px solid #e2e8f0;
      }
      .rk-scb-input {
        flex: 1; border: 1px solid #cbd5e1; border-radius: 12px;
        padding: 9px 11px; font-size: 13px; outline: none;
      }
      .rk-scb-send {
        border: 0; border-radius: 12px; padding: 9px 14px;
        background: #3730a3; color: #fff; font-size: 13px; font-weight: 800; cursor: pointer;
      }
    `;
    document.head.appendChild(style);
  }

  function initStylesChatbot() {
    if (document.getElementById(ROOT_ID) || !document.body) return;
    injectCss();

    const activeTheme = loadStyleTheme();
    const root = document.createElement("div");
    root.id = ROOT_ID;
    root.innerHTML = `
      <section class="rk-scb-panel" id="rkScbPanel" data-scb-theme="${escHtml(activeTheme)}" hidden aria-label="RK BlogSphere Styles Chatbot">
        <header class="rk-scb-head">
          <div class="rk-scb-title">
            <strong>Styles Chatbot</strong>
            <small id="rkScbBadge">${escHtml(STYLE_PRESETS[activeTheme].badge)} · All Features</small>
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
          ${QUICK_CHIPS.map(c => `<button type="button" class="rk-scb-chip" data-scb-q="${escHtml(c.q)}">${escHtml(c.label)}</button>`).join("")}
        </div>
        <form class="rk-scb-form" id="rkScbForm">
          <input class="rk-scb-input" id="rkScbInput" type="text" maxlength="400" placeholder="Kisi bhi website feature ke liye poochhein..." autocomplete="off">
          <button class="rk-scb-send" type="submit">Send</button>
        </form>
      </section>
      <button type="button" class="rk-scb-fab" id="rkScbToggle" aria-expanded="false" aria-controls="rkScbPanel">
        <span class="rk-scb-pulse" aria-hidden="true"></span>
        <span>Styles Chatbot</span>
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
        history = [{
          role: "bot",
          text: "Namaste! 👋 **RK BlogSphere Styles Chatbot** ready hai. Upar se style badlein aur neeche kisi bhi feature par tap karein."
        }];
      }
      msgsEl.innerHTML = history.map(m =>
        `<div class="rk-scb-msg ${m.role === "user" ? "is-user" : "is-bot"}">${m.role === "user" ? escHtml(m.text) : formatText(m.text)}</div>`
      ).join("");
      msgsEl.scrollTop = msgsEl.scrollHeight;
    }

    function send(text) {
      const clean = String(text || "").trim();
      if (!clean) return;
      history.push({ role: "user", text: clean });
      history.push({ role: "bot", text: answerQuery(clean) });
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
    clearBtn.addEventListener("click", () => {
      history = [];
      saveHistory(history);
      render();
    });
    themeSel.addEventListener("change", () => {
      const val = STYLE_PRESETS[themeSel.value] ? themeSel.value : "aurora";
      panel.dataset.scbTheme = val;
      saveStyleTheme(val);
      if (badgeEl) badgeEl.textContent = `${STYLE_PRESETS[val].badge} · All Features`;
    });
    chipsEl.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-scb-q]");
      if (btn) send(btn.dataset.scbQ);
    });
    formEl.addEventListener("submit", (ev) => {
      ev.preventDefault();
      send(inputEl.value);
    });


  function applyAiBotConfig(rawCfg) {
    const root = document.getElementById(ROOT_ID);
    if (!root) return;
    const cfg = rawCfg && typeof rawCfg === "object" ? rawCfg : {};
    const pageName = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    const hiddenPages = Array.isArray(cfg.hidden_pages) ? cfg.hidden_pages.map(s => String(s).toLowerCase().trim()) : [];
    if (cfg.enabled === false || hiddenPages.includes(pageName)) {
      root.style.display = "none";
      return;
    }
    root.style.display = "";

    const pos = String(cfg.position || "bottom-right").toLowerCase();
    const ox = Math.max(0, Math.min(160, Number(cfg.offset_x ?? 18)));
    const oy = Math.max(0, Math.min(160, Number(cfg.offset_y ?? 18)));
    const panel = root.querySelector("#rkScbPanel");

    root.style.top = root.style.bottom = root.style.left = root.style.right = "auto";
    if (pos.includes("top")) root.style.top = oy + "px"; else root.style.bottom = oy + "px";
    if (pos.includes("left")) root.style.left = ox + "px"; else root.style.right = ox + "px";

    if (panel) {
      panel.style.top = panel.style.bottom = panel.style.left = panel.style.right = "auto";
      if (pos.includes("top")) panel.style.top = (oy + 54) + "px"; else panel.style.bottom = (oy + 54) + "px";
      if (pos.includes("left")) panel.style.left = ox + "px"; else panel.style.right = ox + "px";
    }

    if (cfg.default_style && STYLE_PRESETS[cfg.default_style]) {
      panel.dataset.scbTheme = cfg.default_style;
      const sel = root.querySelector("#rkScbThemeSelect");
      const badge = root.querySelector("#rkScbBadge");
      if (sel) sel.value = cfg.default_style;
      if (badge) badge.textContent = STYLE_PRESETS[cfg.default_style].badge + " · All Features";
    }

    const fabLabel = root.querySelector("#rkScbToggle span:last-child");
    if (fabLabel && cfg.button_label) fabLabel.textContent = cfg.button_label;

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

    loadRemoteAiBotConfig();

    window.RK_STYLES_CHATBOT = {
      open: () => setOpen(true),
      close: () => setOpen(false),
      ask: (q) => { setOpen(true); send(q); },
      setStyle: (t) => {
        if (!STYLE_PRESETS[t]) return;
        themeSel.value = t;
        panel.dataset.scbTheme = t;
        saveStyleTheme(t);
        if (badgeEl) badgeEl.textContent = `${STYLE_PRESETS[t].badge} · All Features`;
      }
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initStylesChatbot);
  } else {
    initStylesChatbot();
  }
})();
