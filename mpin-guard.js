/* RK BlogSphere - 4-Digit MPIN App Lock & Sensitive Action Guard */
(() => {
  "use strict";

  const UNLOCK_KEY = "rkb_mpin_unlocked_uid";
  let overlay = null;
  let activePrompt = null;

  function getDb() {
    return typeof window.getRKSupabaseClient === "function"
      ? window.getRKSupabaseClient()
      : window.RK_SUPABASE_CLIENT || null;
  }

  async function isGlobalMpinPolicyEnabled(db) {
    try {
      const { data, error } = await db
        .from("site_settings")
        .select("value")
        .eq("key", "global_mpin_enabled")
        .maybeSingle();
      if (error || !data) return true; // Default ON unless Super Admin turns it OFF
      const v = data.value;
      if (v === false || String(v).toLowerCase() === "false") return false;
      return true;
    } catch (_) {
      return true;
    }
  }

  async function getMpinStatus() {
    const db = getDb();
    if (!db) return { enabled: false, uid: null, globalEnabled: true };
    try {
      const globalEnabled = await isGlobalMpinPolicyEnabled(db);
      if (!globalEnabled) return { enabled: false, uid: null, globalEnabled: false };

      const { data: sess } = await db.auth.getSession();
      const uid = sess?.session?.user?.id || null;
      if (!uid) return { enabled: false, uid: null, globalEnabled: true };

      const { data, error } = await db
        .from("user_mpin_security")
        .select("is_enabled")
        .eq("user_id", uid)
        .maybeSingle();

      if (error) return { enabled: false, uid, globalEnabled: true };
      return { enabled: Boolean(data?.is_enabled), uid, globalEnabled: true };
    } catch (_) {
      return { enabled: false, uid: null, globalEnabled: true };
    }
  }

  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.id = "rkbMpinOverlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:99999;background:rgba(7,20,48,0.88);backdrop-filter:blur(8px);display:none;align-items:center;justify-content:center;padding:16px;";
    overlay.innerHTML = `
      <div style="width:min(100%,380px);background:#ffffff;color:#102342;border-radius:20px;padding:26px 22px;box-shadow:0 22px 55px rgba(0,0,0,0.38);text-align:center;font-family:inherit;">
        <div style="width:52px;height:52px;margin:0 auto 10px;border-radius:16px;background:linear-gradient(135deg,#172554,#2563eb);color:#fff;display:flex;align-items:center;justify-content:center;font-size:24px;">🔐</div>
        <h3 id="rkbMpinTitle" style="margin:0 0 6px;font-size:20px;font-weight:800;color:#0f2347;">Enter 4-Digit MPIN</h3>
        <p id="rkbMpinSubtitle" style="margin:0 0 18px;font-size:13px;line-height:1.5;color:#526584;">Verify your 4-digit security PIN to continue.</p>
        <input id="rkbMpinInput" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="one-time-code" placeholder="••••"
          style="width:170px;text-align:center;font-size:28px;font-weight:800;letter-spacing:10px;padding:10px 12px;border:2px solid #cbd7ee;border-radius:12px;outline:none;color:#0f2347;background:#f8faff;">
        <p id="rkbMpinError" style="min-height:18px;margin:10px 0 0;font-size:12px;color:#dc2626;font-weight:700;"></p>
        <div style="display:flex;gap:10px;justify-content:center;margin-top:16px;">
          <button id="rkbMpinCancel" type="button" style="padding:10px 16px;border-radius:10px;border:1px solid #cbd7ee;background:#f4f7fc;color:#1e355e;font-weight:700;cursor:pointer;">Cancel</button>
          <button id="rkbMpinSubmit" type="button" style="padding:10px 20px;border-radius:10px;border:0;background:linear-gradient(135deg,#1d4ed8,#2563eb);color:#fff;font-weight:700;cursor:pointer;">Verify MPIN</button>
        </div>
        <div id="rkbMpinLogoutWrap" style="margin-top:14px;display:none;">
          <button id="rkbMpinLogoutBtn" type="button" style="background:none;border:0;color:#64748b;font-size:12px;text-decoration:underline;cursor:pointer;">Sign out instead</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    return overlay;
  }

  function promptMpin({ title = "Enter 4-Digit MPIN", subtitle = "Verify your 4-digit MPIN to continue.", allowCancel = true, showLogout = false } = {}) {
    if (activePrompt) return activePrompt;
    activePrompt = new Promise((resolve) => {
      const box = ensureOverlay();
      const titleEl = box.querySelector("#rkbMpinTitle");
      const subEl = box.querySelector("#rkbMpinSubtitle");
      const input = box.querySelector("#rkbMpinInput");
      const errEl = box.querySelector("#rkbMpinError");
      const cancelBtn = box.querySelector("#rkbMpinCancel");
      const submitBtn = box.querySelector("#rkbMpinSubmit");
      const logoutWrap = box.querySelector("#rkbMpinLogoutWrap");
      const logoutBtn = box.querySelector("#rkbMpinLogoutBtn");

      titleEl.textContent = title;
      subEl.textContent = subtitle;
      input.value = "";
      errEl.textContent = "";
      cancelBtn.style.display = allowCancel ? "inline-block" : "none";
      logoutWrap.style.display = showLogout ? "block" : "none";
      box.style.display = "flex";
      setTimeout(() => input.focus(), 60);

      const cleanup = (result) => {
        box.style.display = "none";
        submitBtn.onclick = null;
        cancelBtn.onclick = null;
        logoutBtn.onclick = null;
        input.onkeydown = null;
        activePrompt = null;
        resolve(result);
      };

      cancelBtn.onclick = () => cleanup(false);
      logoutBtn.onclick = async () => {
        try {
          sessionStorage.removeItem(UNLOCK_KEY);
          const db = getDb();
          if (db) await db.auth.signOut();
        } catch (_) {}
        location.replace("login.html?mode=login");
      };

      const verify = async () => {
        const pin = input.value.trim();
        if (!/^\d{4}$/.test(pin)) {
          errEl.textContent = "Please enter a valid 4-digit MPIN.";
          return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = "Checking...";
        try {
          const db = getDb();
          const { data, error } = await db.rpc("rkb_verify_user_mpin", { p_mpin: pin });
          if (error) throw error;
          if (data === true) {
            cleanup(true);
          } else {
            errEl.textContent = "Incorrect 4-digit MPIN. Try again.";
            input.value = "";
            input.focus();
          }
        } catch (e) {
          errEl.textContent = e.message || "MPIN verification failed.";
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = "Verify MPIN";
        }
      };

      submitBtn.onclick = verify;
      input.onkeydown = (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          verify();
        }
      };
    });
    return activePrompt;
  }

  async function enforceAppLock() {
    const page = location.pathname.split("/").pop() || "index.html";
    if (page === "login.html" || page === "reset-password.html") return;
    const { enabled, uid } = await getMpinStatus();
    if (!enabled || !uid) return;
    if (sessionStorage.getItem(UNLOCK_KEY) === uid) return;

    const ok = await promptMpin({
      title: "App Locked • Enter 4-Digit MPIN",
      subtitle: "Enter your 4-digit MPIN to unlock RK BlogSphere.",
      allowCancel: false,
      showLogout: true
    });
    if (ok) sessionStorage.setItem(UNLOCK_KEY, uid);
  }

  async function confirmSensitiveAction(label = "this sensitive action") {
    const { enabled } = await getMpinStatus();
    if (!enabled) return true;
    return promptMpin({
      title: "Verify 4-Digit MPIN",
      subtitle: `Enter your 4-digit MPIN to authorize ${label}.`,
      allowCancel: true,
      showLogout: false
    });
  }

  function markSessionUnlocked(uid) {
    if (uid) sessionStorage.setItem(UNLOCK_KEY, uid);
  }

  function clearSessionUnlock() {
    sessionStorage.removeItem(UNLOCK_KEY);
  }

  window.RK_MPIN = {
    getStatus: getMpinStatus,
    enforceAppLock,
    confirmAction: confirmSensitiveAction,
    markUnlocked: markSessionUnlocked,
    clearUnlock: clearSessionUnlock
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(enforceAppLock, 350));
  } else {
    setTimeout(enforceAppLock, 350);
  }
})();
