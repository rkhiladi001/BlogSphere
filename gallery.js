/* RK BlogSphere Gallery - reads images only from published posts. */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const PAGE_SIZE = 16;
  const SAVED_KEY = "rkb_gallery_saved_v1";
  const cfg = window.BLOGSPHERE_CONFIG || {};

  const ui = {
    search: $("rkg-search"), category: $("rkg-category"), type: $("rkg-type"),
    sort: $("rkg-sort"), savedOnly: $("rkg-saved-only"), refresh: $("rkg-refresh"),
    grid: $("rkg-grid"), message: $("rkg-message"), total: $("rkg-total-count"),
    count: $("rkg-result-count"), more: $("rkg-load-more"), lightbox: $("rkg-lightbox"),
    viewerImage: $("rkg-viewer-image"), viewerTitle: $("rkg-viewer-title"),
    viewerCaption: $("rkg-viewer-caption"), viewerCounter: $("rkg-viewer-counter"),
    openArticle: $("rkg-open-article"), close: $("rkg-close"), prev: $("rkg-prev"),
    next: $("rkg-next"), copy: $("rkg-copy-link"), share: $("rkg-share"), save: $("rkg-save")
  };

  const state = { db: null, images: [], filtered: [], page: 1, saved: readSaved(), activeIndex: -1, previousFocus: null };

  function readSaved() {
    try {
      const value = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
      return new Set(Array.isArray(value) ? value.filter(item => typeof item === "string") : []);
    } catch { return new Set(); }
  }

  function writeSaved() {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify([...state.saved])); }
    catch (error) { console.warn("Gallery saved list could not be stored:", error); }
  }

  function safeImageURL(value) {
    if (!value || typeof value !== "string") return "";
    try {
      const url = new URL(value, location.href);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch { return ""; }
  }

  function addImage(list, post, url, alt, type, index) {
    const safeURL = safeImageURL(url);
    if (!safeURL) return;
    const key = `${post.id || post.title || "article"}|${safeURL}`;
    if (list.some(item => item.key === key)) return;
    list.push({
      key, url: safeURL, alt: String(alt || post.title || "Article image").slice(0, 240),
      title: String(post.title || "Untitled article"), excerpt: String(post.excerpt || ""),
      postId: post.id, categoryId: post.category_id || "", category: "Uncategorized",
      createdAt: post.created_at || "", type, index
    });
  }

  function extractImages(posts) {
    const result = [];
    posts.forEach(post => {
      addImage(result, post, post.cover_image || post.image_url, post.title, "cover", 0);
      if (!post.content) return;
      try {
        const doc = new DOMParser().parseFromString(String(post.content), "text/html");
        Array.from(doc.querySelectorAll("img[src]")).slice(0, 30).forEach((img, index) => {
          addImage(result, post, img.getAttribute("src"), img.getAttribute("alt") || post.title, "inline", index + 1);
        });
      } catch (error) {
        console.warn("Could not inspect article image markup:", error);
      }
    });
    return result;
  }

  function setMessage(message) { ui.message.textContent = message; }

  function emptyState(title, detail) {
    const box = document.createElement("div");
    box.className = "rkg-empty";
    const strong = document.createElement("strong");
    strong.textContent = title;
    const p = document.createElement("p");
    p.textContent = detail;
    box.append(strong, p);
    return box;
  }

  function formatDate(value) {
    if (!value) return "Date unavailable";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }

  function makeCard(item, index) {
    const card = document.createElement("article");
    card.className = "rkg-card";

    const imageWrap = document.createElement("div");
    imageWrap.className = "rkg-image-wrap";
    const image = document.createElement("img");
    image.className = "rkg-image";
    image.src = item.url;
    image.alt = item.alt;
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("click", () => openViewer(index));
    image.addEventListener("error", () => { card.remove(); }, { once: true });

    const type = document.createElement("span");
    type.className = "rkg-image-type";
    type.textContent = item.type === "cover" ? "Featured Cover" : "Article Image";

    const save = document.createElement("button");
    save.type = "button";
    save.className = `rkg-card-save${state.saved.has(item.key) ? " is-saved" : ""}`;
    save.textContent = state.saved.has(item.key) ? "♥" : "♡";
    save.title = state.saved.has(item.key) ? "Remove from saved images" : "Save image";
    save.setAttribute("aria-label", save.title);
    save.addEventListener("click", () => toggleSaved(item));

    imageWrap.append(image, type, save);

    const body = document.createElement("div");
    body.className = "rkg-card-body";
    const title = document.createElement("h2");
    title.className = "rkg-card-title";
    title.textContent = item.title;
    const meta = document.createElement("div");
    meta.className = "rkg-card-meta";
    const category = document.createElement("span");
    category.className = "rkg-card-category";
    category.textContent = item.category;
    const date = document.createElement("span");
    date.textContent = formatDate(item.createdAt);
    meta.append(category, date);
    const open = document.createElement("a");
    open.className = "rkg-card-open";
    open.href = articleURL(item);
    open.textContent = "View Article →";
    body.append(title, meta, open);
    card.append(imageWrap, body);
    return card;
  }

  function articleURL(item) {
    return item.postId ? `phase2-articles.html?article=${encodeURIComponent(item.postId)}` : "phase2-articles.html";
  }

  function buildFilters() {
    const search = ui.search.value.trim().toLowerCase();
    const category = ui.category.value;
    const type = ui.type.value;
    const savedOnly = ui.savedOnly.checked;

    let items = state.images.filter(item => {
      const searchable = `${item.title} ${item.excerpt} ${item.alt} ${item.category}`.toLowerCase();
      if (search && !searchable.includes(search)) return false;
      if (category && item.categoryId !== category) return false;
      if (type !== "all" && item.type !== type) return false;
      if (savedOnly && !state.saved.has(item.key)) return false;
      return true;
    });

    if (ui.sort.value === "oldest") items.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
    else if (ui.sort.value === "title") items.sort((a, b) => a.title.localeCompare(b.title));
    else items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    state.filtered = items;
  }

  function render() {
    buildFilters();
    const end = state.page * PAGE_SIZE;
    const visible = state.filtered.slice(0, end);
    ui.grid.replaceChildren();
    ui.count.textContent = `${state.filtered.length} result${state.filtered.length === 1 ? "" : "s"}`;
    ui.total.textContent = String(state.images.length);

    if (!state.filtered.length) {
      ui.grid.appendChild(emptyState("No images found", ui.savedOnly.checked ? "Save an image to build your personal collection, or change the filters." : "Try another search or category. Images appear here when published articles contain a cover or in-article image."));
      ui.more.hidden = true;
      return;
    }

    visible.forEach((item, index) => ui.grid.appendChild(makeCard(item, index)));
    ui.more.hidden = visible.length >= state.filtered.length;
    ui.more.textContent = `Load More Images (${Math.min(state.filtered.length - visible.length, PAGE_SIZE)} more)`;
    setMessage("Browse images from published articles. Select an image to open the viewer.");
  }

  function populateCategories(categories) {
    const current = ui.category.value;
    const options = [new Option("All categories", "")];
    categories.forEach(category => options.push(new Option(category.name, category.id)));
    ui.category.replaceChildren(...options);
    if (categories.some(category => category.id === current)) ui.category.value = current;
  }

  function toggleSaved(item) {
    if (state.saved.has(item.key)) state.saved.delete(item.key);
    else state.saved.add(item.key);
    writeSaved();
    render();
    if (!ui.lightbox.hidden && state.activeIndex >= 0) updateViewer();
  }

  function openViewer(index) {
    if (index < 0 || index >= state.filtered.length) return;
    state.activeIndex = index;
    state.previousFocus = document.activeElement;
    updateViewer();
    ui.lightbox.hidden = false;
    document.body.classList.add("rkg-modal-open");
    ui.close.focus();
  }

  function updateViewer() {
    const item = state.filtered[state.activeIndex];
    if (!item) return;
    ui.viewerImage.src = item.url;
    ui.viewerImage.alt = item.alt;
    ui.viewerTitle.textContent = item.title;
    ui.viewerCaption.textContent = `${item.category} • ${item.type === "cover" ? "Featured cover" : "Article image"} • ${formatDate(item.createdAt)}`;
    ui.openArticle.href = articleURL(item);
    ui.viewerCounter.textContent = `${state.activeIndex + 1} / ${state.filtered.length}`;
    ui.save.textContent = state.saved.has(item.key) ? "♥ Saved" : "♡ Save Image";
  }

  function closeViewer() {
    ui.lightbox.hidden = true;
    ui.viewerImage.removeAttribute("src");
    document.body.classList.remove("rkg-modal-open");
    if (state.previousFocus && typeof state.previousFocus.focus === "function") state.previousFocus.focus();
  }

  function moveViewer(delta) {
    if (!state.filtered.length) return;
    state.activeIndex = (state.activeIndex + delta + state.filtered.length) % state.filtered.length;
    updateViewer();
  }

  async function copyText(value) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Image link copied.");
    } catch {
      const field = document.createElement("textarea");
      field.value = value;
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      const copied = document.execCommand("copy");
      field.remove();
      setMessage(copied ? "Image link copied." : "Could not copy the link on this browser.");
    }
  }

  async function loadGallery() {
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
      setMessage("Supabase is not configured. Please check config.js.");
      ui.grid.appendChild(emptyState("Gallery is not connected", "Check the Supabase project URL and public key in config.js."));
      return;
    }

    ui.refresh.disabled = true;
    ui.refresh.textContent = "Loading...";
    setMessage("Loading published article images...");

    try {
      state.db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
      const [postsResult, categoriesResult] = await Promise.all([
        state.db.from("posts").select("*").ilike("status", "published").order("created_at", { ascending: false }).limit(600),
        state.db.from("categories").select("id,name").order("name")
      ]);

      if (postsResult.error) throw postsResult.error;
      const categories = categoriesResult.error ? [] : (categoriesResult.data || []);
      const categoryNames = new Map(categories.map(category => [String(category.id), category.name]));
      populateCategories(categories);
      state.images = extractImages(postsResult.data || []);
      state.images.forEach(item => { item.category = categoryNames.get(String(item.categoryId)) || "Uncategorized"; });
      state.page = 1;
      ui.total.textContent = String(state.images.length);
      if (!state.images.length) setMessage("No published article images are available yet.");
      render();
    } catch (error) {
      console.error("RK BlogSphere gallery load failed:", error);
      setMessage(`Could not load gallery: ${error.message || "Please try again."}`);
      ui.grid.replaceChildren(emptyState("Unable to load images", "Check your Supabase connection, posts table SELECT policy, and try Refresh."));
      ui.count.textContent = "0 results";
      ui.total.textContent = "0";
    } finally {
      ui.refresh.disabled = false;
      ui.refresh.textContent = "Refresh";
    }
  }

  [ui.search, ui.category, ui.type, ui.sort, ui.savedOnly].forEach(control => {
    control.addEventListener(control === ui.search ? "input" : "change", () => { state.page = 1; render(); });
  });
  ui.refresh.addEventListener("click", loadGallery);
  ui.more.addEventListener("click", () => { state.page += 1; render(); });
  ui.close.addEventListener("click", closeViewer);
  ui.prev.addEventListener("click", () => moveViewer(-1));
  ui.next.addEventListener("click", () => moveViewer(1));
  ui.copy.addEventListener("click", () => {
    const item = state.filtered[state.activeIndex];
    if (item) copyText(item.url);
  });
  ui.share.addEventListener("click", async () => {
    const item = state.filtered[state.activeIndex];
    if (!item) return;
    const shareData = { title: item.title, text: `Image from RK BlogSphere: ${item.title}`, url: item.url };
    try {
      if (navigator.share) await navigator.share(shareData);
      else await copyText(item.url);
    } catch (error) {
      if (error?.name !== "AbortError") setMessage("Sharing is not available on this device.");
    }
  });
  ui.save.addEventListener("click", () => {
    const item = state.filtered[state.activeIndex];
    if (item) toggleSaved(item);
  });
  ui.lightbox.addEventListener("click", event => { if (event.target === ui.lightbox) closeViewer(); });
  document.addEventListener("keydown", event => {
    if (ui.lightbox.hidden) return;
    if (event.key === "Escape") closeViewer();
    else if (event.key === "ArrowLeft") moveViewer(-1);
    else if (event.key === "ArrowRight") moveViewer(1);
  });

  loadGallery();
})();
