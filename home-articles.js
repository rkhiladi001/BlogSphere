/* RK BlogSphere — Dedicated Home Page Articles Feed, Search, Filter & Rich Reader */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const cfg = window.BLOGSPHERE_CONFIG || {};

  const homeState = {
    db: null,
    posts: [],
    categories: [],
    requestId: 0
  };

  function esc(val) {
    return String(val ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[ch]));
  }

  function getClient() {
    if (homeState.db) return homeState.db;
    if (window.RK_SUPABASE_CLIENT) {
      homeState.db = window.RK_SUPABASE_CLIENT;
    } else if (typeof window.getRKSupabaseClient === "function") {
      homeState.db = window.getRKSupabaseClient();
    } else if (window.supabase?.createClient && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
      homeState.db = window.RK_SUPABASE_CLIENT = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    }
    return homeState.db;
  }

  function formatDate(raw) {
    if (!raw) return "Recent";
    try {
      return new Date(raw).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    } catch {
      return "Recent";
    }
  }

  function estimateReadMinutes(post) {
    const plain = String(post?.content || post?.excerpt || "").replace(/<[^>]+>/g, " ").trim();
    const words = plain ? plain.split(/\s+/).length : 0;
    return Math.max(1, Math.ceil(words / 200));
  }

  function categoryName(catId) {
    if (!catId) return "General";
    const found = homeState.categories.find((c) => String(c.id) === String(catId));
    return found?.name || "General";
  }

  function sanitizeArticleHtml(rawHtml) {
    const raw = String(rawHtml || "").trim();
    if (!raw) return "<p>No article content available.</p>";
    // Plain text fallback if no HTML tags exist
    if (!/<[a-z][\s\S]*>/i.test(raw)) {
      return `<p>${esc(raw).replace(/\n{2,}/g, "</p><p>").replace(/\n/g, "<br>")}</p>`;
    }
    const doc = new DOMParser().parseFromString(raw, "text/html");
    const allowedTags = new Set([
      "P", "BR", "B", "STRONG", "I", "EM", "U", "S", "H1", "H2", "H3", "H4", "H5", "H6",
      "UL", "OL", "LI", "BLOCKQUOTE", "A", "IMG", "DIV", "SPAN", "HR",
      "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "PRE", "CODE", "VIDEO", "SOURCE", "FIGURE", "FIGCAPTION"
    ]);
    const cleanNode = (node) => {
      [...node.children].forEach((el) => {
        if (!allowedTags.has(el.tagName)) {
          el.replaceWith(document.createTextNode(el.textContent || ""));
          return;
        }
        [...el.attributes].forEach((attr) => {
          const name = attr.name.toLowerCase();
          const val = attr.value || "";
          if (name.startsWith("on")) { el.removeAttribute(attr.name); return; }
          if ((name === "href" || name === "src") && !/^(https?:|data:image\/|blob:|\/)/i.test(val.trim())) {
            el.removeAttribute(attr.name);
          }
        });
        if (el.tagName === "A") {
          el.setAttribute("target", "_blank");
          el.setAttribute("rel", "noopener noreferrer");
        }
        if (el.tagName === "IMG") {
          el.loading = "lazy";
          el.style.maxWidth = "100%";
          el.style.borderRadius = "14px";
        }
        if (el.tagName === "VIDEO") {
          el.controls = true;
          el.playsInline = true;
          el.style.maxWidth = "100%";
          el.style.borderRadius = "14px";
        }
        cleanNode(el);
      });
    };
    cleanNode(doc.body);
    return doc.body.innerHTML;
  }

  function setFeedStatus(text) {
    const el = $("feedStatus");
    if (el) el.textContent = text || "";
  }

  async function loadCategories() {
    const db = getClient();
    const select = $("categoryFilter");
    if (!db) return;
    try {
      const { data, error } = await db.from("categories").select("id,name").order("name", { ascending: true });
      if (error) throw error;
      homeState.categories = data || [];
      if (select) {
        const current = select.value;
        select.innerHTML = '<option value="">All categories</option>' +
          homeState.categories.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
        if (current) select.value = current;
      }
    } catch (err) {
      console.warn("Home categories load:", err.message || err);
    }
  }

  function renderFeaturedSection() {
    const host = $("featuredPosts");
    if (!host) return;
    const featured = homeState.posts.filter((p) => p.featured === true).slice(0, 3);
    const picks = featured.length ? featured : homeState.posts.slice(0, 3);

    if (!picks.length) {
      host.innerHTML = '<div class="rkb-featured-empty">Featured stories will appear here when articles are published.</div>';
      return;
    }

    host.innerHTML = picks.map((post, idx) => {
      const cover = post.cover_image || post.image_url || "";
      const isVideoCover = /\.(mp4|webm|mov)(\?|$)/i.test(cover);
      const media = cover
        ? (isVideoCover
            ? `<video src="${esc(cover)}" muted playsinline preload="metadata" style="width:100%;height:100%;object-fit:cover;"></video>`
            : `<img src="${esc(cover)}" alt="${esc(post.title)}" loading="lazy" decoding="async">`)
        : '<div class="rkb-featured-placeholder"><span>RK</span><b>BlogSphere</b></div>';

      return `
        <article class="rkb-featured-card ${idx === 0 ? "is-primary" : ""}">
          <button class="rkb-featured-media" type="button" data-home-open-post="${esc(post.id)}" aria-label="Read ${esc(post.title)}">${media}</button>
          <div class="rkb-featured-copy">
            <span class="rkb-featured-tag">${featured.length ? "FEATURED" : "LATEST PICK"} · ${esc(categoryName(post.category_id))}</span>
            <button class="rkb-featured-title" type="button" data-home-open-post="${esc(post.id)}">${esc(post.title)}</button>
            <p>${esc(post.excerpt || "Discover this story on RK BlogSphere.")}</p>
            <div class="rkb-featured-meta">${esc(post.author_name || "RK BlogSphere")} <span>•</span> ${formatDate(post.created_at)} <span>•</span> ${estimateReadMinutes(post)} min read</div>
            <button class="rkb-featured-read" type="button" data-home-open-post="${esc(post.id)}">Read story <span>→</span></button>
          </div>
        </article>
      `;
    }).join("");
  }

  function renderLatestGrid() {
    const host = $("posts");
    if (!host) return;

    if (!homeState.posts.length) {
      host.innerHTML = `
        <div class="home-article-empty">
          <strong>No Articles Found</strong>
          <p>Published articles will appear here automatically.</p>
        </div>
      `;
      return;
    }

    host.innerHTML = homeState.posts.map((post) => {
      const cover = post.cover_image || post.image_url || "";
      const isVideoCover = /\.(mp4|webm|mov)(\?|$)/i.test(cover);
      const imageHtml = cover
        ? (isVideoCover
            ? `<video class="home-article-cover" src="${esc(cover)}" muted playsinline preload="metadata"></video>`
            : `<img class="home-article-cover" src="${esc(cover)}" alt="${esc(post.title)}" loading="lazy" decoding="async">`)
        : `<div class="home-article-placeholder" aria-label="No cover image"><span>RK</span><strong>BlogSphere</strong></div>`;

      return `
        <article class="home-article-card">
          <div class="home-article-media">
            <button class="home-article-image-button" type="button" data-home-open-post="${esc(post.id)}" aria-label="Read ${esc(post.title)}">
              ${imageHtml}
            </button>
            <span class="home-article-image-label">${esc(categoryName(post.category_id))}</span>
          </div>
          <div class="home-article-card-body">
            <span class="home-article-category">${esc(categoryName(post.category_id))} · ${estimateReadMinutes(post)} min read</span>
            <button class="home-article-title" type="button" data-home-open-post="${esc(post.id)}">${esc(post.title)}</button>
            <p class="home-article-excerpt">${esc(post.excerpt || "Read this article on RK BlogSphere.")}</p>
            <div class="home-article-meta">
              <span class="home-article-brand"><img src="rk-blogspheere-logo.png" alt="" loading="lazy"> RK BlogSphere</span>
              <span>${esc(post.author_name || "Author")}</span>
              <span>${formatDate(post.created_at)}</span>
            </div>
            <div class="home-article-actions">
              <button class="home-article-read" type="button" data-home-open-post="${esc(post.id)}">Read Article</button>
              <a class="home-article-save" href="phase3-reader.html?id=${encodeURIComponent(post.id)}" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center;">Full Reader ↗</a>
            </div>
          </div>
        </article>
      `;
    }).join("");
  }

  async function loadHomeArticles() {
    const db = getClient();
    const host = $("posts");
    if (!db || !host) return;

    const reqId = ++homeState.requestId;
    setFeedStatus("Loading articles...");

    try {
      const sort = $("articleSort")?.value || "newest";
      const search = ($("searchInput")?.value || "").trim();
      const category = $("categoryFilter")?.value || "";

      let query = db.from("posts").select("*").eq("status", "published");
      if (sort === "oldest") query = query.order("created_at", { ascending: true });
      else if (sort === "title") query = query.order("title", { ascending: true });
      else query = query.order("created_at", { ascending: false });

      if (search) query = query.ilike("title", `%${search}%`);
      if (category) query = query.eq("category_id", category);

      const { data, error } = await query.limit(120);
      if (error) throw error;
      if (reqId !== homeState.requestId) return;

      homeState.posts = data || [];
      renderFeaturedSection();
      renderLatestGrid();
      setFeedStatus(homeState.posts.length ? `${homeState.posts.length} published article${homeState.posts.length === 1 ? "" : "s"}` : "No articles found.");
    } catch (err) {
      console.error("Home articles load error:", err);
      setFeedStatus("Unable to load articles.");
      host.innerHTML = `<div class="home-article-empty"><strong>Unable to load articles</strong><p>${esc(err.message || "Please refresh the page.")}</p></div>`;
    }
  }

  async function openHomeArticleModal(postId) {
    const modal = $("modal");
    const modalContent = $("modalContent");
    const db = getClient();
    if (!modal || !modalContent || !db) {
      location.href = `phase3-reader.html?id=${encodeURIComponent(postId)}`;
      return;
    }

    let post = homeState.posts.find((p) => String(p.id) === String(postId));
    if (!post) {
      const { data } = await db.from("posts").select("*").eq("id", postId).maybeSingle();
      post = data;
    }
    if (!post) return;

    const cover = post.cover_image || post.image_url || "";
    const isVideoCover = /\.(mp4|webm|mov)(\?|$)/i.test(cover);
    const coverHtml = cover
      ? (isVideoCover
          ? `<video src="${esc(cover)}" controls playsinline class="single-post-cover" style="width:100%;max-height:380px;border-radius:16px;"></video>`
          : `<img src="${esc(cover)}" alt="${esc(post.title)}" class="single-post-cover">`)
      : "";

    modalContent.innerHTML = `
      <article class="single-post">
        ${coverHtml}
        <span style="display:inline-block;margin-top:8px;font-weight:800;color:#1d4ed8;">${esc(categoryName(post.category_id))} · ${estimateReadMinutes(post)} min read</span>
        <h1>${esc(post.title)}</h1>
        <p>By <strong>${esc(post.author_name || "RK BlogSphere")}</strong> · ${formatDate(post.created_at)}</p>
        <div class="post-content" style="line-height:1.8;margin-top:14px;">${sanitizeArticleHtml(post.content || post.excerpt || "")}</div>
        <div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap;">
          <a class="btn" href="phase3-reader.html?id=${encodeURIComponent(post.id)}" style="text-decoration:none;">Open in Full Reader ↗</a>
        </div>
      </article>
    `;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function bindHomeArticleEvents() {
    let searchTimer = null;
    $("searchInput")?.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(loadHomeArticles, 260);
    });
    $("categoryFilter")?.addEventListener("change", loadHomeArticles);
    $("articleSort")?.addEventListener("change", loadHomeArticles);
    $("refreshBtn")?.addEventListener("click", async () => {
      await loadCategories();
      await loadHomeArticles();
    });

    document.addEventListener("click", (ev) => {
      const openBtn = ev.target.closest("[data-home-open-post]");
      if (openBtn) {
        ev.preventDefault();
        openHomeArticleModal(openBtn.dataset.homeOpenPost);
        return;
      }
      if (ev.target.closest("#closeModal") || ev.target.id === "modal") {
        const modal = $("modal");
        if (modal) modal.hidden = true;
        document.body.style.overflow = "";
      }
    });
  }

  async function initHomeArticles() {
    if (!$("posts") && !$("featuredPosts")) return;
    bindHomeArticleEvents();
    await loadCategories();
    await loadHomeArticles();
  }

  window.RK_HOME_ARTICLES = {
    reload: loadHomeArticles,
    open: openHomeArticleModal
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initHomeArticles);
  } else {
    initHomeArticles();
  }
})();
