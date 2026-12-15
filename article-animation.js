/* RK BlogSphere - Article Content Animation Engine (v2) */
(() => {
  "use strict";

  const STORAGE_KEY = "rkb_article_content_anim_v2";

  const PRESETS = [
    { id: "fade-up", label: "Smooth Fade Up" },
    { id: "slide-reveal", label: "Slide Reveal" },
    { id: "type-glow", label: "Soft Glow Pulse" },
    { id: "float-gentle", label: "Gentle Float" },
    { id: "zoom-focus", label: "Zoom Focus" },
    { id: "bounce-in", label: "Soft Pop In" },
    { id: "none", label: "None (Static)" }
  ];

  const SPEEDS = {
    fast: "0.45s",
    medium: "0.78s",
    slow: "1.25s"
  };

  function getPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        return {
          effect: PRESETS.some(x => x.id === p.effect) ? p.effect : "fade-up",
          speed: SPEEDS[p.speed] ? p.speed : "medium",
          mode: ["stagger", "whole"].includes(p.mode) ? p.mode : "stagger"
        };
      }
    } catch (_) {}
    return { effect: "fade-up", speed: "medium", mode: "stagger" };
  }

  function savePrefs(prefs) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch (_) {}
  }

  function ensureStyle() {
    let st = document.getElementById("rkArticleAnimEngineStyle");
    if (!st) {
      st = document.createElement("style");
      st.id = "rkArticleAnimEngineStyle";
      document.head.appendChild(st);
    }
    st.textContent = `
      .rk-art-anim-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin: 14px 0 18px;
        padding: 10px 14px;
        border-radius: 14px;
        background: linear-gradient(135deg, rgba(239,246,255,0.96), rgba(243,232,255,0.96));
        border: 1px solid #c7d2fe;
        box-shadow: 0 4px 14px rgba(15, 35, 71, 0.08);
        font-size: 12.5px;
        color: #0f2347;
      }
      .rk-art-anim-toolbar-group {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .rk-art-anim-toolbar label {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-weight: 700;
        color: #1e355e;
      }
      .rk-art-anim-toolbar select {
        padding: 5px 10px;
        border-radius: 9px;
        border: 1px solid #93c5fd;
        background: #ffffff;
        color: #0f2347;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      .rk-art-anim-apply-btn {
        padding: 6px 13px;
        border-radius: 9px;
        border: 0;
        background: linear-gradient(135deg, #1d4ed8, #4f46e5);
        color: #ffffff;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
      }
      .rk-art-anim-apply-btn:hover { filter: brightness(1.06); }

      @keyframes rkAnimFadeUp {
        0%   { opacity: 0; transform: translate3d(0, 22px, 0); }
        100% { opacity: 1; transform: translate3d(0, 0, 0); }
      }
      @keyframes rkAnimSlideReveal {
        0%   { opacity: 0; transform: translate3d(-26px, 0, 0); }
        100% { opacity: 1; transform: translate3d(0, 0, 0); }
      }
      @keyframes rkAnimTypeGlow {
        0%, 100% { opacity: 1; text-shadow: 0 0 0 rgba(37, 99, 235, 0); }
        50%      { opacity: 0.95; text-shadow: 0 0 12px rgba(37, 99, 235, 0.35); }
      }
      @keyframes rkAnimFloatGentle {
        0%, 100% { transform: translate3d(0, 0, 0); }
        50%      { transform: translate3d(0, -6px, 0); }
      }
      @keyframes rkAnimZoomFocus {
        0%   { opacity: 0; transform: scale(0.94); }
        100% { opacity: 1; transform: scale(1); }
      }
      @keyframes rkAnimBounceIn {
        0%   { opacity: 0; transform: scale(0.9); }
        65%  { opacity: 1; transform: scale(1.02); }
        100% { opacity: 1; transform: scale(1); }
      }

      .rk-ac-item {
        will-change: transform, opacity;
      }
      .rk-ac-effect-fade-up {
        animation: rkAnimFadeUp var(--rk-ac-dur, 0.78s) cubic-bezier(0.22, 1, 0.36, 1) var(--rk-ac-delay, 0ms) both;
      }
      .rk-ac-effect-slide-reveal {
        animation: rkAnimSlideReveal var(--rk-ac-dur, 0.78s) cubic-bezier(0.22, 1, 0.36, 1) var(--rk-ac-delay, 0ms) both;
      }
      .rk-ac-effect-type-glow {
        animation: rkAnimTypeGlow calc(var(--rk-ac-dur, 0.78s) * 2) ease-in-out var(--rk-ac-delay, 0ms) infinite;
      }
      .rk-ac-effect-float-gentle {
        animation: rkAnimFloatGentle calc(var(--rk-ac-dur, 0.78s) * 2.4) ease-in-out var(--rk-ac-delay, 0ms) infinite;
      }
      .rk-ac-effect-zoom-focus {
        animation: rkAnimZoomFocus var(--rk-ac-dur, 0.78s) cubic-bezier(0.22, 1, 0.36, 1) var(--rk-ac-delay, 0ms) both;
      }
      .rk-ac-effect-bounce-in {
        animation: rkAnimBounceIn var(--rk-ac-dur, 0.78s) cubic-bezier(0.22, 1, 0.36, 1) var(--rk-ac-delay, 0ms) both;
      }
    `;
  }

  function clearClasses(el) {
    el.classList.remove(
      "rk-ac-item",
      "rk-ac-effect-fade-up",
      "rk-ac-effect-slide-reveal",
      "rk-ac-effect-type-glow",
      "rk-ac-effect-float-gentle",
      "rk-ac-effect-zoom-focus",
      "rk-ac-effect-bounce-in"
    );
    el.style.removeProperty("--rk-ac-dur");
    el.style.removeProperty("--rk-ac-delay");
  }

  function applyToElement(container, prefsOverride = null) {
    if (!container) return;
    ensureStyle();
    const prefs = prefsOverride || getPrefs();
    const dur = SPEEDS[prefs.speed] || "0.78s";

    let targets = [];
    if (prefs.mode === "stagger") {
      // Collect direct children of container or nested blocks; fallback to container itself if flat
      const directKids = Array.from(container.children).filter(c => !c.classList.contains("rk-art-anim-toolbar"));
      const deepBlocks = Array.from(container.querySelectorAll("p, h1, h2, h3, h4, blockquote, pre, ul, ol, figure, img, video, .rk-block"));
      targets = deepBlocks.length >= 2 ? deepBlocks : (directKids.length ? directKids : [container]);
    } else {
      targets = [container];
    }

    targets.forEach(el => clearClasses(el));
    clearClasses(container);

    // Force layout flush so animation restarts cleanly every time
    void container.offsetHeight;

    if (prefs.effect === "none") return;

    const isLoop = ["type-glow", "float-gentle"].includes(prefs.effect);
    targets.forEach((el, i) => {
      el.classList.add("rk-ac-item", `rk-ac-effect-${prefs.effect}`);
      el.style.setProperty("--rk-ac-dur", dur);
      const delayMs = isLoop ? 0 : Math.min(i * 75, 750);
      el.style.setProperty("--rk-ac-delay", `${delayMs}ms`);
    });
  }

  function ensureToolbarAndApply(container) {
    if (!container || !container.parentNode) return;
    ensureStyle();
    const prefs = getPrefs();
    const barKey = container.id || "article-body";
    let bar = container.parentNode.querySelector(`[data-rk-ac-bar="${barKey}"]`);

    if (!bar) {
      bar = document.createElement("div");
      bar.className = "rk-art-anim-toolbar";
      bar.setAttribute("data-rk-ac-bar", barKey);
      bar.innerHTML = `
        <span><strong>✨ Article Content Animation</strong></span>
        <div class="rk-art-anim-toolbar-group">
          <label>Animation
            <select class="rk-ac-sel-effect">
              ${PRESETS.map(p => `<option value="${p.id}">${p.label}</option>`).join("")}
            </select>
          </label>
          <label>Target
            <select class="rk-ac-sel-mode">
              <option value="stagger">Content Blocks</option>
              <option value="whole">Full Article Box</option>
            </select>
          </label>
          <label>Speed
            <select class="rk-ac-sel-speed">
              <option value="fast">Fast</option>
              <option value="medium">Medium</option>
              <option value="slow">Slow</option>
            </select>
          </label>
          <button type="button" class="rk-art-anim-apply-btn">▶ Animate</button>
        </div>
      `;
      container.parentNode.insertBefore(bar, container);

      const effSel = bar.querySelector(".rk-ac-sel-effect");
      const modeSel = bar.querySelector(".rk-ac-sel-mode");
      const spdSel = bar.querySelector(".rk-ac-sel-speed");
      const btn = bar.querySelector(".rk-art-anim-apply-btn");

      effSel.value = prefs.effect;
      modeSel.value = prefs.mode;
      spdSel.value = prefs.speed;

      const trigger = () => {
        const next = {
          effect: effSel.value,
          mode: modeSel.value,
          speed: spdSel.value
        };
        savePrefs(next);
        applyToElement(container, next);
      };

      effSel.addEventListener("change", trigger);
      modeSel.addEventListener("change", trigger);
      spdSel.addEventListener("change", trigger);
      btn.addEventListener("click", trigger);
    } else {
      const effSel = bar.querySelector(".rk-ac-sel-effect");
      const modeSel = bar.querySelector(".rk-ac-sel-mode");
      const spdSel = bar.querySelector(".rk-ac-sel-speed");
      if (effSel) effSel.value = prefs.effect;
      if (modeSel) modeSel.value = prefs.mode;
      if (spdSel) spdSel.value = prefs.speed;
    }

    applyToElement(container, prefs);
  }

  function scanAndAnimateAll() {
    ["p2-reader-content", "p3-content"].forEach(id => {
      const el = document.getElementById(id);
      if (el && (el.innerHTML || "").trim().length > 0) {
        ensureToolbarAndApply(el);
      }
    });
  }

  window.RK_ARTICLE_ANIMATION = {
    apply: applyToElement,
    mount: ensureToolbarAndApply,
    run: scanAndAnimateAll,
    getPrefs,
    savePrefs
  };

  // Watch for article content updates in phase2-reader.js and phase3-reader.js
  const mo = new MutationObserver(() => {
    scanAndAnimateAll();
  });

  function start() {
    ensureStyle();
    scanAndAnimateAll();
    if (document.body) {
      mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    // Periodic check for async Supabase post load
    let ticks = 0;
    const timer = setInterval(() => {
      scanAndAnimateAll();
      ticks += 1;
      if (ticks >= 20) clearInterval(timer);
    }, 500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
