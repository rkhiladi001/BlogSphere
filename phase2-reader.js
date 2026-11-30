/* RK BlogSphere Phase 2 Reader */

(() => {
  "use strict";

  const cfg = window.BLOGSPHERE_CONFIG || {};

  if (!window.supabase || !cfg.SUPABASE_URL ||
      !cfg.SUPABASE_ANON_KEY) {
    return;
  }

  const db = window.supabase.createClient(
    cfg.SUPABASE_URL,
    cfg.SUPABASE_ANON_KEY
  );

  const $ = id => document.getElementById(id);

  const list = $("p2-article-list");
  const pagination = $("p2-pagination");
  const reader = $("p2-reader");
  const content = $("p2-reader-content");
  const related = $("p2-related");
  const msg = $("p2-list-message");

  const PAGE_SIZE = 6;

  let currentPage = 1;
  let articles = [];

  function makeElement(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text || "";
    return el;
  }

  function safeHTML(html) {
    const doc = new DOMParser().parseFromString(
      html || "",
      "text/html"
    );

    const allowed = new Set([
      "P", "BR", "B", "STRONG", "I", "EM",
      "U", "H2", "H3", "H4", "UL", "OL",
      "LI", "BLOCKQUOTE", "A", "IMG",
      "DIV", "SPAN", "HR"
    ]);

    function clean(node) {
      Array.from(node.childNodes).forEach(child => {
        if (child.nodeType === Node.COMMENT_NODE) {
          child.remove();
          return;
        }

        if (child.nodeType !== Node.ELEMENT_NODE) {
          return;
        }

        if (!allowed.has(child.tagName)) {
          child.replaceWith(
            doc.createTextNode(child.textContent || "")
          );
          return;
        }

        Array.from(child.attributes).forEach(attr => {
          const name = attr.name.toLowerCase();
          const value = attr.value;

          if (
            child.tagName === "A" &&
            name === "href"
          ) {
            if (
              !value.startsWith("https://") &&
              !value.startsWith("http://") &&
              !value.startsWith("mailto:")
            ) {
              child.removeAttribute(attr.name);
            }
          } else if (
            child.tagName === "IMG" &&
            (name === "src" || name === "alt")
          ) {
            if (name === "src" &&
                !value.startsWith("https://") &&
                !value.startsWith("http://")) {
              child.removeAttribute(attr.name);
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

  function makeCard(post) {
    const card = document.createElement("article");
    card.className = "p2-card";

    if (post.cover_image) {
      const img = document.createElement("img");

      try {
        const url = new URL(post.cover_image);

        if (
          url.protocol === "http:" ||
          url.protocol === "https:"
        ) {
          img.src = url.href;
          img.alt = post.title || "Article image";
          img.style.maxWidth = "100%";
          card.appendChild(img);
        }
      } catch {}
    }

    card.appendChild(makeElement("h2", post.title));
    card.appendChild(makeElement("p", post.excerpt));

    const button = makeElement("button", "Read Article");

    button.addEventListener("click", () => {
      openArticle(post);
    });

    card.appendChild(button);

    return card;
  }

  function renderPagination() {
    pagination.innerHTML = "";

    const totalPages = Math.ceil(
      articles.length / PAGE_SIZE
    );

    if (totalPages <= 1) return;

    const prev = makeElement("button", "Previous");

    prev.disabled = currentPage === 1;

    prev.addEventListener("click", () => {
      currentPage--;
      renderList();
    });

    pagination.appendChild(prev);

    const pageText = makeElement(
      "span",
      ` Page ${currentPage} of ${totalPages} `
    );

    pagination.appendChild(pageText);

    const next = makeElement("button", "Next");

    next.disabled = currentPage >= totalPages;

    next.addEventListener("click", () => {
      currentPage++;
      renderList();
    });

    pagination.appendChild(next);
  }

  function renderList() {
    list.innerHTML = "";

    reader.hidden = true;
    list.hidden = false;

    const start = (currentPage - 1) * PAGE_SIZE;

    const items = articles.slice(
      start,
      start + PAGE_SIZE
    );

    if (!items.length) {
      msg.textContent = "No published articles found.";
      return;
    }

    msg.textContent = "";

    items.forEach(post => {
      list.appendChild(makeCard(post));
    });

    renderPagination();
  }

  function makeTOC(articleBody) {
    const headings = articleBody.querySelectorAll(
      "h2, h3"
    );

    if (!headings.length) return;

    const toc = document.createElement("nav");
    toc.className = "p2-card";

    const title = makeElement("h2", "Table of Contents");

    toc.appendChild(title);

    const ul = document.createElement("ul");

    headings.forEach((heading, index) => {
      const id = "p2-heading-" + index;

      heading.id = id;

      const li = document.createElement("li");

      const a = document.createElement("a");

      a.href = "#" + id;
      a.textContent = heading.textContent;

      li.appendChild(a);
      ul.appendChild(li);
    });

    toc.appendChild(ul);

    articleBody.insertBefore(
      toc,
      articleBody.firstChild
    );
  }

  async function loadRelated(post) {
    related.innerHTML = "";

    const query = db
      .from("posts")
      .select("id,title,excerpt,cover_image,content,status,author_id,author_name,category_id,created_at")
      .eq("status", "published")
      .neq("id", post.id)
      .order("created_at", { ascending: false })
      .limit(3);

    if (post.category_id) {
      query.eq("category_id", post.category_id);
    }

    const result = await query;

    if (result.error) {
      console.error(result.error);
      return;
    }

    result.data.forEach(item => {
      related.appendChild(makeCard(item));
    });
  }

  async function openArticle(post) {
    list.hidden = true;
    pagination.hidden = true;
    reader.hidden = false;

    content.innerHTML = "";

    const title = makeElement("h1", post.title);

    content.appendChild(title);

    if (post.cover_image) {
      const img = document.createElement("img");

      try {
        const url = new URL(post.cover_image);

        if (
          url.protocol === "https:" ||
          url.protocol === "http:"
        ) {
          img.src = url.href;
          img.alt = post.title || "";
          img.style.maxWidth = "100%";
          content.appendChild(img);
        }
      } catch {}
    }

    if (post.excerpt) {
      content.appendChild(
        makeElement("p", post.excerpt)
      );
    }

    const body = document.createElement("div");

    body.innerHTML = safeHTML(post.content);

    makeTOC(body);

    content.appendChild(body);

    await loadRelated(post);

    reader.scrollIntoView({
      behavior: "smooth"
    });
  }

  async function loadArticles() {
    msg.textContent = "Loading articles...";

    const result = await db
      .from("posts")
      .select("id,title,excerpt,cover_image,content,status,author_id,author_name,category_id,created_at")
      .eq("status", "published")
      .order("created_at", { ascending: false });

    if (result.error) {
      console.error(result.error);

      msg.textContent =
        "Could not load articles. Please try again.";

      return;
    }

    articles = result.data || [];

    currentPage = 1;

    renderList();

    // Gallery links can open a published article directly with ?article=<id>.
    const requestedArticleId = new URLSearchParams(window.location.search).get("article");
    if (requestedArticleId) {
      const requestedArticle = articles.find(item => String(item.id) === requestedArticleId);
      if (requestedArticle) {
        await openArticle(requestedArticle);
      }
    }
  }

  $("p2-back").addEventListener("click", () => {
    reader.hidden = true;
    list.hidden = false;
    pagination.hidden = false;
  });

  loadArticles();
})();
