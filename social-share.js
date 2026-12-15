/* RK BlogSphere - Floating Social Share with Original Brand Logos */
(() => {
  'use strict';

  const ORIGINAL_LOGOS = {
    whatsapp: `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2zm5.6 14.1c-.2.7-1.3 1.3-1.9 1.4-.5.1-1.2.1-1.9-.1-.4-.1-1-.3-1.8-.7-3.1-1.3-5.1-4.5-5.3-4.7-.1-.2-1.3-1.7-1.3-3.2 0-1.5.8-2.3 1.1-2.6.3-.3.6-.4.8-.4h.6c.2 0 .5-.1.7.5.3.7.9 2.2 1 2.4.1.2.1.4 0 .6-.1.2-.2.4-.3.5-.2.2-.3.4-.5.5-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.5 1.5.3.1.5.1.7-.1.2-.2.8-.9 1-1.3.2-.3.4-.3.7-.2.3.1 1.9.9 2.2 1.1.3.2.5.2.6.4.1.2.1.8-.1 1.5z" fill="#ffffff"/></svg>`,
    facebook: `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M15.1 13.4l.4-2.7h-2.6V9c0-.7.4-1.5 1.5-1.5h1.2V5.2s-1.1-.2-2.1-.2c-2.2 0-3.6 1.3-3.6 3.7v2H7.9v2.7h2.4V20h2.9v-6.6h1.9z" fill="#ffffff"/></svg>`,
    telegram: `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.3 6.6L5.2 11.7c-.9.4-.9.9-.2 1.1l3.3 1 7.7-4.9c.4-.2.7-.1.4.1l-6.2 5.6-.2 3.4c.3 0 .5-.1.7-.3l1.6-1.6 3.4 2.5c.6.3 1.1.2 1.2-.6l2.2-10.4c.2-.9-.3-1.3-.8-1z" fill="#ffffff"/></svg>`,
    x: `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 7.5h2.2l2.9 3.9 3.5-3.9h1.8l-4.5 5 4.8 6.5h-2.2l-3.2-4.3-3.8 4.3H7.1l4.8-5.4-4.7-6.1z" fill="#ffffff"/></svg>`,
    copy: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
    check: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
    qr: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14v2"/></svg>`
  };

  function initSocialShare() {
    if (document.getElementById('rkSocialShare')) return;

    const box = document.createElement('div');
    box.id = 'rkSocialShare';

    Object.assign(box.style, {
      position: 'fixed',
      left: '12px',
      top: '50%',
      transform: 'translateY(-50%)',
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
      zIndex: '99990'
    });

    const style = document.createElement('style');
    style.textContent = `
      #rkSocialShare a, #rkSocialShare .rk-social-qr-button {
        width: 44px;
        height: 44px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        text-decoration: none;
        color: #ffffff;
        box-shadow: 0 6px 16px rgba(15, 23, 42, 0.25);
        transition: transform 0.2s ease, box-shadow 0.2s ease;
        border: 1.5px solid rgba(255, 255, 255, 0.35);
        cursor: pointer;
        padding: 0;
      }

      #rkSocialShare a:hover, #rkSocialShare .rk-social-qr-button:hover {
        transform: scale(1.12);
        box-shadow: 0 10px 22px rgba(15, 23, 42, 0.35);
      }

      #rkSocialShare svg {
        display: block;
        pointer-events: none;
      }

      @media(max-width:600px) {
        #rkSocialShare {
          left: 6px !important;
          gap: 7px !important;
        }

        #rkSocialShare a, #rkSocialShare .rk-social-qr-button {
          width: 36px !important;
          height: 36px !important;
        }

        #rkSocialShare svg {
          width: 18px !important;
          height: 18px !important;
        }
      }
    `;

    document.head.appendChild(style);

    const pageURL = encodeURIComponent(window.location.href);
    const pageTitle = encodeURIComponent(document.title);

    const links = [
      {
        svg: ORIGINAL_LOGOS.whatsapp,
        title: 'Share on WhatsApp',
        url: `https://wa.me/?text=${pageTitle}%20${pageURL}`,
        color: '#25D366'
      },
      {
        svg: ORIGINAL_LOGOS.facebook,
        title: 'Share on Facebook',
        url: `https://www.facebook.com/sharer/sharer.php?u=${pageURL}`,
        color: '#1877F2'
      },
      {
        svg: ORIGINAL_LOGOS.telegram,
        title: 'Share on Telegram',
        url: `https://t.me/share/url?url=${pageURL}&text=${pageTitle}`,
        color: '#229ED9'
      },
      {
        svg: ORIGINAL_LOGOS.x,
        title: 'Share on X (Twitter)',
        url: `https://twitter.com/intent/tweet?url=${pageURL}&text=${pageTitle}`,
        color: '#0F172A'
      }
    ];

    links.forEach(item => {
      const a = document.createElement('a');
      a.href = item.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = item.title;
      a.setAttribute('aria-label', item.title);
      a.innerHTML = item.svg;
      a.style.background = item.color;

      box.appendChild(a);
    });

    const copy = document.createElement('a');
    copy.href = '#';
    copy.title = 'Copy Website Link';
    copy.setAttribute('aria-label', 'Copy Website Link');
    copy.innerHTML = ORIGINAL_LOGOS.copy;
    copy.style.background = 'linear-gradient(135deg, #6d28d9, #4f46e5)';

    copy.addEventListener('click', async (e) => {
      e.preventDefault();

      try {
        await navigator.clipboard.writeText(window.location.href);
        copy.innerHTML = ORIGINAL_LOGOS.check;
        copy.title = 'Link Copied!';

        setTimeout(() => {
          copy.innerHTML = ORIGINAL_LOGOS.copy;
          copy.title = 'Copy Website Link';
        }, 1500);
      } catch {
        window.prompt('Copy this link:', window.location.href);
      }
    });

    box.appendChild(copy);

    const qr = document.createElement('button');
    qr.type = 'button';
    qr.className = 'rk-social-qr-button';
    qr.setAttribute('data-rk-open-qr', '');
    qr.title = 'Share website QR flash card';
    qr.setAttribute('aria-label', 'Share website QR flash card');
    qr.innerHTML = ORIGINAL_LOGOS.qr;
    qr.style.background = 'linear-gradient(145deg,#164276,#3758c8)';
    box.appendChild(qr);

    document.body.appendChild(box);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSocialShare);
  } else {
    initSocialShare();
  }
})();
