/* RK BlogSphere Articles Library + Reader Tools */
(() => {
  "use strict";

  const cfg = window.BLOGSPHERE_CONFIG || {};
  const $ = id => document.getElementById(id);
  const list = $("p2-article-list");
  const pagination = $("p2-pagination");
  const reader = $("p2-reader");
  const content = $("p2-reader-content");
  const related = $("p2-related");
  const msg = $("p2-list-message");

  if (!list || !pagination || !reader || !content || !msg) return;

  let db;
  try {
    db = typeof window.getRKSupabaseClient === "function"
      ? window.getRKSupabaseClient()
      : window.supabase?.createClient?.(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  } catch (error) {
    msg.textContent = "Supabase connection is not ready: " + error.message;
    return;
  }
  if (!db) {
    msg.textContent = "Supabase is not configured. Please check config.js.";
    return;
  }

  const PAGE_SIZE = 8;
  const PUBLIC_STATUSES = new Set(["published", "approved", "live"]);
  let allArticles = [];
  let filteredArticles = [];
  let currentPage = 1;
  let currentArticle = null;
  let fontSize = 18;
  let wideMode = false;
  let readerTheme = "light";

  const text = (tag, value, className) => {
    const el = document.createElement(tag);
    el.textContent = value || "";
    if (className) el.className = className;
    return el;
  };
  const escape = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
  const publicArticle = post => PUBLIC_STATUSES.has(String(post?.status || "").trim().toLowerCase());
  const dateLabel = value => value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

  function safeHTML(html) {
    const doc = new DOMParser().parseFromString(html || "", "text/html");
    const allowed = new Set(["P", "BR", "B", "STRONG", "I", "EM", "U", "S", "H2", "H3", "H4", "UL", "OL", "LI", "BLOCKQUOTE", "A", "IMG", "DIV", "SPAN", "HR", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD"]);
    function clean(node) {
      Array.from(node.childNodes).forEach(child => {
        if (child.nodeType === Node.COMMENT_NODE) { child.remove(); return; }
        if (child.nodeType !== Node.ELEMENT_NODE) return;
        if (!allowed.has(child.tagName)) { child.replaceWith(doc.createTextNode(child.textContent || "")); return; }
        Array.from(child.attributes).forEach(attr => {
          const name = attr.name.toLowerCase();
          const value = attr.value;
          if (child.tagName === "A" && name === "href") {
            try {
              const url = new URL(value, location.origin);
              if (!["https:", "http:", "mailto:"].includes(url.protocol)) child.removeAttribute(attr.name);
              else { child.setAttribute("rel", "noopener noreferrer"); if (url.protocol !== "mailto:") child.setAttribute("target", "_blank"); }
            } catch { child.removeAttribute(attr.name); }
          } else if (child.tagName === "IMG" && ["src", "alt", "title"].includes(name)) {
            if (name === "src") {
              try { const url = new URL(value, location.origin); if (!["https:", "http:"].includes(url.protocol)) child.removeAttribute(attr.name); else child.setAttribute("src", url.href); }
              catch { child.removeAttribute(attr.name); }
            }
          } else {
            child.removeAttribute(attr.name);
          }
        });
        clean(child);
      });
    }
    clean(doc.body);
    return doc.body.innerHTML;
  }

  function getCoverURL(value) {
    if (!value) return "";
    try {
      const url = new URL(value, location.origin);
      return ["https:", "http:"].includes(url.protocol) ? url.href : "";
    } catch { return ""; }
  }

  function categoryName(id) {
    const select = $("p2-category");
    const option = select && Array.from(select.options).find(item => item.value === String(id));
    return option?.textContent || "Community Article";
  }

  function makeCard(post) {
    const card = document.createElement("article");
    card.className = "p2-article-card";
    const cover = getCoverURL(post.cover_image || post.image_url);
    const media = document.createElement("div");
    media.className = "p2-card-media";
    if (cover) {
      const img = document.createElement("img");
      img.src = cover; img.alt = post.title || "Article cover"; img.loading = "lazy"; img.decoding = "async";
      media.appendChild(img);
    } else {
      media.innerHTML = '<div class="p2-card-placeholder"><span>RK</span><strong>BlogSphere</strong></div>';
    }
    const badge = text("span", categoryName(post.category_id), "p2-card-category");
    media.appendChild(badge);
    card.appendChild(media);

    const body = document.createElement("div");
    body.className = "p2-card-body";
    body.appendChild(text("small", `${post.author_name || "RK BlogSphere Author"}  •  ${dateLabel(post.created_at)}`, "p2-card-meta"));
    const title = text("h2", post.title || "Untitled Article");
    body.appendChild(title);
    body.appendChild(text("p", post.excerpt || "Open this article to read the full story.", "p2-card-excerpt"));
    const open = text("button", "Read Article →", "p2-card-open");
    open.type = "button"; open.addEventListener("click", () => openArticle(post));
    body.appendChild(open);
    card.appendChild(body);
    return card;
  }

  function renderPagination() {
    pagination.innerHTML = "";
    const totalPages = Math.ceil(filteredArticles.length / PAGE_SIZE);
    if (totalPages <= 1) return;
    const prev = text("button", "← Previous", "p2-page-button");
    prev.disabled = currentPage <= 1;
    prev.addEventListener("click", () => { currentPage--; renderList(); window.scrollTo({ top: 0, behavior: "smooth" }); });
    const label = text("span", `Page ${currentPage} of ${totalPages}`, "p2-page-label");
    const next = text("button", "Next →", "p2-page-button");
    next.disabled = currentPage >= totalPages;
    next.addEventListener("click", () => { currentPage++; renderList(); window.scrollTo({ top: 0, behavior: "smooth" }); });
    pagination.append(prev, label, next);
  }

  function applyFilters() {
    const query = ($("p2-search")?.value || "").trim().toLowerCase();
    const category = $("p2-category")?.value || "";
    const sort = $("p2-sort")?.value || "newest";
    filteredArticles = allArticles.filter(post => {
      const matchesCategory = !category || String(post.category_id || "") === category;
      const matchesQuery = !query || `${post.title || ""} ${post.excerpt || ""} ${post.author_name || ""}`.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
    filteredArticles.sort((a, b) => {
      if (sort === "title") return String(a.title || "").localeCompare(String(b.title || ""));
      const diff = new Date(a.created_at || 0) - new Date(b.created_at || 0);
      return sort === "oldest" ? diff : -diff;
    });
    currentPage = 1;
    renderList();
  }

  function renderList() {
    reader.hidden = true;
    list.hidden = false;
    pagination.hidden = false;
    list.innerHTML = "";
    const start = (currentPage - 1) * PAGE_SIZE;
    const entries = filteredArticles.slice(start, start + PAGE_SIZE);
    if (!entries.length) {
      msg.textContent = allArticles.length ? "No articles match your search or category." : "No published articles found. Check that the visibility SQL migration has been run and published records remain in Supabase.";
      pagination.innerHTML = "";
      return;
    }
    msg.textContent = `${filteredArticles.length} article${filteredArticles.length === 1 ? "" : "s"} available`;
    entries.forEach(post => list.appendChild(makeCard(post)));
    renderPagination();
  }

  async function loadCategories() {
    const select = $("p2-category");
    if (!select) return;
    try {
      const { data, error } = await db.from("categories").select("id,name").order("name", { ascending: true });
      if (error) throw error;
      (data || []).forEach(item => {
        const option = document.createElement("option");
        option.value = item.id; option.textContent = item.name;
        select.appendChild(option);
      });
    } catch (error) { console.warn("Article categories could not be loaded:", error.message); }
  }

  async function loadRelated(post) {
    if (!related) return;
    related.innerHTML = "";
    const { data, error } = await db.from("posts")
      .select("id,title,excerpt,cover_image,image_url,status,author_id,author_name,category_id,created_at,content")
      .order("created_at", { ascending: false }).limit(80);
    if (error) { console.warn("Related articles error:", error.message); return; }
    const matches = (data || []).filter(item => publicArticle(item) && item.id !== post.id && (!post.category_id || item.category_id === post.category_id)).slice(0, 3);
    matches.forEach(item => related.appendChild(makeCard(item)));
  }

  async function openArticle(post) {
    if (!publicArticle(post)) { msg.textContent = "This article is not publicly available."; return; }
    currentArticle = post;
    list.hidden = true; pagination.hidden = true; reader.hidden = false; msg.textContent = "";
    reader.className = `p2-reader-shell theme-${readerTheme}${wideMode ? " p2-reader-wide" : ""}`;
    content.style.setProperty("--p2-reader-font-size", `${fontSize}px`);
    content.innerHTML = "";

    const title = text("h1", post.title || "Untitled Article");
    title.className = "p2-article-title";
    content.appendChild(title);
    const meta = text("div", `${post.author_name || "RK BlogSphere Author"}  •  ${dateLabel(post.created_at)}  •  ${categoryName(post.category_id)}`, "p2-article-detail-meta");
    content.appendChild(meta);
    const cover = getCoverURL(post.cover_image || post.image_url);
    if (cover) {
      const img = document.createElement("img"); img.src = cover; img.alt = post.title || "Article cover"; img.className = "p2-reader-cover";
      content.appendChild(img);
    }
    if (post.excerpt) content.appendChild(text("p", post.excerpt, "p2-article-lead"));
    const body = document.createElement("div"); body.className = "p2-article-body"; body.innerHTML = safeHTML(post.content || "");
    content.appendChild(body);
    await loadRelated(post);

    const url = new URL(location.href); url.searchParams.set("article", post.id); history.replaceState({}, "", url);
    reader.scrollIntoView({ behavior: "smooth", block: "start" });
    updateReadingProgress();
  }

  function updateReadingProgress() {
    const bar = $("p2-reading-progress-bar");
    if (!bar || reader.hidden) return;
    const rect = content.getBoundingClientRect();
    const total = Math.max(1, content.offsetHeight - window.innerHeight * 0.55);
    const done = Math.min(total, Math.max(0, -rect.top + window.innerHeight * 0.25));
    bar.style.width = `${Math.max(0, Math.min(100, done / total * 100))}%`;
  }

  function setupReaderTools() {
    $("p2-font-down")?.addEventListener("click", () => { fontSize = Math.max(14, fontSize - 1); content.style.setProperty("--p2-reader-font-size", `${fontSize}px`); });
    $("p2-font-up")?.addEventListener("click", () => { fontSize = Math.min(26, fontSize + 1); content.style.setProperty("--p2-reader-font-size", `${fontSize}px`); });
    $("p2-width-toggle")?.addEventListener("click", () => { wideMode = !wideMode; reader.classList.toggle("p2-reader-wide", wideMode); });
    document.querySelectorAll("[data-reader-theme]").forEach(button => button.addEventListener("click", () => {
      readerTheme = button.dataset.readerTheme;
      reader.classList.remove("theme-light", "theme-sepia", "theme-dark"); reader.classList.add(`theme-${readerTheme}`);
      document.querySelectorAll("[data-reader-theme]").forEach(item => item.classList.toggle("is-active", item === button));
    }));
    $("p2-copy-link")?.addEventListener("click", async () => {
      if (!currentArticle) return;
      const url = new URL(location.href); url.searchParams.set("article", currentArticle.id);
      try { await navigator.clipboard.writeText(url.href); msg.textContent = "Article link copied."; }
      catch { msg.textContent = url.href; }
    });
    $("p2-share")?.addEventListener("click", async () => {
      if (!currentArticle) return;
      const url = new URL(location.href); url.searchParams.set("article", currentArticle.id);
      const shareData = { title: currentArticle.title || "RK BlogSphere Article", text: currentArticle.excerpt || "Read this article on RK BlogSphere", url: url.href };
      if (navigator.share) { try { await navigator.share(shareData); } catch (error) { if (error.name !== "AbortError") msg.textContent = "Sharing could not be opened."; } }
      else { try { await navigator.clipboard.writeText(url.href); msg.textContent = "Sharing is not supported here. Link copied instead."; } catch { msg.textContent = url.href; } }
    });
    $("p2-print")?.addEventListener("click", () => window.print());
    $("p2-back")?.addEventListener("click", () => {
      currentArticle = null; reader.hidden = true; list.hidden = false; pagination.hidden = false;
      const url = new URL(location.href); url.searchParams.delete("article"); history.replaceState({}, "", url);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    window.addEventListener("scroll", updateReadingProgress, { passive: true });
  }

  function setupFilters() {
    $("p2-search")?.addEventListener("input", applyFilters);
    $("p2-category")?.addEventListener("change", applyFilters);
    $("p2-sort")?.addEventListener("change", applyFilters);
    const grid = $("p2-grid-view"), row = $("p2-list-view");
    grid?.addEventListener("click", () => { list.classList.remove("p2-list-mode"); grid.classList.add("is-active"); row?.classList.remove("is-active"); grid.setAttribute("aria-pressed", "true"); row?.setAttribute("aria-pressed", "false"); });
    row?.addEventListener("click", () => { list.classList.add("p2-list-mode"); row.classList.add("is-active"); grid?.classList.remove("is-active"); row.setAttribute("aria-pressed", "true"); grid?.setAttribute("aria-pressed", "false"); });
  }

  async function loadArticles() {
    msg.textContent = "Loading articles...";
    try {
      const { data, error } = await db.from("posts")
        .select("id,title,excerpt,cover_image,image_url,content,status,author_id,author_name,category_id,created_at")
        .order("created_at", { ascending: false }).limit(1000);
      if (error) throw error;
      // Supabase RLS exposes published rows and a signed-in user's own records.
      // The client keeps drafts/private records off the public article library.
      allArticles = (data || []).filter(publicArticle);
      applyFilters();
      const requestedId = new URLSearchParams(location.search).get("article");
      if (requestedId) {
        const match = allArticles.find(item => String(item.id) === requestedId);
        if (match) await openArticle(match);
      }
    } catch (error) {
      console.error("Article loading failed:", error);
      msg.textContent = "Could not load articles: " + error.message + ". Check the posts SELECT policy and the published status values.";
    }
  }

  setupReaderTools();
  setupFilters();
  (async () => {
    await loadCategories();
    await loadArticles();
  })();
})();
