/* RK BlogSphere Public Ads - Glass Colour Pop-Up Message Flash Card with Auto-Close Timer */
(() => {
  'use strict';

  const MAX_ADS = 20;
  let countdownTimerId = null;

  const validHttpUrl = (value, httpsOnly = false) => {
    try {
      const url = new URL(String(value || '').trim());
      if (httpsOnly && url.protocol !== 'https:') return '';
      return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch (_) {
      const raw = String(value || '').trim();
      if (!raw) return '';
      if (/^[a-zA-Z0-9_./-]+\.(png|jpe?g|webp|gif|avif|mp4|webm|mov)$/i.test(raw)) return raw;
      return '';
    }
  };

  function getClient() {
    if (typeof window.getRKSupabaseClient === 'function') {
      return window.getRKSupabaseClient();
    }
    if (window.RK_SUPABASE_CLIENT) return window.RK_SUPABASE_CLIENT;
    const cfg = window.BLOGSPHERE_CONFIG || {};
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return null;
    window.RK_SUPABASE_CLIENT = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    return window.RK_SUPABASE_CLIENT;
  }

  function currentPageName() {
    const p = (location.pathname.split('/').pop() || '').toLowerCase();
    return p || 'index.html';
  }

  function clearExistingPopup() {
    if (countdownTimerId) {
      clearInterval(countdownTimerId);
      countdownTimerId = null;
    }
    document.querySelectorAll('.rk-ad-placement, #rkPopupAdOverlay').forEach(el => el.remove());
  }

  function ensureGlassPopupStyle(theme) {
    let styleEl = document.getElementById('rkAdsGlassFlashStyle');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'rkAdsGlassFlashStyle';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `
      @keyframes rkPopupFlashEnter {
        from { opacity: 0; transform: scale(0.92) translateY(16px); }
        to   { opacity: 1; transform: scale(1) translateY(0); }
      }
      #rkPopupAdOverlay {
        position: fixed;
        inset: 0;
        z-index: 99996;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        background: rgba(8, 15, 32, 0.35);
        backdrop-filter: blur(5px);
        -webkit-backdrop-filter: blur(5px);
      }
      #rkPopupAdFlashCard {
        position: relative;
        width: min(100%, 440px);
        max-height: 86vh;
        overflow: auto;
        border-radius: 24px;
        padding: 18px;
        background: ${theme.bg};
        border: ${theme.border};
        color: ${theme.color};
        box-shadow: ${theme.shadow}, inset 0 1px 0 rgba(255, 255, 255, 0.45);
        backdrop-filter: blur(18px) saturate(155%);
        -webkit-backdrop-filter: blur(18px) saturate(155%);
        animation: rkPopupFlashEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .rk-ad-flash-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 12px;
      }
      .rk-ad-flash-badges {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .rk-ad-flash-tag {
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.7px;
        text-transform: uppercase;
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.24);
        border: 1px solid rgba(255, 255, 255, 0.38);
        color: #ffffff;
      }
      .rk-ad-flash-timer {
        font-size: 11.5px;
        font-weight: 800;
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.45);
        border: 1px solid rgba(255, 255, 255, 0.28);
        color: #ffffff;
      }
      .rk-ad-flash-close {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.38);
        background: rgba(15, 23, 42, 0.45);
        color: #ffffff;
        font-size: 18px;
        line-height: 1;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .rk-ad-flash-media img,
      .rk-ad-flash-media video {
        display: block;
        width: 100%;
        max-height: 46vh;
        object-fit: cover;
        border-radius: 16px;
        border: 1px solid rgba(255, 255, 255, 0.35);
      }
      .rk-ad-flash-message {
        margin-top: 12px;
        padding: 12px 14px;
        border-radius: 16px;
        background: ${theme.msgBg};
        border: 1px solid rgba(255, 255, 255, 0.28);
      }
      .rk-ad-flash-message h4 {
        margin: 0 0 4px;
        font-size: 16.5px;
        font-weight: 800;
      }
      .rk-ad-flash-message p {
        margin: 0;
        font-size: 13px;
        opacity: 0.94;
      }
      .rk-ad-flash-cta {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin-top: 12px;
        padding: 9px 16px;
        border-radius: 12px;
        background: rgba(255, 255, 255, 0.24);
        border: 1px solid rgba(255, 255, 255, 0.45);
        color: #ffffff;
        font-size: 13px;
        font-weight: 800;
        text-decoration: none;
      }
    `;
  }

  function getGlassTheme(cardStyle) {
    const map = {
      'glass-card': {
        bg: 'linear-gradient(135deg, rgba(255,255,255,0.34) 0%, rgba(219,234,254,0.22) 100%)',
        border: '1.5px solid rgba(255,255,255,0.55)',
        color: '#ffffff',
        msgBg: 'rgba(15,23,42,0.25)',
        shadow: '0 24px 60px rgba(15, 23, 42, 0.36)'
      },
      'royal-card': {
        bg: 'linear-gradient(135deg, rgba(29,78,216,0.38) 0%, rgba(37,99,235,0.24) 100%)',
        border: '1.5px solid rgba(191,219,254,0.58)',
        color: '#ffffff',
        msgBg: 'rgba(15,23,42,0.26)',
        shadow: '0 24px 60px rgba(11, 36, 84, 0.42)'
      },
      'neon-flash': {
        bg: 'linear-gradient(135deg, rgba(56,189,248,0.28) 0%, rgba(168,85,247,0.24) 100%)',
        border: '1.5px solid rgba(125,211,252,0.62)',
        color: '#f8fafc',
        msgBg: 'rgba(9,13,30,0.34)',
        shadow: '0 24px 60px rgba(8, 47, 73, 0.45)'
      },
      'gold-flash': {
        bg: 'linear-gradient(135deg, rgba(251,191,36,0.30) 0%, rgba(245,158,11,0.22) 100%)',
        border: '1.5px solid rgba(253,230,138,0.62)',
        color: '#fffbeb',
        msgBg: 'rgba(69,26,3,0.30)',
        shadow: '0 24px 60px rgba(120, 53, 15, 0.40)'
      },
      'minimal-card': {
        bg: 'linear-gradient(135deg, rgba(241,245,249,0.38) 0%, rgba(226,232,240,0.24) 100%)',
        border: '1.5px solid rgba(255,255,255,0.52)',
        color: '#ffffff',
        msgBg: 'rgba(15,23,42,0.26)',
        shadow: '0 22px 54px rgba(15, 23, 42, 0.34)'
      }
    };
    return map[cardStyle] || map['glass-card'];
  }

  function renderPopupFlashCard(ad, opts = {}) {
    clearExistingPopup();
    if (!ad || ad.enabled === false) return;

    if (!opts.forcePreview) {
      try {
        if (sessionStorage.getItem('rkb_popup_ad_closed_' + ad.id) === '1') return;
      } catch (_) {}
    }

    const theme = getGlassTheme(String(ad.card_style || 'glass-card'));
    ensureGlassPopupStyle(theme);

    const timerSec = Math.max(0, Math.min(120, Number(ad.auto_close_sec ?? 8) || 0));

    const overlay = document.createElement('div');
    overlay.id = 'rkPopupAdOverlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', ad.title || 'Advertisement');

    const card = document.createElement('div');
    card.id = 'rkPopupAdFlashCard';

    const closeCard = () => {
      if (countdownTimerId) {
        clearInterval(countdownTimerId);
        countdownTimerId = null;
      }
      if (!opts.forcePreview) {
        try { sessionStorage.setItem('rkb_popup_ad_closed_' + ad.id, '1'); } catch (_) {}
      }
      overlay.remove();
    };

    const top = document.createElement('div');
    top.className = 'rk-ad-flash-top';

    const badges = document.createElement('div');
    badges.className = 'rk-ad-flash-badges';

    const tag = document.createElement('span');
    tag.className = 'rk-ad-flash-tag';
    tag.textContent = 'Pop-Up Flash Card';
    badges.appendChild(tag);

    let timerEl = null;
    if (timerSec > 0) {
      timerEl = document.createElement('span');
      timerEl.className = 'rk-ad-flash-timer';
      timerEl.textContent = `Auto close in ${timerSec}s`;
      badges.appendChild(timerEl);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rk-ad-flash-close';
    closeBtn.setAttribute('aria-label', 'Close advertisement');
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', closeCard);

    top.appendChild(badges);
    top.appendChild(closeBtn);
    card.appendChild(top);

    const safeTarget = validHttpUrl(ad.target_url, false);

    if (ad.type === 'video') {
      const vidUrl = validHttpUrl(ad.media_url, false);
      if (vidUrl) {
        const mediaWrap = document.createElement('div');
        mediaWrap.className = 'rk-ad-flash-media';
        const video = document.createElement('video');
        video.src = vidUrl;
        video.controls = true;
        video.autoplay = true;
        video.muted = true;
        video.playsInline = true;
        mediaWrap.appendChild(video);
        card.appendChild(mediaWrap);
      }
    } else if (ad.type === 'adsense' && ad.adsense_client && ad.adsense_slot) {
      const ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.setAttribute('data-ad-client', String(ad.adsense_client).trim());
      ins.setAttribute('data-ad-slot', String(ad.adsense_slot).trim());
      ins.setAttribute('data-ad-format', 'auto');
      ins.setAttribute('data-full-width-responsive', 'true');
      card.appendChild(ins);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {}
    } else {
      const imgUrl = validHttpUrl(ad.image_url, false);
      if (imgUrl) {
        const mediaWrap = document.createElement('div');
        mediaWrap.className = 'rk-ad-flash-media';
        const img = document.createElement('img');
        img.src = imgUrl;
        img.alt = String(ad.alt || ad.title || 'Advertisement').slice(0, 140);
        if (safeTarget) {
          const a = document.createElement('a');
          a.href = safeTarget;
          a.target = '_blank';
          a.rel = 'sponsored noopener noreferrer';
          a.appendChild(img);
          mediaWrap.appendChild(a);
        } else {
          mediaWrap.appendChild(img);
        }
        card.appendChild(mediaWrap);
      }
    }

    const msgBox = document.createElement('div');
    msgBox.className = 'rk-ad-flash-message';
    const h4 = document.createElement('h4');
    h4.textContent = String(ad.title || 'Sponsored Flash Message');
    msgBox.appendChild(h4);
    if (ad.alt) {
      const p = document.createElement('p');
      p.textContent = String(ad.alt);
      msgBox.appendChild(p);
    }
    card.appendChild(msgBox);

    if (safeTarget) {
      const cta = document.createElement('a');
      cta.className = 'rk-ad-flash-cta';
      cta.href = safeTarget;
      cta.target = '_blank';
      cta.rel = 'sponsored noopener noreferrer';
      cta.textContent = 'Visit Sponsor ↗';
      card.appendChild(cta);
    }

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeCard();
    });

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    if (timerSec > 0) {
      let left = timerSec;
      countdownTimerId = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          closeCard();
        } else if (timerEl) {
          timerEl.textContent = `Auto close in ${left}s`;
        }
      }, 1000);
    }
  }

  function renderAds(raw, opts = {}) {
    let ads = raw;
    if (typeof ads === 'string') {
      try { ads = JSON.parse(ads || '[]'); } catch (_) { ads = []; }
    }
    if (!Array.isArray(ads) || !ads.length) {
      try {
        const cached = localStorage.getItem('rkb_cached_site_ads');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) ads = parsed;
        }
      } catch (_) {}
    }
    if (!Array.isArray(ads)) return;

    const active = ads.slice(0, MAX_ADS).filter(ad => ad && ad.enabled !== false);
    if (!active.length) {
      clearExistingPopup();
      return;
    }

    const page = currentPageName();
    const isHome = page === 'index.html';
    const eligible = opts.forcePreview ? active : active.filter(ad => {
      const place = String(ad.placement || 'all').toLowerCase();
      if (place === 'all' || place === 'header' || place === 'footer') return true;
      if (place === 'home') return isHome;
      if (place === 'article') return ['phase2-articles.html', 'phase3-reader.html'].includes(page);
      return true;
    });

    if (!eligible.length) return;
    renderPopupFlashCard(eligible[0], opts);
  }

  async function init() {
    const client = getClient();
    let rpcAds = null;
    if (client) {
      try {
        const { data, error } = await client.rpc('get_public_site_ads');
        if (!error && data !== null && data !== undefined) {
          rpcAds = data;
        }
      } catch (_) {}
    }
    renderAds(rpcAds);
  }

  window.RK_PUBLIC_ADS = {
    render: renderAds,
    preview: (adItem) => renderPopupFlashCard(adItem, { forcePreview: true }),
    close: clearExistingPopup
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
