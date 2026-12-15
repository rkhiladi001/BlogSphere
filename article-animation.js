
/* RK BlogSphere - Article Content Animation Controller */
(() => {
  "use strict";

  const STORAGE_KEY = "rkb_article_content_anim_v1";

  const PRESETS = [
    { id: "fade-up", label: "Smooth Fade Up" },
    { id: "slide-reveal", label: "Slide Reveal" },
    { id: "type-glow", label: "Soft Glow Pulse" },
    { id: "float-gentle", label: "Gentle Float" },
    { id: "zoom-focus", label: "Zoom Focus" },
    { id: "none", label: "None (Static)" }
  ];

  const SPEEDS = {
    slow: "1.15s",
    medium: "0.72s",
    fast: "0.42s"
  };

  function getPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          effect: PRESETS.some(p => p.id === parsed.effect) ? parsed.effect : "fade-up",
          speed: SPEEDS[parsed.speed] ? parsed.speed : "medium",
          mode: ["whole", "stagger"].includes(parsed.mode) ? parsed.mode : "stagger"
        };
      }
    } catch (_) {}
    return { effect: "fade-up", speed: "medium", mode: "stagger" };
  }

  function savePrefs(prefs) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch (_) {}
  }

  function injectStyles() {
    if (document.getElementById("rkArticleAnimStyles")) return;
    const style = document.createElement("style");
    style.id = "rkArticleAnimStyles";
    style.textContent = `
      .rk-art-anim-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin: 12px 0 16px;
        padding: 10px 14px;
        border-radius: 14px;
        background: linear-gradient(135deg, rgba(239,246,255,0.92), rgba(245,243,255,0.92));
        border: 1px solid #dbeafe;
        font-size: 12.5px;
      }
      .rk-art-anim-controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .rk-art-anim-controls label {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-weight: 700;
        color: #1e355e;
      }
      .rk-art-anim-controls select {
        padding: 5px 9px;
        border-radius: 9px;
        border: 1px solid #cbd7ee;
        background: #ffffff;
        color: #0f2347;
        font-size: 12px;
        font-weight: 700;
      }
      .rk-art-anim-replay {
        padding: 6px 12px;
        border-radius: 9px;
        border: 0;
        background: linear-gradient(135deg, #1d4ed8, #4f46e5);
        color: #ffffff;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
      }

      @keyframes rkArtFadeUp {
        from { opacity: 0; transform: translateY(18px); }
        to   { opacity: 1; transform: translateY(0); }
      }
      @keyframes rkArtSlideReveal {
        from { opacity: 0; transform: translateX(-20px); }
        to   { opacity: 1; transform: translateX(0); }
      }
      @keyframes rkArtGlowPulse {
        0%, 100% { opacity: 1; filter: drop-shadow(0 0 0 rgba(37,99,235,0)); }
        50%      { opacity: 0.96; filter: drop-shadow(0 4px 14px rgba(37,99,235,0.22)); }
      }
      @keyframes rkArtFloatGentle {
        0%, 100% { transform: translateY(0); }
        50%      { transform: translateY(-5px); }
      }
      @keyframes rkArtZoomFocus {
        from { opacity: 0; transform: scale(0.96); }
        to   { opacity: 1; transform: scale(1); }
      }

      .rk-anim-target.rk-anim-fade-up {
        animation: rkArtFadeUp var(--rk-anim-dur, 0.72s) cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      .rk-anim-target.rk-anim-slide-reveal {
        animation: rkArtSlideReveal var(--rk-anim-dur, 0.72s) cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      .rk-anim-target.rk-anim-type-glow {
        animation: rkArtGlowPulse var(--rk-anim-dur, 1.4s) ease-in-out infinite;
      }
      .rk-anim-target.rk-anim-float-gentle {
        animation: rkArtFloatGentle calc(var(--rk-anim-dur, 0.9s) * 2.2) ease-in-out infinite;
      }
      .rk-anim-target.rk-anim-zoom-focus {
        animation: rkArtZoomFocus var(--rk-anim-dur, 0.72s) cubic-bezier(0.22, 1, 0.36, 1) both;
      }

      @media (prefers-reduced-motion: reduce) {
        .rk-anim-target { animation: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  function applyAnimationToContainer(container, prefsOverride = null) {
    if (!container) return;
    injectStyles();
    const prefs = prefsOverride || getPrefs();
    const dur = SPEEDS[prefs.speed] || "0.72s";

    const targets = prefs.mode === "stagger"
      ? Array.from(container.querySelectorAll("p, h1, h2, h3, h4, blockquote, pre, ul, ol, figure, img, video"))
      : [container];

    const list = targets.length ? targets : [container];
    list.forEach((el, idx) => {
      el.classList.remove(
        "rk-anim-target",
        "rk-anim-fade-up",
        "rk-anim-slide-reveal",
        "rk-anim-type-glow",
        "rk-anim-float-gentle",
        "rk-anim-zoom-focus"
      );
      el.style.removeProperty("--rk-anim-dur");
      el.style.removeProperty("animation-delay");
    });

    // Force reflow so re-applying animation replays cleanly
    void container.offsetWidth;

    if (prefs.effect === "none") return;

    list.forEach((el, idx) => {
      el.classList.add("rk-anim-target", `rk-anim-${prefs.effect}`);
      el.style.setProperty("--rk-anim-dur", dur);
      if (prefs.mode === "stagger" && !["type-glow", "float-gentle"].includes(prefs.effect)) {
        const delayMs = Math.min(idx * 65, 650);
        el.style.animationDelay = `${delayMs}ms`;
      }
    });
  }

  function mountBarForContent(contentEl) {
    if (!contentEl || !contentEl.parentNode) return;
    injectStyles();
    let bar = contentEl.parentNode.querySelector(`[data-rk-anim-for="${contentEl.id}"]`);
    const prefs = getPrefs();

    if (!bar) {
      bar = document.createElement("div");
      bar.className = "rk-art-anim-bar";
      bar.setAttribute("data-rk-anim-for", contentEl.id || "article");
      bar.innerHTML = `
        <strong>✨ Content Animation</strong>
        <div class="rk-art-anim-controls">
          <label>Effect
            <select class="rk-anim-effect-sel">
              ${PRESETS.map(p => `<option value="${p.id}">${p.label}</option>`).join("")}
            </select>
          </label>
          <label>Scope
            <select class="rk-anim-mode-sel">
              <option value="stagger">Paragraphs &amp; Blocks</option>
              <option value="whole">Whole Content</option>
            </select>
          </label>
          <label>Speed
            <select class="rk-anim-speed-sel">
              <option value="fast">Fast</option>
              <option value="medium">Medium</option>
              <option value="slow">Slow</option>
            </select>
          </label>
          <button type="button" class="rk-art-anim-replay">▶ Apply / Replay</button>
        </div>
      `;
      contentEl.parentNode.insertBefore(bar, contentEl);

      const effSel = bar.querySelector(".rk-anim-effect-sel");
      const modeSel = bar.querySelector(".rk-anim-mode-sel");
      const spdSel = bar.querySelector(".rk-anim-speed-sel");
      const repBtn = bar.querySelector(".rk-art-anim-replay");

      effSel.value = prefs.effect;
      modeSel.value = prefs.mode;
      spdSel.value = prefs.speed;

      const onChange = () => {
        const next = {
          effect: effSel.value,
          mode: modeSel.value,
          speed: spdSel.value
        };
        savePrefs(next);
        applyAnimationToContainer(contentEl, next);
      };

      effSel.addEventListener("change", onChange);
      modeSel.addEventListener("change", onChange);
      spdSel.addEventListener("change", onChange);
      repBtn.addEventListener("click", onChange);
    } else {
      const effSel = bar.querySelector(".rk-anim-effect-sel");
      const modeSel = bar.querySelector(".rk-anim-mode-sel");
      const spdSel = bar.querySelector(".rk-anim-speed-sel");
      if (effSel) effSel.value = prefs.effect;
      if (modeSel) modeSel.value = prefs.mode;
      if (spdSel) spdSel.value = prefs.speed;
    }

    applyAnimationToContainer(contentEl, prefs);
  }

  function autoAttach() {
    ["p2-reader-content", "p3-content"].forEach(id => {
      const el = document.getElementById(id);
      if (el && el.innerHTML.trim()) {
        mountBarForContent(el);
      }
    });
  }

  window.RK_ARTICLE_ANIMATION = {
    apply: applyAnimationToContainer,
    mount: mountBarForContent,
    getPrefs,
    savePrefs,
    autoAttach
  };

  // Observe dynamic article rendering in phase2-reader.js and phase3-reader.js
  const observer = new MutationObserver(() => {
    ["p2-reader-content", "p3-content"].forEach(id => {
      const el = document.getElementById(id);
      if (el && el.innerHTML.trim() && !el.dataset.rkAnimMounted) {
        el.dataset.rkAnimMounted = "true";
        setTimeout(() => mountBarForContent(el), 50);
      } else if (el && !el.innerHTML.trim()) {
        el.dataset.rkAnimMounted = "";
      }
    });
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      injectStyles();
      autoAttach();
      observer.observe(document.body, { childList: true, subtree: true });
    });
  } else {
    injectStyles();
    autoAttach();
    observer.observe(document.body, { childList: true, subtree: true });
  }
})();
