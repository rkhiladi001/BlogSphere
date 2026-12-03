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
  let savedEditorRange = null;

  function showMessage(text, type = "success") {
    message.textContent = text;
    message.className = type === "error"
      ? "p2-error"
      : "p2-success";
  }

  function getContent() {
    return editor.innerHTML.trim();
  }

  function getSignature() {
    return JSON.stringify({
      title: title.value.trim(),
      excerpt: excerpt.value.trim(),
      cover: cover.value.trim(),
      seoTitle: seoTitle.value.trim(),
      seoDescription: seoDescription.value.trim(),
      content: getContent(),
      schedule: schedule.value
    });
  }

  function updateCounts() {
    const text = editor.innerText || "";

    const words = text.trim()
      ? text.trim().split(/\s+/).length
      : 0;

    $("p2-word-count").textContent = words;
    $("p2-char-count").textContent = text.length;
    const readingTime = $("p2-reading-time");
    if (readingTime) readingTime.textContent = `${words ? Math.max(1, Math.ceil(words / 200)) : 0} min`;

    $("p2-seo-title-count").textContent =
      seoTitle.value.length;

    $("p2-seo-description-count").textContent =
      seoDescription.value.length;
  }

  function safeContent(html) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");

    const allowed = new Set([
      "P", "BR", "B", "STRONG", "I", "EM", "S", "STRIKE", "SUP", "SUB",
      "U", "H2", "H3", "H4", "UL", "OL",
      "LI", "BLOCKQUOTE", "A", "IMG", "DIV", "SPAN", "HR",
      "CODE", "PRE", "TABLE", "THEAD", "TBODY", "TFOOT", "TR", "TH", "TD", "CAPTION"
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

          if (tag === "A" && (name === "href" || name === "title")) {
            if (name === "href" && !/^(https?:|mailto:)/i.test(value)) child.removeAttribute(attr.name);
          } else if (tag === "IMG" && name === "src") {
            if (!/^https?:/i.test(value)) child.removeAttribute(attr.name);
          } else if (tag === "IMG" && name === "alt") {
            // Keep safe alternative text.
          } else if ((tag === "TD" || tag === "TH") && (name === "colspan" || name === "rowspan")) {
            const number = Number(value);
            if (!Number.isInteger(number) || number < 1 || number > 12) child.removeAttribute(attr.name);
          } else if (["P", "DIV", "H2", "H3", "H4", "TD", "TH"].includes(tag) && name === "style") {
            const alignment = value.match(/(?:^|;)\s*text-align\s*:\s*(left|center|right|justify)\s*(?:;|$)/i);
            if (alignment) child.setAttribute("style", `text-align: ${alignment[1].toLowerCase()};`);
            else child.removeAttribute(attr.name);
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

  function rememberEditorSelection() {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    if (editor.contains(range.commonAncestorContainer)) {
      savedEditorRange = range.cloneRange();
    }
  }

  function restoreEditorSelection() {
    editor.focus();
    if (!savedEditorRange) return;
    const selection = window.getSelection();
    if (!selection) return;
    try {
      selection.removeAllRanges();
      selection.addRange(savedEditorRange);
    } catch (error) {
      savedEditorRange = null;
    }
  }

  function runEditorCommand(command, value = null) {
    restoreEditorSelection();
    document.execCommand(command, false, value);
    rememberEditorSelection();
    updateCounts();
    scheduleAutosave();
  }

  function setupToolbar() {
    document.addEventListener("selectionchange", rememberEditorSelection);
    editor.addEventListener("keyup", rememberEditorSelection);
    editor.addEventListener("mouseup", rememberEditorSelection);
    editor.addEventListener("focus", rememberEditorSelection);

    document.querySelectorAll(".p2-toolbar button[data-cmd]").forEach(button => {
      // Keep the caret/selection inside the editor when tapping the toolbar on mobile.
      button.addEventListener("mousedown", event => event.preventDefault());
      button.addEventListener("touchstart", () => rememberEditorSelection(), { passive: true });
      button.addEventListener("click", () => {
        runEditorCommand(button.dataset.cmd, button.dataset.value || null);
      });
    });

    $("p2-link-btn").addEventListener("mousedown", event => event.preventDefault());
    $("p2-link-btn").addEventListener("click", () => {
      const url = prompt("Enter link URL (https:// or mailto:):");
      if (!url) return;
      try {
        const parsed = new URL(url);
        if (!/^(https?:|mailto:)$/.test(parsed.protocol)) throw new Error("Invalid URL");
        runEditorCommand("createLink", parsed.href);
      } catch {
        alert("Please enter a valid HTTP, HTTPS or mailto URL.");
      }
    });

    $("p2-quote-btn").addEventListener("mousedown", event => event.preventDefault());
    $("p2-quote-btn").addEventListener("click", () => runEditorCommand("formatBlock", "blockquote"));

    const imageButton = $("p2-image-btn");
    imageButton?.addEventListener("mousedown", event => event.preventDefault());
    imageButton?.addEventListener("click", () => {
      const url = prompt("Image URL (https://):");
      if (!url) return;
      const alt = prompt("Image description (alt text):") || "Article image";
      try {
        const parsed = new URL(url);
        if (!/^https?:$/.test(parsed.protocol)) throw new Error("Invalid image URL");
        restoreEditorSelection();
        document.execCommand("insertImage", false, parsed.href);
        const images = editor.querySelectorAll("img");
        if (images.length) images[images.length - 1].alt = alt.slice(0, 180);
        rememberEditorSelection();
        updateCounts();
        scheduleAutosave();
      } catch {
        alert("Please enter a valid HTTP or HTTPS image URL.");
      }
    });

    const tableButton = $("p2-table-btn");
    tableButton?.addEventListener("mousedown", event => event.preventDefault());
    tableButton?.addEventListener("click", () => {
      const rowsInput = prompt("Number of table rows (1–12):", "3");
      if (rowsInput === null) return;
      const columnsInput = prompt("Number of table columns (1–8):", "3");
      if (columnsInput === null) return;
      const rows = Number(rowsInput);
      const columns = Number(columnsInput);
      if (!Number.isInteger(rows) || rows < 1 || rows > 12 || !Number.isInteger(columns) || columns < 1 || columns > 8) {
        alert("Use 1–12 rows and 1–8 columns.");
        return;
      }
      const tableRows = Array.from({ length: rows }, () =>
        `<tr>${Array.from({ length: columns }, () => "<td>Cell</td>").join("")}</tr>`
      ).join("");
      runEditorCommand("insertHTML", `<table><tbody>${tableRows}</tbody></table><p></p>`);
    });

    const focusButton = $("p2-focus-btn");
    focusButton?.addEventListener("click", () => {
      const enabled = document.body.classList.toggle("p2-focus-mode");
      focusButton.setAttribute("aria-pressed", String(enabled));
      focusButton.textContent = enabled ? "Exit focus mode" : "Focus mode";
    });

    document.addEventListener("keydown", event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveArticle("draft");
      }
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

    [title, excerpt, cover, seoTitle, seoDescription, schedule]
      .forEach(input => {
        input.addEventListener("input", scheduleAutosave);
      });

    editor.addEventListener("input", scheduleAutosave);

    setupToolbar();
  }

  async function init() {
    try {
      const ready = await loadUser();

      if (!ready) return;

      await loadCategories();

      setupEvents();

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
