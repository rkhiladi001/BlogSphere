/* RK BlogSphere Public Ads
 * Supports Super Admin-managed image banners and Google AdSense units.
 * Public ads are fetched only through get_public_site_ads() RPC.
 * Arbitrary HTML/JavaScript is intentionally not accepted from site settings.
 */
(() => {
  'use strict';

  const MAX_ADS = 20;
  let lastPublicAds = [];
  let latePlacementObserver = null;
  const validHttpUrl = (value, httpsOnly = false) => {
    try {
      const url = new URL(String(value || '').trim());
      if (httpsOnly && url.protocol !== 'https:') return '';
      return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch (_) { return ''; }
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

  function placementTarget(placement) {
    if (placement === 'header') {
      const header = document.getElementById('siteHeader');
      // The shared header contains both navigation rows and the ticker. Insert
      // the ad after the whole shell, not inside its flex/header layout.
      return header?.parentElement
        ? { parent: header.parentElement, before: header.nextElementSibling }
        : null;
    }
    if (placement === 'home') {
      const hero = document.getElementById('home');
      if (hero?.parentElement) return { parent: hero.parentElement, before: hero.nextElementSibling };
      const main = document.querySelector('main');
      return main ? { parent: main, before: main.firstElementChild } : null;
    }
    if (placement === 'article') {
      if (!/^(phase2-articles|phase3-reader)\.html$/i.test(location.pathname.split('/').pop() || '')) return null;
      const main = document.querySelector('main');
      if (!main) return null;
      const anchor = main.querySelector('#p2-article-list, #p2-reader-content, #p3-reader-content, #p2-reader');
      if (anchor) return { parent: anchor.parentElement || main, before: anchor };
      const heading = main.querySelector('h1');
      return heading ? { parent: heading.parentElement || main, before: heading.nextElementSibling } : { parent: main, before: main.firstElementChild };
    }
    if (placement === 'footer') {
      const footer = document.getElementById('rkSiteFooter') || document.querySelector('body > footer, body footer');
      return footer?.parentElement ? { parent: footer.parentElement, before: footer } : null;
    }
    return null;
  }

  function createPlacement(placement) {
    const existing = document.getElementById(`rk-ad-placement-${placement}`);
    if (existing) return existing;
    const target = placementTarget(placement);
    if (!target) return null;
    const host = document.createElement('section');
    host.id = `rk-ad-placement-${placement}`;
    host.className = `rk-ad-placement rk-ad-placement-${placement}`;
    host.setAttribute('aria-label', 'Advertisements');
    if (target.before) target.parent.insertBefore(host, target.before);
    else target.parent.appendChild(host);
    return host;
  }

  function loadAdSenseScript(clientId) {
    const selector = `script[data-rk-adsense-client="${CSS.escape(clientId)}"]`;
    if (document.querySelector(selector)) return;
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.rkAdsenseClient = clientId;
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
    document.head.appendChild(script);
  }

  function renderImageAd(ad, host) {
    const imageUrl = validHttpUrl(ad.image_url, true);
    const targetUrl = validHttpUrl(ad.target_url);
    if (!imageUrl) return;

    const card = document.createElement('article');
    card.className = 'rk-ad-card rk-ad-image-card';
    const label = document.createElement('span');
    label.className = 'rk-ad-label';
    label.textContent = 'Advertisement';
    card.appendChild(label);

    const image = document.createElement('img');
    image.src = imageUrl;
    image.alt = String(ad.alt || ad.title || 'Sponsored advertisement').slice(0, 140);
    image.loading = 'lazy';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';

    if (targetUrl) {
      const link = document.createElement('a');
      link.href = targetUrl;
      link.target = '_blank';
      link.rel = 'sponsored noopener noreferrer';
      link.setAttribute('aria-label', `Open sponsored link: ${String(ad.title || 'Advertisement').slice(0, 100)}`);
      link.appendChild(image);
      card.appendChild(link);
    } else {
      card.appendChild(image);
    }
    host.appendChild(card);
  }

  function renderVideoAd(ad, host) {
    const mediaUrl = validHttpUrl(ad.media_url, true);
    const targetUrl = validHttpUrl(ad.target_url);
    if (!mediaUrl) return;

    const card = document.createElement('article');
    card.className = 'rk-ad-card rk-ad-video-card';
    const label = document.createElement('span');
    label.className = 'rk-ad-label';
    label.textContent = 'Advertisement';
    card.appendChild(label);

    const video = document.createElement('video');
    video.src = mediaUrl;
    video.controls = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.setAttribute('aria-label', String(ad.alt || ad.title || 'Sponsored video advertisement').slice(0, 140));
    video.addEventListener('error', () => {
      console.warn('RK BlogSphere sponsored video could not be loaded:', mediaUrl);
    }, { once: true });
    card.appendChild(video);

    if (targetUrl) {
      const link = document.createElement('a');
      link.className = 'rk-ad-cta';
      link.href = targetUrl;
      link.target = '_blank';
      link.rel = 'sponsored noopener noreferrer';
      link.textContent = 'Visit Sponsor';
      card.appendChild(link);
    }
    host.appendChild(card);
  }

  function renderAdSense(ad, host) {
    const clientId = String(ad.adsense_client || '').trim();
    const slotId = String(ad.adsense_slot || '').trim();
    if (!/^ca-pub-\d{10,30}$/.test(clientId) || !/^\d{5,20}$/.test(slotId)) return;

    loadAdSenseScript(clientId);
    const card = document.createElement('article');
    card.className = 'rk-ad-card rk-ad-adsense-card';
    const label = document.createElement('span');
    label.className = 'rk-ad-label';
    label.textContent = 'Advertisement';
    card.appendChild(label);

    const unit = document.createElement('ins');
    unit.className = 'adsbygoogle';
    unit.style.display = 'block';
    unit.dataset.adClient = clientId;
    unit.dataset.adSlot = slotId;
    unit.dataset.adFormat = 'auto';
    unit.dataset.fullWidthResponsive = 'true';
    card.appendChild(unit);
    host.appendChild(card);

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (error) {
      console.warn('RK BlogSphere AdSense unit could not initialize:', error);
    }
  }

  function renderAds(raw) {
    let ads = raw;
    if (typeof ads === 'string') {
      try { ads = JSON.parse(ads || '[]'); } catch (_) { ads = []; }
    }
    if (!Array.isArray(ads)) {
      console.warn('RK BlogSphere public ads feed returned an unexpected response.');
      return;
    }
    ads = ads.slice(0, MAX_ADS).filter(ad => ad && ad.enabled === true);
    lastPublicAds = ads;

    // Reset only ad containers; never rewrite the shared site header or page content.
    document.querySelectorAll('.rk-ad-placement').forEach(node => node.remove());
    const valid = ads.filter(ad => ['header', 'home', 'article', 'footer'].includes(ad.placement));
    for (const ad of valid) {
      const host = createPlacement(ad.placement);
      if (!host) continue;
      if (ad.type === 'image') renderImageAd(ad, host);
      else if (ad.type === 'video') renderVideoAd(ad, host);
      else if (ad.type === 'adsense') renderAdSense(ad, host);
    }
    document.querySelectorAll('.rk-ad-placement').forEach(host => {
      if (!host.children.length) host.remove();
    });

    // Some pages create the shared footer only after the header has restored
    // the Supabase session. Re-render once that footer is inserted so footer
    // ads are not silently skipped on those pages.
    if (ads.some(ad => ad.placement === 'footer') && !document.getElementById('rk-ad-placement-footer') && !latePlacementObserver) {
      latePlacementObserver = new MutationObserver(() => {
        const footer = document.getElementById('rkSiteFooter') || document.querySelector('body > footer, body footer');
        if (!footer || !lastPublicAds.some(ad => ad.placement === 'footer')) return;
        latePlacementObserver.disconnect();
        latePlacementObserver = null;
        renderAds(lastPublicAds);
      });
      latePlacementObserver.observe(document.body, { childList: true, subtree: true });
    }
  }

  async function init() {
    const client = getClient();
    if (!client) {
      console.warn('RK BlogSphere ads were not initialized: Supabase config/client is missing on this page.');
      return;
    }
    try {
      const { data, error } = await client.rpc('get_public_site_ads');
      if (error) throw error;
      renderAds(data);
    } catch (error) {
      // Ads are optional and must never block the website if the RPC is not deployed.
      console.warn('RK BlogSphere ads are unavailable. Check get_public_site_ads and the site_ads setting:', error);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
