/* RK BlogSphere — Three.js Cursor Hero, GSAP ScrollTrigger & Micro-Interactions (`rk-motion-3d.js`) */
(() => {
  "use strict";

  const REDUCED_MOTION = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function loadScriptOnce(id, src) {
    return new Promise((resolve) => {
      if (document.getElementById(id)) return resolve(true);
      const s = document.createElement("script");
      s.id = id;
      s.src = src;
      s.async = true;
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  function initMicroInteractions() {
    document.body.classList.add("rk-ds-active");
    document.addEventListener("pointerdown", (e) => {
      if (REDUCED_MOTION) return;
      const target = e.target.closest("button, a.btn, .rk-cv-btn, .rk-rp-btn, .rk-hd-trigger-btn");
      if (!target) return;
      const rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const dot = document.createElement("span");
      dot.className = "rk-ripple-dot";
      const size = Math.max(rect.width, rect.height) * 0.45;
      dot.style.width = `${size}px`;
      dot.style.height = `${size}px`;
      dot.style.left = `${e.clientX - rect.left}px`;
      dot.style.top = `${e.clientY - rect.top}px`;
      target.appendChild(dot);
      setTimeout(() => dot.remove(), 560);
    }, { passive: true });
  }

  function findHeroMount() {
    const explicit = document.querySelector("[data-rk-three-hero]");
    if (explicit) return explicit;
    const hero = document.querySelector(".rk-cv-hero, .hero, section.hero, main > section:first-of-type");
    if (!hero) return null;
    hero.classList.add("rk-three-hero-stage");
    return hero;
  }

  async function initThreeHero() {
    if (REDUCED_MOTION) return;
    const mount = findHeroMount();
    if (!mount || mount.querySelector("canvas.rk-three-hero-canvas")) return;

    const ok = await loadScriptOnce(
      "rkThreeCdn",
      "https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.min.js"
    );
    const THREE = window.THREE;
    if (!ok || !THREE) return;

    const canvas = document.createElement("canvas");
    canvas.className = "rk-three-hero-canvas";
    mount.prepend(canvas);

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.z = 4.2;

    const geometry = new THREE.IcosahedronGeometry(1.15, 1);
    const material = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      roughness: 0.25,
      metalness: 0.55,
      wireframe: false
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.x = 1.45;
    scene.add(mesh);

    const wire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.26, 1),
      new THREE.MeshBasicMaterial({ color: 0x93c5fd, wireframe: true, transparent: true, opacity: 0.28 })
    );
    wire.position.copy(mesh.position);
    scene.add(wire);

    const ambient = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambient);
    const dir = new THREE.DirectionalLight(0x93c5fd, 1.8);
    dir.position.set(3, 4, 5);
    scene.add(dir);

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e) => {
      const r = mount.getBoundingClientRect();
      if (!r.width || !r.height) return;
      pointer.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.ty = -(((e.clientY - r.top) / r.height) * 2 - 1);
    };
    mount.addEventListener("pointermove", onMove, { passive: true });

    const resize = () => {
      const w = mount.clientWidth || 600;
      const h = mount.clientHeight || 240;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      mesh.position.x = w < 768 ? 0 : 1.55;
      wire.position.x = mesh.position.x;
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });

    let rafId = 0;
    const animate = () => {
      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;

      mesh.rotation.y += 0.006 + pointer.x * 0.025;
      mesh.rotation.x += 0.004 - pointer.y * 0.025;
      mesh.position.y = pointer.y * 0.22;

      wire.rotation.copy(mesh.rotation);
      wire.position.copy(mesh.position);

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    animate();

    window.addEventListener("beforeunload", () => {
      cancelAnimationFrame(rafId);
      renderer.dispose();
    }, { once: true });
  }

  async function initGsapScrollStory() {
    if (REDUCED_MOTION) return;
    const targets = Array.from(document.querySelectorAll("main section, .rk-cv-card, .p5-card, article.rk-vault-row"))
      .filter((el, idx) => idx > 0 && !el.closest("#rkDesktopSidebar"));
    if (!targets.length) return;

    targets.forEach((el) => el.setAttribute("data-rk-reveal", "pending"));

    const gsapOk = await loadScriptOnce("rkGsapCdn", "https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js");
    const stOk = gsapOk
      ? await loadScriptOnce("rkScrollTriggerCdn", "https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/ScrollTrigger.min.js")
      : false;

    if (gsapOk && stOk && window.gsap && window.ScrollTrigger) {
      window.gsap.registerPlugin(window.ScrollTrigger);
      document.documentElement.classList.add("rk-gsap-ready");

      targets.forEach((el) => {
        window.gsap.to(el, {
          opacity: 1,
          y: 0,
          duration: 0.65,
          ease: "power3.out",
          clearProps: "transform",
          scrollTrigger: {
            trigger: el,
            start: "top 88%",
            once: true
          }
        });
      });
    } else {
      targets.forEach((el) => el.removeAttribute("data-rk-reveal"));
    }
  }

  function boot() {
    initMicroInteractions();
    initThreeHero();
    initGsapScrollStory();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
