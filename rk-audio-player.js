/* RK BlogSphere — Rebuilt Studio Audio Content Player (Web Audio Visualizer, Vinyl Spin, Speed, Seek & Themes) */
(() => {
  "use strict";

  const CSS_ID = "rkRebuiltAudioPlayerCss";
  const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
  const THEMES = ["aurora", "vinyl", "sunset"];

  let audioCtx = null;
  const connectedElements = new WeakMap();

  function injectPlayerCss() {
    if (document.getElementById(CSS_ID)) return;
    const style = document.createElement("style");
    style.id = CSS_ID;
    style.textContent = `
      @keyframes rkVinylSpin {
        from { transform: rotate(0deg); }
        to   { transform: rotate(360deg); }
      }
      @keyframes rkEqIdle {
        0%, 100% { transform: scaleY(0.28); }
        50%      { transform: scaleY(0.62); }
      }
      .rk-ap-shell {
        width: 100%;
        max-width: 620px;
        margin: 10px auto;
        padding: 18px;
        border-radius: 22px;
        color: #f8fafc;
        background: linear-gradient(145deg, #0b1633 0%, #172554 55%, #1e1b4b 100%);
        border: 1px solid rgba(148, 163, 184, 0.25);
        box-shadow: 0 18px 40px rgba(11, 22, 51, 0.28);
        font-family: inherit;
        box-sizing: border-box;
      }
      .rk-ap-shell[data-ap-theme="vinyl"] {
        background: linear-gradient(145deg, #0f172a 0%, #18181b 55%, #27272a 100%);
        border-color: rgba(244, 114, 182, 0.28);
      }
      .rk-ap-shell[data-ap-theme="sunset"] {
        background: linear-gradient(145deg, #2a0d1b 0%, #7c2d12 58%, #9a3412 100%);
        border-color: rgba(251, 191, 36, 0.32);
      }
      .rk-ap-top {
        display: flex;
        align-items: center;
        gap: 14px;
      }
      .rk-ap-disc {
        position: relative;
        width: 62px;
        height: 62px;
        border-radius: 50%;
        background: radial-gradient(circle at 50% 50%, #f8fafc 0 17%, #090d16 18% 46%, #1e293b 47% 49%, #090d16 50% 76%, #334155 77% 79%, #090d16 80% 100%);
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        animation: rkVinylSpin 5.5s linear infinite;
        animation-play-state: paused;
      }
      .rk-ap-shell.is-playing .rk-ap-disc {
        animation-play-state: running;
      }
      .rk-ap-disc-core {
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: #38bdf8;
        border: 2px solid #090d16;
        z-index: 2;
      }
      .rk-ap-shell[data-ap-theme="vinyl"] .rk-ap-disc-core { background: #f472b6; }
      .rk-ap-shell[data-ap-theme="sunset"] .rk-ap-disc-core { background: #fbbf24; }
      .rk-ap-info {
        flex: 1;
        min-width: 0;
      }
      .rk-ap-badge {
        display: inline-block;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.9px;
        text-transform: uppercase;
        padding: 3px 8px;
        border-radius: 999px;
        background: rgba(56, 189, 248, 0.18);
        color: #7dd3fc;
        margin-bottom: 4px;
      }
      .rk-ap-title {
        font-size: 15px;
        font-weight: 800;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        color: #ffffff;
      }
      .rk-ap-sub {
        font-size: 12px;
        color: #cbd5e1;
        margin-top: 2px;
      }
      .rk-ap-theme-btn {
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(255, 255, 255, 0.1);
        color: #fff;
        font-size: 11.5px;
        font-weight: 700;
        padding: 6px 10px;
        border-radius: 10px;
        cursor: pointer;
        flex-shrink: 0;
      }
      .rk-ap-theme-btn:hover { background: rgba(255, 255, 255, 0.2); }

      .rk-ap-eq {
        display: grid;
        grid-template-columns: repeat(28, 1fr);
        align-items: end;
        gap: 3px;
        height: 46px;
        margin: 14px 0 10px;
        padding: 8px 10px;
        border-radius: 14px;
        background: rgba(2, 6, 23, 0.45);
        border: 1px solid rgba(148, 163, 184, 0.15);
      }
      .rk-ap-bar {
        width: 100%;
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(180deg, #38bdf8 0%, #818cf8 100%);
        transform-origin: bottom;
        transform: scaleY(0.28);
        transition: transform 0.08s ease;
        animation: rkEqIdle 2.2s ease-in-out infinite;
      }
      .rk-ap-shell[data-ap-theme="vinyl"] .rk-ap-bar {
        background: linear-gradient(180deg, #f472b6 0%, #c084fc 100%);
      }
      .rk-ap-shell[data-ap-theme="sunset"] .rk-ap-bar {
        background: linear-gradient(180deg, #fbbf24 0%, #f97316 100%);
      }
      .rk-ap-shell.is-playing .rk-ap-bar.is-live {
        animation: none;
      }

      .rk-ap-seek-row {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 12px;
      }
      .rk-ap-time {
        font-size: 11.5px;
        font-weight: 700;
        color: #e2e8f0;
        min-width: 42px;
        text-align: center;
        font-variant-numeric: tabular-nums;
      }
      .rk-ap-slider {
        flex: 1;
        accent-color: #38bdf8;
        cursor: pointer;
        height: 6px;
      }
      .rk-ap-shell[data-ap-theme="vinyl"] .rk-ap-slider { accent-color: #f472b6; }
      .rk-ap-shell[data-ap-theme="sunset"] .rk-ap-slider { accent-color: #fbbf24; }

      .rk-ap-controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .rk-ap-main-btns {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .rk-ap-btn {
        border: 1px solid rgba(255, 255, 255, 0.2);
        background: rgba(255, 255, 255, 0.12);
        color: #fff;
        font-size: 12.5px;
        font-weight: 800;
        padding: 7px 12px;
        border-radius: 12px;
        cursor: pointer;
        transition: background 0.15s ease, transform 0.12s ease;
      }
      .rk-ap-btn:hover { background: rgba(255, 255, 255, 0.22); }
      .rk-ap-btn:active { transform: scale(0.97); }
      .rk-ap-btn.is-primary {
        background: #38bdf8;
        color: #06132b;
        border-color: transparent;
        padding: 8px 16px;
      }
      .rk-ap-shell[data-ap-theme="vinyl"] .rk-ap-btn.is-primary { background: #f472b6; color: #180814; }
      .rk-ap-shell[data-ap-theme="sunset"] .rk-ap-btn.is-primary { background: #fbbf24; color: #271303; }
      .rk-ap-btn.is-active {
        background: rgba(56, 189, 248, 0.28);
        border-color: #7dd3fc;
      }
      .rk-ap-extra-btns {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .rk-ap-speed {
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(2, 6, 23, 0.55);
        color: #fff;
        font-size: 12px;
        font-weight: 700;
        padding: 6px 8px;
        border-radius: 10px;
        cursor: pointer;
      }
    `;
    document.head.appendChild(style);
  }

  function fmtTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "0:00";
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function tryAttachVisualizer(audioEl, bars) {
    if (!audioEl || !bars?.length) return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      let entry = connectedElements.get(audioEl);
      if (!entry) {
        const source = audioCtx.createMediaElementSource(audioEl);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyser.connect(audioCtx.destination);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        entry = { analyser, dataArray };
        connectedElements.set(audioEl, entry);
      }
      return entry;
    } catch (_) {
      return null;
    }
  }

  function upgradeAudioElement(audioEl, customTitle) {
    if (!audioEl || audioEl.dataset.rkPlayerUpgraded === "true") return;
    audioEl.dataset.rkPlayerUpgraded = "true";
    injectPlayerCss();

    const parentCard = audioEl.closest(".rkg-audio-viewer-card");
    const derivedTitle =
      customTitle ||
      parentCard?.querySelector("strong")?.textContent?.trim() ||
      document.getElementById("rkg-viewer-title")?.textContent?.trim() ||
      audioEl.getAttribute("aria-label") ||
      "Audio Track";

    const shell = document.createElement("div");
    shell.className = "rk-ap-shell";
    shell.dataset.apTheme = "aurora";

    const barCount = 28;
    const barsHtml = Array.from({ length: barCount }, (_, i) =>
      `<span class="rk-ap-bar" style="animation-delay:${(i * 0.08).toFixed(2)}s"></span>`
    ).join("");

    shell.innerHTML = `
      <div class="rk-ap-top">
        <div class="rk-ap-disc" aria-hidden="true"><span class="rk-ap-disc-core"></span></div>
        <div class="rk-ap-info">
          <span class="rk-ap-badge">RK Studio Audio</span>
          <div class="rk-ap-title" title="${derivedTitle.replace(/"/g, "&quot;")}">${derivedTitle.replace(/</g, "&lt;")}</div>
          <div class="rk-ap-sub">Interactive Spectrum · Speed &amp; Seek</div>
        </div>
        <button type="button" class="rk-ap-theme-btn" data-ap-theme-cycle title="Switch player theme">🎨 Theme</button>
      </div>
      <div class="rk-ap-eq" aria-hidden="true">${barsHtml}</div>
      <div class="rk-ap-seek-row">
        <span class="rk-ap-time" data-ap-cur>0:00</span>
        <input type="range" class="rk-ap-slider" data-ap-seek min="0" max="100" step="0.1" value="0" aria-label="Seek audio position">
        <span class="rk-ap-time" data-ap-dur>0:00</span>
      </div>
      <div class="rk-ap-controls">
        <div class="rk-ap-main-btns">
          <button type="button" class="rk-ap-btn" data-ap-back title="Rewind 10 seconds">−10s</button>
          <button type="button" class="rk-ap-btn is-primary" data-ap-play>▶ Play</button>
          <button type="button" class="rk-ap-btn" data-ap-fwd title="Forward 10 seconds">+10s</button>
        </div>
        <div class="rk-ap-extra-btns">
          <button type="button" class="rk-ap-btn" data-ap-loop title="Toggle repeat loop">🔁 Loop</button>
          <select class="rk-ap-speed" data-ap-speed aria-label="Playback speed">
            ${SPEEDS.map((sp) => `<option value="${sp}" ${sp === 1 ? "selected" : ""}>${sp}x</option>`).join("")}
          </select>
        </div>
      </div>
    `;

    audioEl.controls = false;
    audioEl.style.display = "none";

    if (parentCard) {
      parentCard.style.background = "transparent";
      parentCard.style.border = "none";
      parentCard.style.boxShadow = "none";
      parentCard.style.padding = "0";
      parentCard.querySelector("strong")?.remove();
      parentCard.querySelector(".rkg-audio-viewer-art")?.remove();
      parentCard.appendChild(shell);
    } else {
      audioEl.parentNode?.insertBefore(shell, audioEl.nextSibling);
    }
    shell.appendChild(audioEl);

    const playBtn = shell.querySelector("[data-ap-play]");
    const backBtn = shell.querySelector("[data-ap-back]");
    const fwdBtn = shell.querySelector("[data-ap-fwd]");
    const loopBtn = shell.querySelector("[data-ap-loop]");
    const speedSel = shell.querySelector("[data-ap-speed]");
    const themeBtn = shell.querySelector("[data-ap-theme-cycle]");
    const seekSlider = shell.querySelector("[data-ap-seek]");
    const curLabel = shell.querySelector("[data-ap-cur]");
    const durLabel = shell.querySelector("[data-ap-dur]");
    const bars = [...shell.querySelectorAll(".rk-ap-bar")];

    let isSeeking = false;
    let rafId = null;

    const tickVisualizer = () => {
      if (audioEl.paused || audioEl.ended) {
        bars.forEach((b) => {
          b.classList.remove("is-live");
          b.style.transform = "";
        });
        rafId = null;
        return;
      }
      const viz = tryAttachVisualizer(audioEl, bars);
      if (viz) {
        viz.analyser.getByteFrequencyData(viz.dataArray);
        const step = Math.max(1, Math.floor(viz.dataArray.length / bars.length));
        bars.forEach((b, idx) => {
          const val = viz.dataArray[idx * step] || 0;
          const norm = Math.max(0.14, Math.min(1, val / 255));
          b.classList.add("is-live");
          b.style.transform = `scaleY(${norm.toFixed(2)})`;
        });
      }
      rafId = requestAnimationFrame(tickVisualizer);
    };

    const syncProgress = () => {
      const dur = audioEl.duration || 0;
      const cur = audioEl.currentTime || 0;
      if (curLabel) curLabel.textContent = fmtTime(cur);
      if (durLabel) durLabel.textContent = fmtTime(dur);
      if (!isSeeking && seekSlider) {
        seekSlider.value = dur > 0 ? String((cur / dur) * 100) : "0";
      }
    };

    playBtn?.addEventListener("click", () => {
      if (audioEl.paused) {
        tryAttachVisualizer(audioEl, bars);
        audioEl.play().catch(() => {});
      } else {
        audioEl.pause();
      }
    });

    backBtn?.addEventListener("click", () => {
      audioEl.currentTime = Math.max(0, (audioEl.currentTime || 0) - 10);
      syncProgress();
    });

    fwdBtn?.addEventListener("click", () => {
      const dur = audioEl.duration || Infinity;
      audioEl.currentTime = Math.min(dur, (audioEl.currentTime || 0) + 10);
      syncProgress();
    });

    loopBtn?.addEventListener("click", () => {
      audioEl.loop = !audioEl.loop;
      loopBtn.classList.toggle("is-active", audioEl.loop);
    });

    speedSel?.addEventListener("change", () => {
      audioEl.playbackRate = Number(speedSel.value) || 1;
    });

    themeBtn?.addEventListener("click", () => {
      const curIdx = THEMES.indexOf(shell.dataset.apTheme || "aurora");
      const nextTheme = THEMES[(curIdx + 1) % THEMES.length];
      shell.dataset.apTheme = nextTheme;
    });

    seekSlider?.addEventListener("input", () => {
      isSeeking = true;
      const dur = audioEl.duration || 0;
      if (dur > 0 && curLabel) {
        curLabel.textContent = fmtTime((Number(seekSlider.value) / 100) * dur);
      }
    });

    seekSlider?.addEventListener("change", () => {
      const dur = audioEl.duration || 0;
      if (dur > 0) {
        audioEl.currentTime = (Number(seekSlider.value) / 100) * dur;
      }
      isSeeking = false;
      syncProgress();
    });

    audioEl.addEventListener("play", () => {
      shell.classList.add("is-playing");
      if (playBtn) playBtn.textContent = "⏸ Pause";
      if (!rafId) rafId = requestAnimationFrame(tickVisualizer);
    });

    audioEl.addEventListener("pause", () => {
      shell.classList.remove("is-playing");
      if (playBtn) playBtn.textContent = "▶ Play";
    });

    audioEl.addEventListener("ended", () => {
      shell.classList.remove("is-playing");
      if (playBtn) playBtn.textContent = "▶ Play";
      syncProgress();
    });

    audioEl.addEventListener("timeupdate", syncProgress);
    audioEl.addEventListener("loadedmetadata", syncProgress);
    syncProgress();
  }

  function scanAndUpgradeAllAudio() {
    document.querySelectorAll("audio").forEach((el) => upgradeAudioElement(el));
  }

  window.RK_AUDIO_PLAYER = {
    upgrade: upgradeAudioElement,
    scan: scanAndUpgradeAllAudio
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      scanAndUpgradeAllAudio();
      new MutationObserver(scanAndUpgradeAllAudio).observe(document.body, { childList: true, subtree: true });
    });
  } else {
    scanAndUpgradeAllAudio();
    if (document.body) {
      new MutationObserver(scanAndUpgradeAllAudio).observe(document.body, { childList: true, subtree: true });
    }
  }
})();
