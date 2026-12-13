/* RK BlogSphere Phase 3 Reader System */

(() => {
  "use strict";

  const cfg = window.BLOGSPHERE_CONFIG || {};

  if (!window.supabase || !cfg.SUPABASE_URL ||
      !cfg.SUPABASE_ANON_KEY) {
    document.getElementById("p3-status").textContent =
      "Supabase configuration missing.";
    return;
  }

  const db = typeof window.getRKSupabaseClient === 'function'
    ? window.getRKSupabaseClient()
    : (window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY));

  const $ = id => document.getElementById(id);

  let post = null;
  let user = null;
  let liked = false;
  let bookmarked = false;

  $("p3-year").textContent =
    new Date().getFullYear();

  const params = new URLSearchParams(location.search);
  let postId = params.get("id") || params.get("article");

  function safeContent(html) {
    const doc = new DOMParser().parseFromString(
      html || "",
      "text/html"
    );

    const allowed = new Set([
      "P","BR","B","STRONG","I","EM","U",
      "H1","H2","H3","H4","UL","OL","LI",
      "BLOCKQUOTE","A","IMG","DIV","SPAN",
      "HR","TABLE","THEAD","TBODY","TR",
      "TH","TD"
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
            if (
              name === "src" &&
              !value.startsWith("https://") &&
              !value.startsWith("http://")
            ) {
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

  function readingTime(html) {
    const text = new DOMParser().parseFromString(
      html || "",
      "text/html"
    ).body.textContent || "";

    const count = text.trim()
      .split(/\s+/)
      .filter(Boolean).length;

    return Math.max(1, Math.ceil(count / 200));
  }

  function formatDate(date) {
    if (!date) return "";

    const d = new Date(date);

    if (Number.isNaN(d.getTime())) return "";

    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }

  function safeImage(url) {
    try {
      const parsed = new URL(url);

      return parsed.protocol === "https:" ||
             parsed.protocol === "http:";
    } catch {
      return false;
    }
  }

  async function loadUser() {
    const result = await db.auth.getUser();

    user = result.data?.user || null;
  }

  async function loadPost() {
    let query = db
      .from("posts")
      .select("*")
      .eq("status", "published");

    if (postId) {
      query = query.eq("id", postId);
    } else {
      query = query.order("created_at", { ascending: false }).limit(1);
    }

    const result = await query.maybeSingle();

    if (result.error || !result.data) {
      $("p3-status").textContent = postId
        ? "Article not found or unavailable."
        : "No published articles are available yet.";
      return false;
    }

    post = result.data;
    postId = post.id;

    return true;
  }

  async function loadCategory() {
    if (!post.category_id) return;

    const result = await db
      .from("categories")
      .select("name")
      .eq("id", post.category_id)
      .maybeSingle();

    if (!result.error && result.data) {
      $("p3-category").textContent =
        result.data.name || "";
    }
  }

  function renderPost() {
    $("p3-title").textContent =
      post.title || "Untitled Article";

    $("p3-author").textContent =
      "By " + (post.author_name || "Author");

    $("p3-date").textContent =
      formatDate(post.created_at);

    $("p3-reading-time").textContent =
      readingTime(post.content) + " min read";

    $("p3-views").textContent =
      "Views: " + (post.views || post.view_count || 0);

    const cover = $("p3-cover");

    if (post.cover_image &&
        safeImage(post.cover_image)) {
      cover.src = post.cover_image;
      cover.hidden = false;
    } else {
      cover.hidden = true;
    }

    $("p3-content").innerHTML =
      safeContent(post.content);

    $("p3-status").textContent = "";

    $("p3-article").hidden = false;

    document.title =
      (post.title || "Article") + " | RK BlogSphere";

    const description =
      post.excerpt || post.title || "";

    let meta = document.querySelector(
      'meta[name="description"]'
    );

    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "description";
      document.head.appendChild(meta);
    }

    meta.content = description.slice(0, 160);

    const url = location.href;

    $("p3-whatsapp").href =
      "https://wa.me/?text=" +
      encodeURIComponent(post.title + " " + url);

    $("p3-facebook").href =
      "https://www.facebook.com/sharer/sharer.php?u=" +
      encodeURIComponent(url);
  }

  async function countView() {
    try {
      const result = await db.rpc(
        "increment_post_view",
        { p_post_id: postId }
      );

      if (result.error) {
        console.warn(
          "View counter not updated:",
          result.error.message
        );
      }
    } catch (err) {
      console.warn(err);
    }
  }

  async function loadLikeStatus() {
    if (!user) return;

    const result = await db
      .from("likes")
      .select("post_id")
      .eq("post_id", postId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!result.error) {
      liked = !!result.data;
    }

    updateLikeButton();
  }

  function updateLikeButton() {
    $("p3-like").textContent =
      liked ? "♥ Liked" : "♥ Like";
  }

  async function toggleLike() {
    if (!user) {
      alert("Please sign in to like an article.");
      return;
    }

    if (liked) {
      const result = await db
        .from("likes")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", user.id);

      if (result.error) {
        alert(result.error.message);
        return;
      }

      liked = false;
    } else {
      const result = await db
        .from("likes")
        .insert({
          post_id: postId,
          user_id: user.id
        });

      if (result.error) {
        alert(result.error.message);
        return;
      }

      liked = true;
    }

    updateLikeButton();
  }

  async function loadBookmarkStatus() {
    if (!user) return;

    const result = await db
      .from("bookmarks")
      .select("post_id")
      .eq("post_id", postId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!result.error) {
      bookmarked = !!result.data;
    }

    updateBookmarkButton();
  }

  function updateBookmarkButton() {
    $("p3-bookmark").textContent =
      bookmarked ? "★ Bookmarked" : "☆ Bookmark";
  }

  async function toggleBookmark() {
    if (!user) {
      alert("Please sign in to bookmark articles.");
      return;
    }

    if (bookmarked) {
      const result = await db
        .from("bookmarks")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", user.id);

      if (result.error) {
        alert(result.error.message);
        return;
      }

      bookmarked = false;
    } else {
      const result = await db
        .from("bookmarks")
        .insert({
          post_id: postId,
          user_id: user.id
        });

      if (result.error) {
        alert(result.error.message);
        return;
      }

      bookmarked = true;
    }

    updateBookmarkButton();
  }

  async function loadComments() {
    const result = await db
      .from("comments")
      .select("*")
      .eq("post_id", postId)
      .order("created_at", { ascending: false });

    const container = $("p3-comments");

    container.innerHTML = "";

    if (result.error) {
      $("p3-comment-status").textContent =
        "Comments could not be loaded.";
      console.warn(result.error);
      return;
    }

    const comments = result.data || [];

    if (!comments.length) {
      container.textContent =
        "No comments yet. Be the first!";
      return;
    }

    comments.forEach(comment => {
      const box = document.createElement("div");

      box.className = "p3-comment";

      const name = document.createElement("strong");

      name.textContent =
        comment.author_name || "Reader";

      const date = document.createElement("div");

      date.className = "p3-comment-meta";

      date.textContent =
        formatDate(comment.created_at);

      const text = document.createElement("p");

      text.textContent =
        comment.content || "";

      box.append(name, date, text);

      container.appendChild(box);
    });
  }

  async function postComment(event) {
    event.preventDefault();

    if (!user) {
      $("p3-comment-status").textContent =
        "Please sign in to comment.";
      return;
    }

    const text = $("p3-comment-input")
      .value.trim();

    if (!text) return;

    if (text.length > 2000) {
      $("p3-comment-status").textContent =
        "Comment is too long.";
      return;
    }

    $("p3-comment-status").textContent =
      "Sending comment...";

    const name =
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.email ||
      "Reader";

    const result = await db
      .from("comments")
      .insert({
        post_id: postId,
        user_id: user.id,
        author_name: name,
        content: text
      });

    if (result.error) {
      $("p3-comment-status").textContent =
        "Comment failed: " + result.error.message;

      console.error(result.error);

      return;
    }

    $("p3-comment-input").value = "";

    $("p3-comment-status").textContent =
      "Comment submitted.";

    await loadComments();
  }

  async function loadRelated() {
    const query = db
      .from("posts")
      .select("id,title,excerpt,cover_image,category_id,status")
      .eq("status", "published")
      .neq("id", postId)
      .limit(3);

    if (post.category_id) {
      query.eq("category_id", post.category_id);
    }

    const result = await query;

    const container = $("p3-related");

    container.innerHTML = "";

    if (result.error) {
      console.warn(result.error);
      return;
    }

    (result.data || []).forEach(item => {
      const card = document.createElement("div");

      card.className = "p3-related-card";

      if (item.cover_image &&
          safeImage(item.cover_image)) {
        const img = document.createElement("img");

        img.src = item.cover_image;
        img.alt = item.title || "";

        card.appendChild(img);
      }

      const heading = document.createElement("h3");

      heading.textContent =
        item.title || "Article";

      const excerpt = document.createElement("p");

      excerpt.textContent =
        item.excerpt || "";

      const link = document.createElement("a");

      link.href =
        "phase3-reader.html?id=" +
        encodeURIComponent(item.id);

      link.textContent = "Read Article";

      card.append(heading, excerpt, link);

      container.appendChild(card);
    });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(
        location.href
      );

      alert("Article link copied!");
    } catch {
      prompt("Copy this article link:", location.href);
    }
  }

  async function shareArticle() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: post.title,
          text: post.excerpt || post.title,
          url: location.href
        });
      } catch {}
    } else {
      await copyLink();
    }
  }

  function progress() {
    const bar = $("p3-progress");

    const total =
      document.documentElement.scrollHeight -
      window.innerHeight;

    if (total <= 0) {
      bar.style.width = "0%";
      return;
    }

    const percent =
      (window.scrollY / total) * 100;

    bar.style.width =
      Math.min(100, Math.max(0, percent)) + "%";
  }

  async function init() {
    await loadUser();

    const success = await loadPost();

    if (!success) return;

    renderPost();

    await loadCategory();

    await countView();

    await loadLikeStatus();

    await loadBookmarkStatus();

    await loadComments();

    await loadRelated();
  }

  $("p3-like").addEventListener(
    "click",
    toggleLike
  );

  $("p3-bookmark").addEventListener(
    "click",
    toggleBookmark
  );

  $("p3-share").addEventListener(
    "click",
    shareArticle
  );

  $("p3-copy").addEventListener(
    "click",
    copyLink
  );

  $("p3-comment-form").addEventListener(
    "submit",
    postComment
  );

  window.addEventListener(
    "scroll",
    progress,
    { passive: true }
  );

  init();

})();
