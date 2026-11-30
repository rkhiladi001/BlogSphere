/* RK BlogSphere Phase 2 Article Editor */

(() => {
  "use strict";

  const cfg = window.BLOGSPHERE_CONFIG || {};

  if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
    console.error("Phase 2: Supabase configuration missing.");
    return;
  }

  const db = window.supabase.createClient(
    cfg.SUPABASE_URL,
    cfg.SUPABASE_ANON_KEY
  );

  const $ = id => document.getElementById(id);

  const title = $("p2-title");
  const excerpt = $("p2-excerpt");
  const cover = $("p2-cover");
  const seoTitle = $("p2-seo-title");
  const seoDescription = $("p2-seo-description");
  const editor = $("p2-editor");
  const schedule = $("p2-schedule");
  const slugInput = $("p2-slug");
  const tagsInput = $("p2-tags");
  const goalInput = $("p2-writing-goal");
  const postId = $("p2-post-id");
  const message = $("p2-message");
  const imagePreview = $("p2-image-preview");
  const previewPanel = $("p2-preview-panel");

  let user = null;
  let profile = null;
  let saveTimer = null;
  let isSaving = false;
  let lastSavedSignature = "";
  let saveInProgress = false;

  function showMessage(text, type = "success") {
    message.textContent = text;
    message.className = type === "error"
      ? "p2-error"
      : "p2-success";
  }

  function getContent() {
    return editor.innerHTML.trim();
  }


  function backupLocally() {
    if (!user) return;
    try {
      const key = "rkbs_article_backup_" + user.id;
      localStorage.setItem(key, JSON.stringify({
        title: title.value, excerpt: excerpt.value, cover: cover.value,
        seoTitle: seoTitle.value, seoDescription: seoDescription.value,
        content: getContent(), schedule: schedule.value,
        slug: slugInput?.value || "", tags: tagsInput?.value || "",
        savedAt: new Date().toISOString()
      }));
    } catch (e) { console.warn("Local backup unavailable", e); }
  }

  function restoreLocalBackup() {
    if (!user) return;
    try {
      const raw = localStorage.getItem("rkbs_article_backup_" + user.id);
      if (!raw) return;
      const b = JSON.parse(raw);
      if (!b || !b.savedAt || !b.content) return;
      const newer = !postId.value && (title.value || editor.innerHTML);
      if (newer && !confirm("A local writing backup was found. Restore it?")) return;
      if (!title.value && !editor.innerHTML) {
        title.value = b.title || ""; excerpt.value = b.excerpt || "";
        cover.value = b.cover || ""; seoTitle.value = b.seoTitle || "";
        seoDescription.value = b.seoDescription || "";
        editor.innerHTML = b.content || ""; schedule.value = b.schedule || "";
        if (slugInput) slugInput.value = b.slug || "";
        if (tagsInput) tagsInput.value = b.tags || "";
        updateCounts(); updateImagePreview();
        showMessage("Recovered local writing backup (" + new Date(b.savedAt).toLocaleString() + ").");
      }
    } catch {}
  }

  function getSignature() {
    return JSON.stringify({
      title: title.value.trim(),
      excerpt: excerpt.value.trim(),
      cover: cover.value.trim(),
      seoTitle: seoTitle.value.trim(),
      seoDescription: seoDescription.value.trim(),
      content: getContent(),
      schedule: schedule.value,
      slug: slugInput?.value || "",
      tags: tagsInput?.value || "",
      goal: goalInput?.value || ""
    });
  }

  function updateCounts() {
    const text = editor.innerText || "";

    const words = text.trim()
      ? text.trim().split(/\s+/).length
      : 0;

    $("p2-word-count").textContent = words;
    $("p2-char-count").textContent = text.length;
    const reading = Math.max(1, Math.ceil(words / 200));
    $("p2-reading-time").textContent = reading + " min";
    const goal = Math.max(0, Number(goalInput?.value || 1000));
    $("p2-goal-progress").textContent = words + " / " + goal;
    $("p2-goal-bar").max = goal || 1;
    $("p2-goal-bar").value = Math.min(words, goal);

    $("p2-seo-title-count").textContent =
      seoTitle.value.length;

    $("p2-seo-description-count").textContent =
      seoDescription.value.length;
  }

  function safeContent(html) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");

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
          const replacement = doc.createTextNode(
            child.textContent || ""
          );
          child.replaceWith(replacement);
          return;
        }

        const tag = child.tagName;

        Array.from(child.attributes).forEach(attr => {
          const name = attr.name.toLowerCase();
          const value = attr.value;

          if (tag === "A" && name === "href") {
            if (
              !value.startsWith("https://") &&
              !value.startsWith("http://") &&
              !value.startsWith("mailto:")
            ) {
              child.removeAttribute(attr.name);
            }
          } else if (
            tag === "IMG" &&
            name === "src"
          ) {
            if (
              !value.startsWith("https://") &&
              !value.startsWith("http://")
            ) {
              child.removeAttribute(attr.name);
            }
          } else if (
            tag === "IMG" &&
            name === "alt"
          ) {
            // Keep image alt text.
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

  function updateImagePreview() {
    const url = cover.value.trim();

    if (!url) {
      imagePreview.hidden = true;
      imagePreview.removeAttribute("src");
      return;
    }

    try {
      const parsed = new URL(url);

      if (
        parsed.protocol !== "https:" &&
        parsed.protocol !== "http:"
      ) {
        throw new Error("Invalid URL");
      }

      imagePreview.src = parsed.href;
      imagePreview.hidden = false;
    } catch {
      imagePreview.hidden = true;
    }
  }

  function updatePreview() {
    const html = safeContent(getContent());

    const heading = document.createElement("h1");
    heading.textContent = title.value.trim();

    const description = document.createElement("p");
    description.textContent = excerpt.value.trim();

    const content = $("p2-preview-content");
    content.replaceChildren();

    content.appendChild(heading);

    if (cover.value.trim()) {
      const img = document.createElement("img");

      try {
        const url = new URL(cover.value.trim());

        if (
          url.protocol === "https:" ||
          url.protocol === "http:"
        ) {
          img.src = url.href;
          img.alt = title.value.trim();
          content.appendChild(img);
        }
      } catch {}
    }

    content.appendChild(description);

    const body = document.createElement("div");
    body.innerHTML = html;

    content.appendChild(body);
    previewPanel.hidden = false;
    previewPanel.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  async function loadUser() {
    const result = await db.auth.getSession();

    if (result.error) {
      throw result.error;
    }

    const session = result.data.session;

    if (!session) {
      showMessage(
        "Please sign in before using the article editor.",
        "error"
      );

      $("p2-form").hidden = true;
      return false;
    }

    user = session.user;

    const resultProfile = await db
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (resultProfile.error) {
      throw resultProfile.error;
    }

    profile = resultProfile.data;

    return true;
  }

  async function loadCategories() {
    const select = $("p2-category");

    if (!select) return;

    const result = await db
      .from("categories")
      .select("*")
      .order("name");

    if (result.error) {
      console.error(result.error);
      return;
    }

    select.innerHTML =
      '<option value="">Select category</option>';

    (result.data || []).forEach(category => {
      const option = document.createElement("option");

      option.value = category.id;
      option.textContent = category.name;

      select.appendChild(option);
    });
  }

  function getData(status) {
    const data = {
      title: title.value.trim(),
      excerpt: excerpt.value.trim(),
      content: safeContent(getContent()),
      cover_image: cover.value.trim() || null,
      seo_title: seoTitle.value.trim() || null,
      seo_description: seoDescription.value.trim() || null,
      scheduled_at: schedule.value
        ? new Date(schedule.value).toISOString()
        : null,
      content_format: "html",
      status
    };

    const category = $("p2-category");

    if (category && category.value) {
      data.category_id = category.value;
    }

    return data;
  }

  async function saveArticle(status) {
    if (saveInProgress) return false;

    if (!user) {
      showMessage("Please login first.", "error");
      return false;
    }

    if (!title.value.trim()) {
      showMessage("Article title is required.", "error");
      return false;
    }

    if (!getContent()) {
      showMessage("Article content is required.", "error");
      return false;
    }

    saveInProgress = true;

    const data = getData(status);

    try {
      if (postId.value) {
        const result = await db
          .from("posts")
          .update(data)
          .eq("id", postId.value)
          .eq("author_id", user.id)
          .select("id")
          .single();

        if (result.error) {
          throw result.error;
        }
      } else {
        data.author_id = user.id;

        data.author_name =
          profile?.full_name ||
          user.user_metadata?.full_name ||
          user.email;

        const result = await db
          .from("posts")
          .insert(data)
          .select("id")
          .single();

        if (result.error) {
          throw result.error;
        }

        postId.value = result.data.id;
      }

      lastSavedSignature = getSignature();

      showMessage(
        status === "draft"
          ? "Draft saved successfully."
          : "Article submitted successfully."
      );

      return true;
    } catch (err) {
      console.error("Phase 2 save error:", err);

      showMessage(
        err.message || "Article could not be saved.",
        "error"
      );

      return false;
    } finally {
      saveInProgress = false;
    }
  }

  function scheduleAutosave() {
    updateCounts();
    updateImagePreview();
    backupLocally();

    clearTimeout(saveTimer);

    if (!user || !title.value.trim() || !getContent()) {
      return;
    }

    saveTimer = setTimeout(async () => {
      if (getSignature() === lastSavedSignature) {
        return;
      }

      await saveArticle("draft");
    }, 20000);
  }

  function setupToolbar() {
    document.querySelectorAll(".p2-toolbar button")
      .forEach(button => {
        button.addEventListener("click", () => {
          const cmd = button.dataset.cmd;
          const value = button.dataset.value || null;

          editor.focus();

          if (cmd) {
            document.execCommand(
              cmd,
              false,
              value
            );

            updateCounts();
            scheduleAutosave();
          }
        });
      });

    $("p2-link-btn").addEventListener("click", () => {
      const url = prompt("Enter link URL:");

      if (!url) return;

      try {
        const parsed = new URL(url);

        if (
          parsed.protocol !== "https:" &&
          parsed.protocol !== "http:"
        ) {
          throw new Error("Invalid URL");
        }

        editor.focus();
        document.execCommand(
          "createLink",
          false,
          parsed.href
        );

        scheduleAutosave();
      } catch {
        alert("Please enter a valid HTTP or HTTPS URL.");
      }
    });

    $("p2-image-btn").addEventListener("click", () => {
      const url = prompt("Enter image URL (HTTPS):");
      if (!url) return;
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== "https:") throw new Error();
        const alt = prompt("Image alt text (optional):") || "";
        editor.focus();
        document.execCommand("insertHTML", false,
          '<img src="' + parsed.href.replace(/"/g, "&quot;") +
          '" alt="' + alt.replace(/["&<>]/g, "") + '" style="max-width:100%">');
        scheduleAutosave();
      } catch { alert("Please use a valid HTTPS image URL."); }
    });
    $("p2-hr-btn").addEventListener("click", () => {
      editor.focus(); document.execCommand("insertHorizontalRule"); scheduleAutosave();
    });
    $("p2-clear-btn").addEventListener("click", () => {
      editor.focus(); document.execCommand("removeFormat"); scheduleAutosave();
    });
    $("p2-fullscreen-btn").addEventListener("click", async () => {
      const card = editor.closest(".p2-card");
      try {
        if (!document.fullscreenElement) await card.requestFullscreen();
        else await document.exitFullscreen();
      } catch { alert("Writing focus mode could not be opened."); }
    });

    $("p2-quote-btn").addEventListener("click", () => {
      editor.focus();

      document.execCommand(
        "formatBlock",
        false,
        "blockquote"
      );

      scheduleAutosave();
    });
  }

  function setupEvents() {
    $("p2-form").addEventListener("submit", async event => {
      event.preventDefault();

      if (schedule.value) {
        const scheduledDate = new Date(schedule.value);

        if (scheduledDate <= new Date()) {
          showMessage(
            "Schedule date must be in the future.",
            "error"
          );
          return;
        }
      }

      await saveArticle("pending");
    });

    $("p2-save-draft").addEventListener("click", async () => {
      await saveArticle("draft");
    });

    $("p2-preview-btn").addEventListener("click", updatePreview);

    $("p2-close-preview").addEventListener("click", () => {
      previewPanel.hidden = true;
    });

    [title, excerpt, cover, seoTitle, seoDescription, schedule, slugInput, tagsInput, goalInput]
      .filter(Boolean).forEach(input => {
        input.addEventListener("input", scheduleAutosave);
      });
    title.addEventListener("input", () => {
      if (slugInput && !slugInput.dataset.userEdited) {
        slugInput.value = title.value.trim().toLowerCase()
          .replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-")
          .replace(/-+/g, "-").replace(/^-|-$/g, "");
      }
    });
    slugInput?.addEventListener("input", () => { slugInput.dataset.userEdited = "1"; });

    editor.addEventListener("input", scheduleAutosave);

    setupToolbar();
  }

  async function init() {
    try {
      const ready = await loadUser();

      if (!ready) return;

      await loadCategories();

      setupEvents();
      restoreLocalBackup();

      updateCounts();
      updateImagePreview();

      showMessage("Article editor is ready.");
    } catch (err) {
      console.error(err);

      showMessage(
        err.message || "Editor initialization failed.",
        "error"
      );
    }
  }

  init();
})();
