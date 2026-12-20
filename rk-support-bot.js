/* RK BlogSphere — Floating AI Support Chatbot (Self-contained, loads across all pages) */
(() => {
  "use strict";

  const BOT_ID = "rkSupportBotRoot";
  const CSS_ID = "rkSupportBotCss";
  const STORAGE_KEY = "rkb_support_bot_history_v1";

  const QUICK_TOPICS = [
    { label: "Login / Signup issue", q: "Mujhe login ya signup mein problem aa rahi hai" },
    { label: "Edit Name / DOB / State", q: "Mera Name, DOB, Gender, State ya District edit nahi ho raha" },
    { label: "Username (@) rules", q: "Instagram style username kaise banayein?" },
    { label: "Write Article & Upload", q: "Article kaise likhein aur image/video kaise upload karein?" },
    { label: "Gallery / PDF / Audio", q: "Gallery, PDF reader aur audio player kaise use karein?" },
    { label: "Forgot Password / MPIN", q: "Password reset ya MPIN kaise karein?" }
  ];

  const KB_RULES = [
    {
      keys: ["login", "sign in", "signin", "signup", "register", "account create", "registration", "disabled", "suspended"],
      answer:
        "Login ya Signup ke liye:\n" +
        "• **Login:** Aap apna **Email ya `@username`** aur Password daal kar `login.html` se sign in kar sakte hain.\n" +
        "• **Signup:** Create Account tab tabhi dikhta hai jab Super Admin ne registration enable rakha ho.\n" +
        "• **Signup Details:** Account banate waqt Full Name, Username (`@`), DOB, Gender, State aur District bharna zaroori hai.\n" +
        "• Agar account *disabled* ya *suspended* dikhe, toh Contact page se admin ko message bhejein."
    },
    {
      keys: ["name", "dob", "date of birth", "gender", "state", "district", "basic info", "basic details", "edit profile", "locked", "non editable", "change name"],
      answer:
        "Aapki **Basic Information** (Full Name, Date of Birth, Gender, State, District) security ke liye **locked (non-editable)** hoti hai:\n" +
        "• Aap ise apni profile (`phase4-account.html`) mein dekh sakte hain, par khud edit nahi kar sakte.\n" +
        "• Agar kisi detail mein galti ho gayi hai, toh **sirf Super Admin** hi User Management se ise update kar sakte hain.\n" +
        "• Sahi detail bhejne ke liye [Contact Support](contact.html) ka use karein."
    },
    {
      keys: ["username", "handle", "@", "instagram"],
      answer:
        "Instagram-style **`@username`** ke rules:\n" +
        "• Length: **3 se 30 characters**.\n" +
        "• Allowed: lowercase letters (`a-z`), numbers (`0-9`), dot (`.`), aur underscore (`_`).\n" +
        "• Har user ka username **unique** hota hai.\n" +
        "• Ek baar set hone ke baad username change karne ke liye Super Admin se sampark karein."
    },
    {
      keys: ["password", "forgot", "reset", "mpin", "2fa", "authenticator", "otp", "security", "lock"],
      answer:
        "Account Security & Password help:\n" +
        "• **Forgot Password:** `login.html` par apna Email daalein aur **Forgot password?** button dabayein. Reset link inbox/spam mein aayega.\n" +
        "• **Change Password & 2FA:** `phase4-account.html` → **Account Security** section mein jakar password badal sakte hain ya Authenticator App (TOTP) set kar sakte hain.\n" +
        "• **MPIN:** App lock enabled hone par apna 4-digit MPIN daal kar continue karein."
    },
    {
      keys: ["write", "article", "post", "publish", "upload", "image", "video", "cover", "blog"],
      answer:
        "Article likhne aur media upload karne ke liye:\n" +
        "• Header se **Write Article** (`write.html`) open karein (Writer/Author/Editor/Admin/Super Admin role zaroori hai).\n" +
        "• Aap **cover page** aur **article body** dono mein image ya video upload kar sakte hain.\n" +
        "• Published articles home page (`index.html`) ke **Featured** aur **Latest stories** sections mein dikhte hain."
    },
    {
      keys: ["gallery", "pdf", "book", "audio", "player", "music", "equalizer", "fullscreen", "folder"],
      answer:
        "Gallery aur Media Viewers (`gallery.html`):\n" +
        "• Content folders ke andar organize hota hai.\n" +
        "• **PDF Reader:** Swipe gesture se book-flip style mein PDFs padh sakte hain.\n" +
        "• **Audio Studio Player:** Live equalizer, spinning vinyl disc, `-10s/+10s` seek, speed (`0.75x–2x`), loop aur 3 themes (Aurora, Vinyl, Sunset) available hain.\n" +
        "• **Video Viewer:** Fullscreen aur landscape/portrait adaptive sizing supported hai."
    },
    {
      keys: ["bookmark", "save", "like", "comment", "notification", "profile photo", "avatar", "bio", "delete account"],
      answer:
        "My Account (`phase4-account.html`) features:\n" +
        "• Yahan aap apna **Bio**, **Mobile Number**, aur **Profile Photo** (max 5 MB) update kar sakte hain.\n" +
        "• **Bookmarks**, **Comment History**, aur **Notifications** bhi yahin milte hain.\n" +
        "• Account permanently hatane ke liye **Delete my account** section mein `DELETE MY ACCOUNT` type karke confirm karna hota hai."
    },
    {
      keys: ["contact", "support", "help", "admin", "email", "message", "issue", "bug", "error", "problem"],
      answer:
        "Agar aapka issue abhi bhi solve nahi hua hai:\n" +
        "• Kripya page ko **hard refresh (`Ctrl + Shift + R`)** karke ek baar dubara try karein.\n" +
        "• Direct madad ke liye hamare [Contact Page](contact.html) par apna email aur issue details bhej dein — RK BlogSphere team jaldi reply karegi."
    },
    {
      keys: ["hi", "hello", "hey", "namaste", "hlo", "good morning", "good evening"],
      answer:
        "Namaste! 👋 Main **RK BlogSphere AI Support** hoon. Login, Signup, `@username`, Basic Info lock, Articles, Gallery, Audio/PDF player ya kisi bhi website issue ke baare mein poochhein."
    }
  ];

  function getBotReply(userText) {
    const q = String(userText || "").toLowerCase().trim();
    if (!q) return "Kripya apna sawal likhein, main madad karne ke liye taiyar hoon.";

    let bestRule = null;
    let bestScore = 0;
    for (const rule of KB_RULES) {
      let score = 0;
      for (const kw of rule.keys) {
        if (q.includes(kw)) score += kw.includes(" ") ? 2 : 1;
      }
      if (score > bestScore) {
        bestScore = score;
        bestRule = rule;
      }
    }

    if (bestRule && bestScore > 0) return bestRule.answer;

    return (
      "Mujhe is sawal ka exact match nahi mila, par main in topics mein turant help kar sakta hoon:\n" +
      "• **Login / Signup** & **`@username`**\n" +
      "• **Locked Basic Info** (Name, DOB, Gender, State, District)\n" +
      "• **Password Reset / 2FA / MPIN**\n" +
      "• **Write Article** & **Image/Video Upload**\n" +
      "• **Gallery**, **PDF Reader** & **Audio Studio Player**\n\n" +
      "Agar issue alag hai, toh [Contact Page](contact.html) par message bhejein."
    );
  }

  function escHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
  }

  function formatBotText(text) {
    let html = escHtml(text);
    html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
    html = html.replace(/\[([^\]]+)\]\((contact\.html|login\.html|phase4-account\.html|write\.html|gallery\.html|index\.html|faq\.html)\)/g,
      '<a href="$2" class="rk-sb-link">$1</a>');
    html = html.replace(/\n/g, "<br>");
    return html;
  }

  function loadHistory() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(-30) : [];
    } catch {
      return [];
    }
  }

  function saveHistory(list) {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(-30)));
    } catch {}
  }

  function injectCss() {
    if (document.getElementById(CSS_ID)) return;
    const style = document.createElement("style");
    style.id = CSS_ID;
    style.textContent = `
      #${BOT_ID} {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 99980;
        font-family: inherit;
      }
      .rk-sb-fab {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 11px 16px;
        border: 0;
        border-radius: 999px;
        background: linear-gradient(135deg, #1d4ed8 0%, #6d28d9 100%);
        color: #ffffff;
        font-size: 13.5px;
        font-weight: 800;
        cursor: pointer;
        box-shadow: 0 12px 28px rgba(29, 78, 216, 0.36);
        transition: transform 0.16s ease, box-shadow 0.16s ease;
      }
      .rk-sb-fab:hover {
        transform: translateY(-2px);
        box-shadow: 0 16px 32px rgba(29, 78, 216, 0.44);
      }
      .rk-sb-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #4ade80;
        box-shadow: 0 0 0 3px rgba(74, 222, 128, 0.28);
      }
      .rk-sb-panel {
        position: fixed;
        right: 18px;
        bottom: 72px;
        width: min(365px, calc(100vw - 24px));
        height: min(500px, calc(100vh - 108px));
        background: #ffffff;
        color: #0f172a;
        border-radius: 20px;
        border: 1px solid rgba(15, 23, 42, 0.12);
        box-shadow: 0 24px 60px rgba(15, 23, 42, 0.28);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        animation: rkSbPop 0.2s ease-out;
      }
      .rk-sb-panel[hidden] { display: none !important; }
      @keyframes rkSbPop {
        from { opacity: 0; transform: translateY(10px) scale(0.97); }
        to   { opacity: 1; transform: translateY(0) scale(1); }
      }
      .rk-sb-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 13px 15px;
        background: linear-gradient(135deg, #0f2347 0%, #1d4ed8 100%);
        color: #ffffff;
      }
      .rk-sb-head-info {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .rk-sb-avatar {
        width: 34px;
        height: 34px;
        border-radius: 11px;
        background: rgba(255, 255, 255, 0.18);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 17px;
      }
      .rk-sb-head strong { display: block; font-size: 14px; color: #fff; }
      .rk-sb-head small { display: block; font-size: 11px; color: #dbeafe; }
      .rk-sb-head-actions { display: flex; gap: 6px; }
      .rk-sb-icon-btn {
        width: 30px;
        height: 30px;
        border: 0;
        border-radius: 9px;
        background: rgba(255, 255, 255, 0.16);
        color: #ffffff;
        font-size: 15px;
        font-weight: 800;
        cursor: pointer;
      }
      .rk-sb-icon-btn:hover { background: rgba(255, 255, 255, 0.28); }
      .rk-sb-messages {
        flex: 1;
        overflow-y: auto;
        padding: 12px;
        background: #f8fafc;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .rk-sb-msg {
        max-width: 88%;
        padding: 9px 12px;
        border-radius: 14px;
        font-size: 13px;
        line-height: 1.5;
        word-wrap: break-word;
      }
      .rk-sb-msg.is-bot {
        align-self: flex-start;
        background: #ffffff;
        color: #0f172a;
        border: 1px solid #e2e8f0;
        border-bottom-left-radius: 4px;
      }
      .rk-sb-msg.is-user {
        align-self: flex-end;
        background: #1d4ed8;
        color: #ffffff;
        border-bottom-right-radius: 4px;
      }
      .rk-sb-msg code {
        background: #eef2ff;
        color: #3730a3;
        padding: 1px 5px;
        border-radius: 5px;
        font-size: 12px;
      }
      .rk-sb-link {
        color: #1d4ed8;
        font-weight: 700;
        text-decoration: underline;
      }
      .rk-sb-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        padding: 8px 12px;
        background: #f1f5f9;
        border-top: 1px solid #e2e8f0;
      }
      .rk-sb-chip {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #1e293b;
        font-size: 11.5px;
        font-weight: 700;
        padding: 5px 9px;
        border-radius: 999px;
        cursor: pointer;
      }
      .rk-sb-chip:hover {
        background: #eff6ff;
        border-color: #60a5fa;
        color: #1d4ed8;
      }
      .rk-sb-form {
        display: flex;
        gap: 8px;
        padding: 10px 12px;
        background: #ffffff;
        border-top: 1px solid #e2e8f0;
      }
      .rk-sb-input {
        flex: 1;
        border: 1px solid #cbd5e1;
        border-radius: 12px;
        padding: 9px 11px;
        font-size: 13px;
        outline: none;
        color: #0f172a;
        background: #ffffff;
      }
      .rk-sb-input:focus { border-color: #2563eb; }
      .rk-sb-send {
        border: 0;
        border-radius: 12px;
        padding: 9px 14px;
        background: #1d4ed8;
        color: #ffffff;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
      }
      .rk-sb-send:hover { background: #1e40af; }
      @media (max-width: 520px) {
        #${BOT_ID} { right: 12px; bottom: 12px; }
        .rk-sb-panel { right: 12px; bottom: 66px; }
      }
    `;
    document.head.appendChild(style);
  }

  function initSupportBot() {
    if (document.getElementById(BOT_ID) || !document.body) return;
    injectCss();

    const root = document.createElement("div");
    root.id = BOT_ID;
    root.innerHTML = `
      <section class="rk-sb-panel" id="rkSbPanel" hidden aria-label="RK BlogSphere AI Support Chat">
        <header class="rk-sb-head">
          <div class="rk-sb-head-info">
            <div class="rk-sb-avatar" aria-hidden="true">🤖</div>
            <div>
              <strong>RK AI Support</strong>
              <small>Online · Website Help</small>
            </div>
          </div>
          <div class="rk-sb-head-actions">
            <button type="button" class="rk-sb-icon-btn" id="rkSbClear" title="Clear chat" aria-label="Clear chat">↺</button>
            <button type="button" class="rk-sb-icon-btn" id="rkSbClose" title="Close chat" aria-label="Close chat">×</button>
          </div>
        </header>
        <div class="rk-sb-messages" id="rkSbMessages" aria-live="polite"></div>
        <div class="rk-sb-chips" id="rkSbChips">
          ${QUICK_TOPICS.map(t => `<button type="button" class="rk-sb-chip" data-sb-q="${escHtml(t.q)}">${escHtml(t.label)}</button>`).join("")}
        </div>
        <form class="rk-sb-form" id="rkSbForm">
          <input class="rk-sb-input" id="rkSbInput" type="text" maxlength="400" placeholder="Apna website issue likhein..." autocomplete="off">
          <button class="rk-sb-send" type="submit">Send</button>
        </form>
      </section>
      <button type="button" class="rk-sb-fab" id="rkSbToggle" aria-expanded="false" aria-controls="rkSbPanel">
        <span class="rk-sb-dot" aria-hidden="true"></span>
        <span>AI Help</span>
      </button>
    `;
    document.body.appendChild(root);

    const panel = root.querySelector("#rkSbPanel");
    const toggle = root.querySelector("#rkSbToggle");
    const closeBtn = root.querySelector("#rkSbClose");
    const clearBtn = root.querySelector("#rkSbClear");
    const msgHost = root.querySelector("#rkSbMessages");
    const chipsHost = root.querySelector("#rkSbChips");
    const form = root.querySelector("#rkSbForm");
    const input = root.querySelector("#rkSbInput");

    let history = loadHistory();

    function renderMessages() {
      if (!history.length) {
        history = [{
          role: "bot",
          text: "Namaste! 👋 Main **RK BlogSphere AI Support** hoon. Neeche se topic chunein ya apna sawal likhein."
        }];
      }
      msgHost.innerHTML = history.map(m =>
        `<div class="rk-sb-msg ${m.role === "user" ? "is-user" : "is-bot"}">${m.role === "user" ? escHtml(m.text) : formatBotText(m.text)}</div>`
      ).join("");
      msgHost.scrollTop = msgHost.scrollHeight;
    }

    function sendUserMessage(text) {
      const clean = String(text || "").trim();
      if (!clean) return;
      history.push({ role: "user", text: clean });
      const reply = getBotReply(clean);
      history.push({ role: "bot", text: reply });
      saveHistory(history);
      renderMessages();
      input.value = "";
    }

    function setOpen(open) {
      panel.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      if (open) {
        renderMessages();
        setTimeout(() => input?.focus(), 60);
      }
    }

    toggle.addEventListener("click", () => setOpen(panel.hidden));
    closeBtn.addEventListener("click", () => setOpen(false));
    clearBtn.addEventListener("click", () => {
      history = [];
      saveHistory(history);
      renderMessages();
    });
    chipsHost.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-sb-q]");
      if (!btn) return;
      sendUserMessage(btn.dataset.sbQ);
    });
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      sendUserMessage(input.value);
    });

    window.RK_SUPPORT_BOT = {
      open: () => setOpen(true),
      close: () => setOpen(false),
      ask: (q) => { setOpen(true); sendUserMessage(q); }
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSupportBot);
  } else {
    initSupportBot();
  }
})();
