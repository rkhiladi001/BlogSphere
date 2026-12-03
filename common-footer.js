/* RK BlogSphere - one footer shared by public pages and all role panels */
(() => {
  'use strict';
  function mountFooter() {
    let footer = document.querySelector('footer');
    if (!footer) {
      footer = document.createElement('footer');
      document.body.appendChild(footer);
    }
    footer.id = 'rkSharedFooter';
    footer.className = 'rk-shared-footer';
    footer.innerHTML = `
      <div class="rk-footer-inner">
        <a class="rk-footer-brand" href="index.html" aria-label="RK BlogSphere Home">
          <img class="rk-footer-logo" src="rk-blogspheere-logo.png" alt="RK BlogSphere logo" loading="lazy">
          <span><strong>RK BlogSphere</strong><small>Read • Learn • Grow</small></span>
        </a>
        <nav class="rk-footer-links" aria-label="Footer navigation">
          <a href="index.html">Home</a><a href="phase2-articles.html">Articles</a>
          <a href="about.html">About</a><a href="contact.html">Contact</a>
          <a href="faq.html">FAQ</a><a href="privacy.html">Privacy</a>
          <a href="terms.html">Terms</a><a href="disclaimer.html">Disclaimer</a>
        </nav>
        <div id="rkFooterPublicLinks" class="rk-footer-public-links" aria-label="Additional website links"></div>
      </div>
      <div class="rk-footer-bottom"><p><span id="footerText">© <span id="year"></span> RK BlogSphere. All rights reserved.</span></p></div>`;
    const year = footer.querySelector('#year');
    if (year) year.textContent = String(new Date().getFullYear());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountFooter, {once:true});
  else mountFooter();
})();
