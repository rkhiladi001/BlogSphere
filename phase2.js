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

  function showMessage(text, type = "success") {
    message.textContent = text;
    message.className = type === "error"
      ? "p2-error"
      : "p2-success";
  }

  function applyEditorStyles() {
    const color = $("p2-text-color");
    const highlight = $("p2-highlight-color");
    const size = $("p2-font-size");
    const family = $("p2-font-family");
    color?.addEventListener("input", () => { editor.focus(); document.execCommand("foreColor", false, color.value); updateCounts(); });
    highlight?.addEventListener("input", () => { editor.focus(); document.execCommand("hiliteColor", false, highlight.value); updateCounts(); });
    size?.addEventListener("change", () => { editor.focus(); document.execCommand("fontSize", false, size.value); updateCounts(); });
    family?.addEventListener("change", () => { editor.focus(); document.execCommand("fontName", false, family.value); updateCounts(); });
    $("p2-image-btn")?.addEventListener("click", () => {const url=prompt("Image URL (https://)");if(!url)return;try{const u=new URL(url);if(!["https:","http:"].includes(u.protocol))throw Error();const caption=prompt("Image caption (optional)")||"";editor.focus();document.execCommand("insertHTML",false,`<figure style="text-align:center"><img src="${u.href}" alt="${caption.replace(/[&<>"']/g,'')}" style="max-width:100%;height:auto"><figcaption>${caption.replace(/[&<>]/g,'')}</figcaption></figure>`);scheduleAutosave();}catch{alert("Enter a valid image URL.");}});
    $("p2-table-btn")?.addEventListener("click", () => {const rows=Math.max(1,Math.min(10,Number(prompt("Number of rows?","2"))||2));const cols=Math.max(1,Math.min(8,Number(prompt("Number of columns?","2"))||2));let html='<table style="width:100%;border-collapse:collapse" border="1"><tbody>';for(let r=0;r<rows;r++){html+='<tr>';for(let c=0;c<cols;c++)html+=`<td style="padding:8px">Cell ${r+1}.${c+1}</td>`;html+='</tr>';}html+='</tbody></table><p><br></p>';editor.focus();document.execCommand("insertHTML",false,html);scheduleAutosave();});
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

    $("p2-seo-title-count").textContent =
      seoTitle.value.length;

    $("p2-seo-description-count").textContent =
      seoDescription.value.length;
  }

  function safeContent(html) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");

    const allowed = new Set([
      "P", "BR", "B", "STRONG", "I", "EM", "U",
      "H1", "H2", "H3", "H4", "UL", "OL", "LI",
      "BLOCKQUOTE", "A", "IMG", "DIV", "SPAN", "FONT", "HR",
      "FIGURE", "FIGCAPTION", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD"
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
          } else if (name === "style") {
            const safe = value.split(";").map(x=>x.trim()).filter(x=>/^(color|background-color|font-size|font-family|text-align|width|max-width|height|display|margin|border|padding)\s*:/i.test(x) && !/url\s*\(|expression|javascript/i.test(x));
            if (safe.length) child.setAttribute("style", safe.join("; ")); else child.removeAttribute("style");
          } else if (tag === "FONT" && ["color", "face", "size"].includes(name)) {
            if (name === "color" && !/^#[0-9a-f]{3,8}$/i.test(value)) child.removeAttribute(attr.name);
            if (name === "face" && !/^[a-z0-9 ,_-]{1,40}$/i.test(value)) child.removeAttribute(attr.name);
            if (name === "size" && !/^[1-7]$/.test(value)) child.removeAttribute(attr.name);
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

    [title, excerpt, cover, seoTitle, seoDescription, schedule]
      .forEach(input => {
        input.addEventListener("input", scheduleAutosave);
      });

    editor.addEventListener("input", scheduleAutosave);
    applyEditorStyles();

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
