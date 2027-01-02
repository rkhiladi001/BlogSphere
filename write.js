/* RK BlogSphere - Redevelopment: Full-Featured Article Writing Studio */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const AUTOSAVE_KEY = "rkb_write_studio_autosave_v1";
  let db = null;
  let currentUser = null;
  let currentRole = "reader";
  let categories = [];
  let myPosts = [];

  function showAlert(msg, isError = false) {
    const box = $("rkWriteAlert");
    if (!box) return;
    box.textContent = msg || "";
    box.style.padding = msg ? "12px 16px" : "0";
    box.style.borderRadius = "14px";
    box.style.background = isError ? "#fef2f2" : "#eff6ff";
    box.style.color = isError ? "#b91c1c" : "#1d4ed8";
    box.style.border = msg ? `1px solid ${isError ? "#fecaca" : "#bfdbfe"}` : "none";
  }

  function slugify(text) {
    return String(text || "")
      .normalize("NFKD")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "article-" + Date.now();
  }

  function updateMetricsAndAutosave() {
    const editor = $("rkRichEditor");
    const text = (editor?.innerText || "").trim();
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    const mins = Math.max(1, Math.ceil(words / 200));
    if ($("rkWordCountPill")) $("rkWordCountPill").textContent = `${words} Word${words === 1 ? "" : "s"}`;
    if ($("rkReadTimePill")) $("rkReadTimePill").textContent = `${mins} Min Read`;

    try {
      const payload = {
        id: $("rkEditPostId")?.value || "",
        title: $("rkPostTitle")?.value || "",
        slug: $("rkPostSlug")?.value || "",
        category_id: $("rkPostCategory")?.value || "",
        excerpt: $("rkPostExcerpt")?.value || "",
        cover_image: $("rkCoverUrl")?.value || "",
        tags: $("rkPostTags")?.value || "",
        content: editor?.innerHTML || ""
      };
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
      if ($("rkAutosavePill")) $("rkAutosavePill").textContent = "Auto-Saved ✓";
    } catch (_) {}
  }

  function isVideoUrl(url) {
    return /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(String(url || ""));
  }

  function updateCoverPreview() {
    const url = ($("rkCoverUrl")?.value || "").trim();
    const box = $("rkCoverPreviewBox");
    if (!box) return;
    if (url && /^https?:\/\//i.test(url)) {
      const safe = url.replace(/"/g, "&quot;");
      if (isVideoUrl(url)) {
        box.innerHTML = `<video src="${safe}" controls playsinline preload="metadata"></video>`;
      } else {
        box.innerHTML = `<img src="${safe}" alt="Cover preview">`;
      }
    } else {
      box.innerHTML = `<span style="font-size:12.5px;color:#64748b;">No cover media selected yet</span>`;
    }
  }

  async function uploadStudioMediaFile(file, folderTag = "article") {
    const isVid = String(file.type || "").startsWith("video/");
    const maxBytes = isVid ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size <= 0 || file.size > maxBytes) {
      throw new Error(`${isVid ? "Video" : "Image"} must be smaller than ${isVid ? "50 MB" : "10 MB"}.`);
    }
    const ext = (file.name.split(".").pop() || (isVid ? "mp4" : "jpg")).toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `${currentUser.id}/${folderTag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

    // Primary bucket: blog-images; fallback bucket: rk-ad-media
    let bucket = "blog-images";
    let up = await db.storage.from(bucket).upload(path, file, {
      contentType: file.type || undefined,
      upsert: false
    });
    if (up.error) {
      bucket = "rk-ad-media";
      const altPath = `articles/${path}`;
      const up2 = await db.storage.from(bucket).upload(altPath, file, {
        contentType: file.type || undefined,
        upsert: false
      });
      if (up2.error) throw up.error;
      const pub2 = db.storage.from(bucket).getPublicUrl(altPath).data?.publicUrl;
      if (!pub2) throw new Error("Could not generate public media URL.");
      return { url: pub2, isVideo: isVid };
    }
    const pub = db.storage.from(bucket).getPublicUrl(path).data?.publicUrl;
    if (!pub) throw new Error("Could not generate public media URL.");
    return { url: pub, isVideo: isVid };
  }

  function insertHtmlAtCursor(html) {
    const editor = $("rkRichEditor");
    if (!editor) return;
    editor.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const temp = document.createElement("div");
      temp.innerHTML = html;
      const frag = document.createDocumentFragment();
      let lastNode = null;
      while (temp.firstChild) {
        lastNode = frag.appendChild(temp.firstChild);
      }
      range.insertNode(frag);
      if (lastNode) {
        range.setStartAfter(lastNode);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    } else {
      editor.insertAdjacentHTML("beforeend", html);
    }
    updateMetricsAndAutosave();
  }

  function setupToolbar() {
    document.querySelectorAll(".rk-tb-btn[data-cmd]").forEach(btn => {
      btn.addEventListener("click", () => {
        $("rkRichEditor")?.focus();
        document.execCommand(btn.dataset.cmd, false, null);
        updateMetricsAndAutosave();
      });
    });

    document.querySelectorAll(".rk-tb-btn[data-block]").forEach(btn => {
      btn.addEventListener("click", () => {
        $("rkRichEditor")?.focus();
        document.execCommand("formatBlock", false, btn.dataset.block);
        updateMetricsAndAutosave();
      });
    });

    $("rkInsertLinkBtn")?.addEventListener("click", () => {
      const url = prompt("Enter link URL (https://...):");
      if (!url || !/^https?:\/\//i.test(url.trim())) return;
      $("rkRichEditor")?.focus();
      document.execCommand("createLink", false, url.trim());
      updateMetricsAndAutosave();
    });

    $("rkUploadInlineImgBtn")?.addEventListener("click", () => {
      $("rkInlineImgFile")?.click();
    });
    $("rkInlineImgFile")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        showAlert("Uploading photo into article...");
        const { url } = await uploadStudioMediaFile(file, "inline-img");
        const safe = url.replace(/"/g, "&quot;");
        insertHtmlAtCursor(`<p><img src="${safe}" alt="Article photo" loading="lazy"></p><p><br></p>`);
        showAlert("Photo uploaded and inserted into your article!");
      } catch (err) {
        showAlert("Photo upload failed: " + err.message, true);
      } finally {
        e.target.value = "";
      }
    });

    $("rkUploadInlineVidBtn")?.addEventListener("click", () => {
      $("rkInlineVidFile")?.click();
    });
    $("rkInlineVidFile")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        showAlert("Uploading video into article (please wait)...");
        const { url } = await uploadStudioMediaFile(file, "inline-vid");
        const safe = url.replace(/"/g, "&quot;");
        insertHtmlAtCursor(`<p><video src="${safe}" controls playsinline preload="metadata"></video></p><p><br></p>`);
        showAlert("Video uploaded and embedded into your article!");
      } catch (err) {
        showAlert("Video upload failed: " + err.message, true);
      } finally {
        e.target.value = "";
      }
    });

    $("rkInsertInlineImgBtn")?.addEventListener("click", () => {
      const url = prompt("Enter Image or Video URL (https://...):");
      if (!url || !/^https?:\/\//i.test(url.trim())) return;
      const clean = url.trim().replace(/"/g, "&quot;");
      if (isVideoUrl(clean)) {
        insertHtmlAtCursor(`<p><video src="${clean}" controls playsinline preload="metadata"></video></p><p><br></p>`);
      } else {
        insertHtmlAtCursor(`<p><img src="${clean}" alt="Article media" loading="lazy"></p><p><br></p>`);
      }
    });
  }

  async function loadCategories() {
    const sel = $("rkPostCategory");
    if (!sel) return;
    try {
      const { data, error } = await db.from("categories").select("id,name,slug").order("name", { ascending: true });
      if (error) throw error;
      categories = data || [];
      sel.innerHTML = `<option value="">-- Select Category --</option>` +
        categories.map(c => `<option value="${c.id}">${c.name}</option>`).join("");
    } catch (e) {
      sel.innerHTML = `<option value="">General</option>`;
    }
  }

  async function loadMyArticles() {
    const list = $("rkMyArticlesList");
    if (!list || !currentUser) return;
    try {
      const { data, error } = await db
        .from("posts")
        .select("id,title,slug,excerpt,content,cover_image,category_id,status,featured,created_at")
        .eq("author_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      myPosts = data || [];
      if (!myPosts.length) {
        list.innerHTML = `<p style="font-size:13px;color:#64748b;">You haven't written any articles yet.</p>`;
        return;
      }
      list.innerHTML = myPosts.map(p => {
        const st = String(p.status || "draft").toLowerCase();
        const badgeCls = st === "published" ? "rk-badge-published" : (st === "pending" ? "rk-badge-pending" : "rk-badge-draft");
        return `
          <div class="rk-draft-item">
            <div style="min-width:0;">
              <strong style="display:block;font-size:13.5px;color:#0f2347;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${p.title || "Untitled"}</strong>
              <span class="rk-draft-badge ${badgeCls}">${st}</span>
            </div>
            <button type="button" class="rk-btn-secondary" data-edit-post="${p.id}" style="padding:6px 10px;font-size:12px;">Edit</button>
          </div>
        `;
      }).join("");
    } catch (e) {
      list.innerHTML = `<p style="font-size:13px;color:#b91c1c;">Could not load articles: ${e.message}</p>`;
    }
  }

  function loadPostIntoEditor(post) {
    if (!post) return;
    $("rkEditPostId").value = post.id || "";
    $("rkPostTitle").value = post.title || "";
    $("rkPostSlug").value = post.slug || "";
    $("rkPostCategory").value = post.category_id || "";
    $("rkPostExcerpt").value = post.excerpt || "";
    $("rkCoverUrl").value = post.cover_image || "";
    $("rkPostFeatured").checked = Boolean(post.featured);
    $("rkRichEditor").innerHTML = post.content || "";
    $("rkEditorModeHeading").textContent = "Editing: " + (post.title || "Article");
    updateCoverPreview();
    updateMetricsAndAutosave();
    window.scrollTo({ top: 0, behavior: "smooth" });
    showAlert("Article loaded into editor.");
  }

  function resetEditor() {
    $("rkEditPostId").value = "";
    $("rkPostTitle").value = "";
    $("rkPostSlug").value = "";
    $("rkPostCategory").value = "";
    $("rkPostExcerpt").value = "";
    $("rkCoverUrl").value = "";
    $("rkPostTags").value = "";
    $("rkPostFeatured").checked = false;
    $("rkRichEditor").innerHTML = "";
    $("rkEditorModeHeading").textContent = "Create New Article";
    try { localStorage.removeItem(AUTOSAVE_KEY); } catch (_) {}
    updateCoverPreview();
    updateMetricsAndAutosave();
    showAlert("Editor cleared for a new article.");
  }

  async function uploadCoverImage() {
    const file = $("rkCoverFile")?.files?.[0];
    if (!file) { showAlert("Choose a cover photo or video file first.", true); return; }
    try {
      const isVid = String(file.type || "").startsWith("video/");
      showAlert(`Uploading cover ${isVid ? "video" : "photo"}...`);
      const { url } = await uploadStudioMediaFile(file, "cover");
      $("rkCoverUrl").value = url;
      $("rkCoverFile").value = "";
      updateCoverPreview();
      updateMetricsAndAutosave();
      showAlert(`Cover ${isVid ? "video" : "photo"} uploaded and attached!`);
    } catch (e) {
      showAlert("Cover upload failed: " + e.message, true);
    }
  }

  function buildSafeExcerpt(rawExcerpt, bodyText, titleText, minLen = 20, maxLen = 280) {
    const plainBody = String(bodyText || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    let out = String(rawExcerpt || "")
      .replace(/\s+/g, " ")
      .trim();

    if (!out) {
      out = plainBody || String(titleText || "").trim();
    }

    if (out.length < minLen && plainBody.length > out.length) {
      out = `${out} ${plainBody}`.replace(/\s+/g, " ").trim();
    }

    if (out.length < minLen) {
      const t = String(titleText || "").trim();
      if (t && !out.includes(t)) out = `${t} - ${out}`.replace(/\s+/g, " ").trim();
      if (out.length < minLen) out = `${out} — RK BlogSphere article.`.trim();
    }

    if (out.length > maxLen) {
      out = out.slice(0, maxLen - 1).trim() + "…";
    }

    return out || "RK BlogSphere article summary.";
  }

  async function saveArticle(targetStatus) {
    const title = ($("rkPostTitle")?.value || "").trim();
    const slug = slugify($("rkPostSlug")?.value || title);
    const category_id = $("rkPostCategory")?.value || null;
    const excerpt = ($("rkPostExcerpt")?.value || "").trim();
    const cover_image = ($("rkCoverUrl")?.value || "").trim() || null;
    const content = ($("rkRichEditor")?.innerHTML || "").trim();
    const plainText = ($("rkRichEditor")?.innerText || "").trim();
    const featured = Boolean($("rkPostFeatured")?.checked);
    const editId = ($("rkEditPostId")?.value || "").trim();

    if (title.length < 4) { showAlert("Please enter a clear article headline (at least 4 characters).", true); return; }
    if (plainText.length < 20) { showAlert("Please write some article content before saving.", true); return; }
    if (!currentUser?.id) { showAlert("Session expired. Please sign in again before publishing.", true); return; }

    const payload = {
      title,
      slug,
      category_id: category_id || null,
      excerpt: buildSafeExcerpt(excerpt, plainText, title),
      cover_image,
      content,
      status: targetStatus,
      featured,
      updated_at: new Date().toISOString()
    };
    if (targetStatus === "published") {
      payload.published_at = new Date().toISOString();
    }

    try {
      showAlert(targetStatus === "published" ? "Publishing article..." : "Saving article...");
      if (editId) {
        const { error } = await db.from("posts").update(payload).eq("id", editId).eq("author_id", currentUser.id);
        if (error) throw error;
      } else {
        payload.author_id = currentUser.id;
        const { data, error } = await db.from("posts").insert(payload).select("id").single();
        if (error) throw error;
        if (data?.id) $("rkEditPostId").value = data.id;
      }
      try { localStorage.removeItem(AUTOSAVE_KEY); } catch (_) {}
      showAlert(
        targetStatus === "published"
          ? "Article published live on RK BlogSphere!"
          : targetStatus === "pending"
            ? "Article submitted for editorial moderation!"
            : "Draft saved successfully!"
      );
      await loadMyArticles();
    } catch (e) {
      showAlert("Save failed: " + e.message, true);
    }
  }

  function openLivePreview() {
    const title = ($("rkPostTitle")?.value || "").trim() || "Untitled Article";
    const cover = ($("rkCoverUrl")?.value || "").trim();
    const body = $("rkRichEditor")?.innerHTML || "<p>No content yet.</p>";
    const words = ($("rkRichEditor")?.innerText || "").trim().split(/\s+/).filter(Boolean).length;
    $("rkPreviewTitle").textContent = title;
    $("rkPreviewMeta").textContent = `${words} words · ~${Math.max(1, Math.ceil(words / 200))} min read`;
    $("rkPreviewBody").innerHTML = body;
    const wrap = $("rkPreviewCoverWrap");
    const img = $("rkPreviewCover");
    const vid = $("rkPreviewCoverVideo");
    if (cover && /^https?:\/\//i.test(cover)) {
      if (wrap) wrap.hidden = false;
      if (isVideoUrl(cover)) {
        if (img) img.hidden = true;
        if (vid) { vid.src = cover; vid.hidden = false; }
      } else {
        if (vid) { vid.pause?.(); vid.hidden = true; }
        if (img) { img.src = cover; img.hidden = false; }
      }
    } else {
      if (wrap) wrap.hidden = true;
      if (img) img.hidden = true;
      if (vid) { vid.pause?.(); vid.hidden = true; }
    }
    $("rkPreviewModal").hidden = false;
  }

  async function init() {
    db = typeof window.getRKSupabaseClient === "function"
      ? window.getRKSupabaseClient()
      : window.RK_SUPABASE_CLIENT;
    if (!db) { showAlert("Supabase client unavailable.", true); return; }

    const { data: sess } = await db.auth.getSession();
    currentUser = sess?.session?.user || null;
    if (!currentUser) {
      showAlert("Sign in required to access the Article Writing Studio.", true);
      return;
    }

    const { data: prof } = await db.from("profiles").select("role").eq("id", currentUser.id).maybeSingle();
    currentRole = String(prof?.role || "reader").toLowerCase();
    const canWrite = ["contributor", "author", "editor", "admin", "super_admin"].includes(currentRole);
    if (!canWrite) {
      showAlert("Your current role does not have article writing permissions.", true);
      return;
    }

    if (["editor", "admin", "super_admin"].includes(currentRole)) {
      const pubBtn = $("rkPublishDirectBtn");
      if (pubBtn) pubBtn.hidden = false;
    }

    setupToolbar();
    await loadCategories();
    await loadMyArticles();

    // Restore autosave if present and not editing an existing post via URL
    const editParam = new URLSearchParams(location.search).get("id");
    if (editParam) {
      const found = myPosts.find(p => String(p.id) === String(editParam));
      if (found) loadPostIntoEditor(found);
    } else {
      try {
        const saved = JSON.parse(localStorage.getItem(AUTOSAVE_KEY) || "null");
        if (saved && (saved.title || saved.content)) {
          $("rkEditPostId").value = saved.id || "";
          $("rkPostTitle").value = saved.title || "";
          $("rkPostSlug").value = saved.slug || "";
          $("rkPostCategory").value = saved.category_id || "";
          $("rkPostExcerpt").value = saved.excerpt || "";
          $("rkCoverUrl").value = saved.cover_image || "";
          $("rkPostTags").value = saved.tags || "";
          $("rkRichEditor").innerHTML = saved.content || "";
          updateCoverPreview();
          updateMetricsAndAutosave();
        }
      } catch (_) {}
    }

    $("rkPostTitle")?.addEventListener("input", () => {
      if (!$("rkEditPostId")?.value) {
        $("rkPostSlug").value = slugify($("rkPostTitle").value);
      }
      updateMetricsAndAutosave();
    });
    ["rkPostSlug", "rkPostCategory", "rkPostExcerpt", "rkCoverUrl", "rkPostTags"].forEach(id => {
      $(id)?.addEventListener("input", () => {
        if (id === "rkCoverUrl") updateCoverPreview();
        updateMetricsAndAutosave();
      });
    });
    $("rkRichEditor")?.addEventListener("input", updateMetricsAndAutosave);

    $("rkUploadCoverBtn")?.addEventListener("click", uploadCoverImage);
    $("rkSaveDraftBtn")?.addEventListener("click", () => saveArticle("draft"));
    $("rkSubmitReviewBtn")?.addEventListener("click", () => saveArticle("pending"));
    $("rkPublishDirectBtn")?.addEventListener("click", () => saveArticle("published"));
    $("rkPreviewArticleBtn")?.addEventListener("click", openLivePreview);
    $("rkClosePreviewBtn")?.addEventListener("click", () => { $("rkPreviewModal").hidden = true; });
    $("rkPreviewModal")?.addEventListener("click", (e) => { if (e.target === $("rkPreviewModal")) $("rkPreviewModal").hidden = true; });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("rkPreviewModal") && !$("rkPreviewModal").hidden) $("rkPreviewModal").hidden = true; });
    $("rkNewArticleResetBtn")?.addEventListener("click", resetEditor);
    $("rkRefreshMyPostsBtn")?.addEventListener("click", loadMyArticles);
    $("rkMyArticlesList")?.addEventListener("click", e => {
      const btn = e.target.closest("[data-edit-post]");
      if (!btn) return;
      const post = myPosts.find(p => String(p.id) === String(btn.dataset.editPost));
      if (post) loadPostIntoEditor(post);
    });
  }

  
  // Ensure autosave snapshot & media helper compatibility
  window.RK_WRITE_STUDIO = {
    version: "original-complete-v1"
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
