/* RK BlogSphere - Back to top button removed */
(() => {
  "use strict";
  function removeBackToTopButtons() {
    document.querySelectorAll(
      '#scrollTopBtn, .scroll-top, .scroll-top-btn, .back-to-top, [data-rk-back-to-top], .rk-footer-top-button'
    ).forEach(el => el.remove());
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", removeBackToTopButtons);
  } else {
    removeBackToTopButtons();
  }
})();
