/* RK BlogSphere — Login Page Helpdesk Ticket System with Token Allotment */
(() => {
  "use strict";

  const PAGE = (location.pathname.split("/").pop() || "").toLowerCase();
  if (PAGE && PAGE !== "login.html" && !document.querySelector("[data-rk-login-form], #loginForm, form[action*='login']")) {
    // Still allow explicit init if called on login page
    if (PAGE !== "login.html") return;
  }

  const STORAGE_KEY = "rkb_helpdesk_tickets_v1";
  const CATEGORIES = [
    { id: "login_issue", label: "Login / Sign-in Issue" },
    { id: "password_reset", label: "Password Reset / OTP" },
    { id: "username_locked", label: "@Username / Basic Info Locked" },
    { id: "account_suspended", label: "Account Suspended / Disabled" },
    { id: "2fa_mpin", label: "2FA / MPIN Help" },
    { id: "other", label: "Other Support" }
  ];

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);
  }

  function genToken() {
    const now = new Date();
    const ymd = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")
    ].join("");
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `RKB-${ymd}-${rand}`;
  }

  function getClient() {
    if (typeof window.getRKSupabaseClient === "function") return window.getRKSupabaseClient();
    if (window.RK_SUPABASE_CLIENT) return window.RK_SUPABASE_CLIENT;
    if (window.supabase?.createClient && window.BLOGSPHERE_CONFIG?.SUPABASE_URL && window.BLOGSPHERE_CONFIG?.SUPABASE_ANON_KEY) {
      return window.supabase.createClient(window.BLOGSPHERE_CONFIG.SUPABASE_URL, window.BLOGSPHERE_CONFIG.SUPABASE_ANON_KEY);
    }
    return null;
  }

  function saveLocalTicket(ticket) {
    try {
      const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      list.unshift(ticket);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 100)));
    } catch (_) {}
  }

  function injectCss() {
    if (document.getElementById("rkLoginHelpdeskCss")) return;
    const st = document.createElement("style");
    st.id = "rkLoginHelpdeskCss";
    st.textContent = `
      .rk-hd-trigger-wrap {
        margin-top: 14px;
        display: flex;
        justify-content: center;
      }
      .rk-hd-trigger-btn {
        width: 100%;
        padding: 11px 14px;
        border-radius: 12px;
        border: 1px solid #93c5fd;
        background: #eff6ff;
        color: #1d4ed8;
        font-weight: 800;
        font-size: 13.5px;
        cursor: pointer;
      }
      .rk-hd-trigger-btn:hover { background: #dbeafe; }
      .rk-hd-backdrop[hidden] { display: none !important; }
      .rk-hd-backdrop {
        position: fixed; inset: 0; z-index: 99990;
        background: rgba(15, 23, 42, 0.58);
        display: flex; align-items: center; justify-content: center;
        padding: 16px;
      }
      .rk-hd-modal {
        width: min(480px, 100%);
        background: #fff; color: #0f172a;
        border-radius: 20px; padding: 20px;
        box-shadow: 0 24px 60px rgba(15, 23, 42, 0.35);
        font-family: inherit;
      }
      .rk-hd-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
      .rk-hd-head h3 { margin: 0; font-size: 18px; }
      .rk-hd-close { border: 0; background: #f1f5f9; width: 32px; height: 32px; border-radius: 50%; font-size: 18px; cursor: pointer; }
      .rk-hd-label { display: block; font-size: 12.5px; font-weight: 800; margin: 10px 0 5px; color: #1e3a8a; }
      .rk-hd-input, .rk-hd-textarea {
        width: 100%; box-sizing: border-box; padding: 10px 12px;
        border: 1px solid #cbd5e1; border-radius: 11px; font-size: 13.5px;
      }
      .rk-hd-cats { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 6px; }
      .rk-hd-cat {
        border: 1px solid #cbd5e1; background: #f8fafc; color: #0f172a;
        padding: 7px 11px; border-radius: 999px; font-size: 12px; font-weight: 700; cursor: pointer;
      }
      .rk-hd-cat.is-active { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }
      .rk-hd-submit {
        margin-top: 14px; width: 100%; padding: 11px 14px; border: 0;
        border-radius: 12px; background: linear-gradient(135deg,#1d4ed8,#4f46e5);
        color: #fff; font-weight: 800; font-size: 14px; cursor: pointer;
      }
      .rk-hd-ticket-box {
        margin-top: 14px; padding: 12px; border-radius: 12px;
        background: #f0fdf4; border: 1px solid #86efac; color: #14532d; font-size: 13px;
      }
      .rk-hd-error { margin-top: 10px; color: #b91c1c; font-size: 12.5px; font-weight: 700; }
    `;
    document.head.appendChild(st);
  }

  function findLoginAnchor() {
    const form = document.querySelector("form[id*='login' i], form[class*='login' i], #loginForm, form");
    if (form) return form;
    return document.querySelector("main") || document.body;
  }

  function initHelpdesk() {
    if (document.getElementById("rkLoginHelpdeskBtn")) return;
    injectCss();

    // Remove any chatbot elements on login page
    document.querySelectorAll("#rkStylesChatbotRoot, #rkStylesBotRoot, #rkSupportBotRoot").forEach(el => el.remove());

    const anchor = findLoginAnchor();
    const wrap = document.createElement("div");
    wrap.className = "rk-hd-trigger-wrap";
    wrap.innerHTML = `<button type="button" class="rk-hd-trigger-btn" id="rkLoginHelpdeskBtn">🎫 Helpdesk &amp; Support Token</button>`;
    if (anchor && anchor.parentNode && anchor.tagName === "FORM") {
      anchor.insertAdjacentElement("afterend", wrap);
    } else {
      anchor.appendChild(wrap);
    }

    const backdrop = document.createElement("div");
    backdrop.className = "rk-hd-backdrop";
    backdrop.id = "rkHelpdeskBackdrop";
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <div class="rk-hd-modal" role="dialog" aria-modal="true" aria-labelledby="rkHdTitle">
        <div class="rk-hd-head">
          <h3 id="rkHdTitle">Helpdesk Support Request</h3>
          <button type="button" class="rk-hd-close" id="rkHdClose" aria-label="Close">×</button>
        </div>
        <p style="margin:0 0 8px;font-size:13px;color:#475569;">Apni registered email ID daalein, support category chunein, aur Super Admin help ke liye token number paayein.</p>
        <form id="rkHelpdeskForm">
          <label class="rk-hd-label" for="rkHdEmail">Registered Email ID</label>
          <input class="rk-hd-input" id="rkHdEmail" type="email" required placeholder="name@example.com">

          <label class="rk-hd-label">Support Category</label>
          <div class="rk-hd-cats" id="rkHdCats">
            ${CATEGORIES.map((c, i) => `<button type="button" class="rk-hd-cat ${i === 0 ? "is-active" : ""}" data-cat="${esc(c.id)}" data-label="${esc(c.label)}">${esc(c.label)}</button>`).join("")}
          </div>

          <label class="rk-hd-label" for="rkHdMessage">Issue Details (Optional)</label>
          <textarea class="rk-hd-textarea" id="rkHdMessage" rows="3" maxlength="600" placeholder="Apni problem short mein likhein..."></textarea>

          <button type="submit" class="rk-hd-submit" id="rkHdSubmit">Generate Help Token</button>
          <div class="rk-hd-error" id="rkHdError"></div>
          <div class="rk-hd-ticket-box" id="rkHdResult" hidden></div>
        </form>
      </div>
    `;
    document.body.appendChild(backdrop);

    let selectedCat = CATEGORIES[0];
    const openBtn = document.getElementById("rkLoginHelpdeskBtn");
    const closeBtn = document.getElementById("rkHdClose");
    const form = document.getElementById("rkHelpdeskForm");
    const catsEl = document.getElementById("rkHdCats");
    const errEl = document.getElementById("rkHdError");
    const resEl = document.getElementById("rkHdResult");

    const prefillEmail = () => {
      const loginEmail = document.querySelector("input[type='email'], #loginEmail, #email");
      const hdEmail = document.getElementById("rkHdEmail");
      if (loginEmail && hdEmail && loginEmail.value.trim() && !hdEmail.value.trim()) {
        hdEmail.value = loginEmail.value.trim();
      }
    };

    openBtn.addEventListener("click", () => {
      prefillEmail();
      errEl.textContent = "";
      backdrop.hidden = false;
    });
    closeBtn.addEventListener("click", () => { backdrop.hidden = true; });
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) backdrop.hidden = true; });

    catsEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cat]");
      if (!btn) return;
      catsEl.querySelectorAll(".rk-hd-cat").forEach(b => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      selectedCat = { id: btn.dataset.cat, label: btn.dataset.label };
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.textContent = "";
      resEl.hidden = true;

      const email = (document.getElementById("rkHdEmail")?.value || "").trim().toLowerCase();
      const message = (document.getElementById("rkHdMessage")?.value || "").trim();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errEl.textContent = "Kripya valid registered email ID daalein.";
        return;
      }

      const token = genToken();
      const payload = {
        token_number: token,
        email,
        category: selectedCat.id,
        category_label: selectedCat.label,
        message: message || selectedCat.label,
        status: "open",
        created_at: new Date().toISOString()
      };

      const db = getClient();
      let savedRemote = false;
      if (db) {
        try {
          const { error } = await db.from("helpdesk_tickets").insert(payload);
          if (!error) savedRemote = true;
        } catch (_) {}
      }

      saveLocalTicket({ ...payload, synced: savedRemote });

      resEl.innerHTML =
        `<strong>Token Allotted:</strong> <code>${esc(token)}</code><br>` +
        `<strong>Email:</strong> ${esc(email)}<br>` +
        `<strong>Category:</strong> ${esc(selectedCat.label)}<br>` +
        `<strong>Status:</strong> Open (${savedRemote ? "Sent to Super Admin" : "Saved locally — deploy SQL table for live sync"})`;
      resEl.hidden = false;
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initHelpdesk);
  } else {
    initHelpdesk();
  }
})();
