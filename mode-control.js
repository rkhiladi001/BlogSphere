/* RK BlogSphere - persistent Light / Dark / System mode control */
(() => {
  'use strict';
  const STORAGE_KEY = 'rkb_display_mode';
  const validModes = ['light','dark','system'];
  const root = document.documentElement;
  const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  let preference = 'system';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (validModes.includes(saved)) preference = saved;
  } catch (_) {}
  function effectiveMode() {
    return preference === 'system' ? (media?.matches ? 'dark' : 'light') : preference;
  }
  function applyMode() {
    const mode = effectiveMode();
    root.dataset.rkMode = mode;
    root.dataset.rkModePreference = preference;
    root.style.colorScheme = mode;
    const button = document.getElementById('rkModeToggle');
    if (button) {
      button.textContent = mode === 'dark' ? '☀️' : '🌙';
      button.setAttribute('aria-label', `Display mode: ${preference}. Open mode settings`);
      button.title = `Display mode: ${preference}`;
    }
    document.querySelectorAll('[data-rk-mode-choice]').forEach(item => {
      item.setAttribute('aria-pressed', String(item.dataset.rkModeChoice === preference));
    });
  }
  function mount() {
    if (document.getElementById('rkModeControl')) { applyMode(); return; }
    const wrap = document.createElement('div');
    wrap.id = 'rkModeControl';
    wrap.innerHTML = `
      <div id="rkModePanel" hidden role="group" aria-label="Choose display mode">
        <strong>Display mode</strong>
        <button type="button" data-rk-mode-choice="light" aria-pressed="false">☀️ <span>Light</span></button>
        <button type="button" data-rk-mode-choice="dark" aria-pressed="false">🌙 <span>Dark</span></button>
        <button type="button" data-rk-mode-choice="system" aria-pressed="false">📱 <span>System Default</span></button>
      </div>
      <button id="rkModeToggle" type="button" aria-expanded="false" aria-controls="rkModePanel">🌙</button>`;
    document.body.appendChild(wrap);
    const panel = wrap.querySelector('#rkModePanel');
    const toggle = wrap.querySelector('#rkModeToggle');
    toggle.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded', String(!panel.hidden));
    });
    wrap.addEventListener('click', event => {
      const choice = event.target.closest('[data-rk-mode-choice]');
      if (!choice) return;
      preference = choice.dataset.rkModeChoice;
      try { localStorage.setItem(STORAGE_KEY, preference); } catch (_) {}
      applyMode();
      panel.hidden = true;
      toggle.setAttribute('aria-expanded','false');
    });
    document.addEventListener('click', event => {
      if (!wrap.contains(event.target)) { panel.hidden = true; toggle.setAttribute('aria-expanded','false'); }
    });
    if (media?.addEventListener) media.addEventListener('change', () => { if (preference === 'system') applyMode(); });
    applyMode();
  }
  applyMode();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once:true});
  else mount();
})();
