/* RK BlogSphere Gallery — Phase 1: upload, folders, search, filters and legacy compatibility. */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const cfg = window.BLOGSPHERE_CONFIG || {};
  const BUCKET = "gallery-media";
  const LEGACY_BUCKET = "gallery-images";
  const MAX_BYTES = 50 * 1024 * 1024;
  const MAX_BATCH_FILES = 30;
  // Smaller pages make mobile Gallery browsing much faster.
  const PAGE_SIZE = 24;
  const ROLE_CAN_MANAGE = new Set(["contributor", "author", "editor", "admin", "super_admin"]);
  const ROLE_CAN_UPLOAD = new Set(["contributor", "author", "editor", "admin", "super_admin"]);

  const ALLOWED = new Map([
    ["image/jpeg", "image"], ["image/png", "image"], ["image/webp", "image"],
    ["image/gif", "image"], ["image/avif", "image"],
    ["video/mp4", "video"], ["video/webm", "video"], ["video/quicktime", "video"],
    ["audio/mpeg", "audio"], ["audio/mp4", "audio"], ["audio/x-m4a", "audio"],
    ["audio/wav", "audio"], ["audio/x-wav", "audio"], ["audio/ogg", "audio"],
    ["audio/webm", "audio"], ["audio/aac", "audio"], ["application/pdf", "pdf"]
  ]);
  const EXT_TYPES = {
    jpg:"image/jpeg", jpeg:"image/jpeg", png:"image/png", webp:"image/webp", gif:"image/gif", avif:"image/avif",
    mp4:"video/mp4", webm:"video/webm", mov:"video/quicktime",
    mp3:"audio/mpeg", m4a:"audio/mp4", wav:"audio/wav", ogg:"audio/ogg", aac:"audio/aac", pdf:"application/pdf"
  };
  const SECTION_LABELS = { images:"Images", videos:"Videos", audio:"Audio", pdfs:"PDFs", general:"General" };
  const ui = {
    total:$("rkg-total-count"), message:$("rkg-message"), grid:$("rkg-grid"), refresh:$("rkg-refresh"),
    advancedPanel:$("rkg-advanced-panel"), analyticsCards:$("rkg-analytics-cards"), analyticsRefresh:$("rkg-analytics-refresh"), trashToggle:$("rkg-trash-toggle"), trashList:$("rkg-trash-list"),
    panel:$("rkg-upload-panel"), files:$("rkg-files"), upload:$("rkg-upload"), uploadFolder:$("rkg-upload-folder"),
    uploadTitle:$("rkg-upload-title"), progress:$("rkg-upload-progress"), progressBar:$("rkg-progress-bar"),
    dropzone:$("rkg-dropzone"), folderPanel:$("rkg-folder-panel"), folderName:$("rkg-folder-name"),
    folderSection:$("rkg-folder-section"), folderParent:$("rkg-folder-parent"), createFolder:$("rkg-create-folder"),
    folderList:$("rkg-folder-list"), folderFilter:$("rkg-folder-filter"), search:$("rkg-search"),
    sort:$("rkg-sort"), countLabel:$("rkg-count-label"), loadMore:$("rkg-load-more"),
    viewer:$("rkg-viewer"), viewerTitle:$("rkg-viewer-title"), viewerDescription:$("rkg-viewer-description"),
    viewerStage:$("rkg-viewer-stage"), viewerMeta:$("rkg-viewer-meta"), viewerClose:$("rkg-viewer-close"),
    viewerDownload:$("rkg-viewer-download"), viewerDetails:$("rkg-viewer-details"), viewerShare:$("rkg-viewer-share"),
    viewerPrev:$("rkg-viewer-prev"), viewerNext:$("rkg-viewer-next"), imageZoomIn:$("rkg-image-zoom-in"),
    imageZoomOut:$("rkg-image-zoom-out"), imageRotate:$("rkg-image-rotate"), imageReset:$("rkg-image-reset"),
    viewerSpeed:$("rkg-viewer-speed"), viewerFullscreen:$("rkg-viewer-fullscreen"), pdfOpen:$("rkg-pdf-open"),
    engagementStats:$("rkg-engagement-stats"), engagementLike:$("rkg-engagement-like"),
    engagementComments:$("rkg-engagement-comments"), engagementForm:$("rkg-engagement-form"), engagementInput:$("rkg-engagement-input"),
    accessModal:$("rkg-access-modal"), accessName:$("rkg-access-name"), accessVisibility:$("rkg-access-visibility"),
    accessExpiry:$("rkg-access-expiry"), accessDownload:$("rkg-access-download"), accessComments:$("rkg-access-comments"),
    accessSave:$("rkg-access-save"), accessCopy:$("rkg-access-copy"), accessClose:$("rkg-access-close"), accessMessage:$("rkg-access-message")
  };

  let db;
  let user = null;
  let role = "guest";
  let items = [];
  let folders = [];
  let activeKind = "all";
  let activeViewerItem = null;
  let activeViewerUrl = null;
  let activeViewerIndex = -1;
  let activeAccessItem = null;
  let viewerImageScale = 1;
  let viewerImageRotation = 0;
  let totalRows = 0;
  let nextOffset = 0;
  let hasMoreItems = false;
  let loadingItems = false;
  let viewerRequestId = 0;
  let slideshowTimer = null;
  let previewObserver = null;
  const signedUrlCache = new Map();

  const setMessage = (text) => { if (ui.message) ui.message.textContent = text; };
  // Never assume an optional viewer control exists in every deployed HTML copy.
  function setControlValue(id, value) {
    const control = document.getElementById(id);
    if (!control || !("value" in control)) return false;
    try { control.value = value; return true; }
    catch (error) { console.warn(`Gallery control ${id} could not be updated`, error); return false; }
  }
  const fileNameSafe = (value) => String(value || "media").split(/[\\/]/).pop().replace(/[^a-z0-9._ -]/gi, "_").slice(0, 120) || "media";
  const bytesText = (bytes) => {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(0)} KB`;
    return `${(n / 1048576).toFixed(1)} MB`;
  };
  const folderById = (id) => folders.find((folder) => folder.id === id);
  const kindIcon = (kind) => ({ image:"▧", video:"▶", audio:"♫", pdf:"PDF" }[kind] || "FILE");
  const kindLabel = (kind) => ({ image:"IMAGE", video:"VIDEO", audio:"AUDIO", pdf:"PDF" }[kind] || "FILE");
  const extOf = (name) => (String(name || "").split(".").pop() || "").toLowerCase();

  function mediaKindOf(item) {
    const stored = String(item?.media_kind || "").toLowerCase();
    if (["image", "video", "audio", "pdf"].includes(stored)) return stored;
    const mime = String(item?.mime_type || "").toLowerCase();
    if (mime.startsWith("image/")) return "image";
    if (mime.startsWith("video/")) return "video";
    if (mime.startsWith("audio/")) return "audio";
    if (mime === "application/pdf" || extOf(item?.file_name) === "pdf") return "pdf";
    const byExt = EXT_TYPES[extOf(item?.file_name)];
    return byExt ? (ALLOWED.get(byExt) || "") : "";
  }

  function fileType(file) {
    let mime = String(file.type || "").toLowerCase();
    if (!ALLOWED.has(mime)) mime = EXT_TYPES[extOf(file.name)] || mime;
    return { mime, kind: ALLOWED.get(mime) || null };
  }

  function emptyState(title, detail) {
    const wrap = document.createElement("div");
    wrap.className = "rkg-empty";
    const heading = document.createElement("strong");
    heading.textContent = title;
    const description = document.createElement("p");
    description.textContent = detail;
    wrap.append(heading, description);
    return wrap;
  }

  async function readUser() {
    const { data, error } = await db.auth.getUser();
    if (error) throw error;
    user = data?.user || null;
    role = "guest";
    if (user) {
      const result = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (result.error) throw result.error;
      role = String(result.data?.role || "reader").trim().toLowerCase().replace(/[\s-]+/g, "_");
      if (["superadmin", "super_administrator"].includes(role)) role = "super_admin";
    }
    const canEdit = Boolean(user) && (role === "super_admin" || ROLE_CAN_UPLOAD.has(role) || role === "user" || role === "reader");
    if (ui.panel) ui.panel.hidden = !canEdit;
    if (ui.folderPanel) ui.folderPanel.hidden = !canEdit;
    if (ui.advancedPanel) ui.advancedPanel.hidden = !canEdit;
    return canEdit;
  }

  function folderPath(folderId, seen = new Set()) {
    const folder = folderById(folderId);
    if (!folder || seen.has(folder.id)) return "";
    seen.add(folder.id);
    const parent = folder.parent_id ? folderPath(folder.parent_id, seen) : "";
    return parent ? `${parent} / ${folder.name}` : folder.name;
  }

  function folderTree(parentId = null, depth = 0, seen = new Set()) {
    const result = [];
    folders
      .filter((folder) => (folder.parent_id || null) === parentId)
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((folder) => {
        if (seen.has(folder.id)) return;
        result.push({ folder, depth });
        const nextSeen = new Set(seen);
        nextSeen.add(folder.id);
        result.push(...folderTree(folder.id, depth + 1, nextSeen));
      });
    return result;
  }

  function appendFolderOptions(select, mode) {
    const fragment = document.createDocumentFragment();
    if (mode === "upload") {
      const unsorted = document.createElement("option");
      unsorted.value = "";
      unsorted.textContent = "Unsorted / No folder";
      fragment.append(unsorted);
    } else if (mode === "filter") {
      const all = document.createElement("option");
      all.value = "";
      all.textContent = "All folders";
      fragment.append(all);
    } else if (mode === "parent") {
      const root = document.createElement("option");
      root.value = "";
      root.textContent = "Top-level folder";
      fragment.append(root);
    } else if (mode === "move") {
      const unsorted = document.createElement("option");
      unsorted.value = "";
      unsorted.textContent = "Unsorted / No folder";
      fragment.append(unsorted);
    }

    folderTree().forEach(({ folder, depth }) => {
      const option = document.createElement("option");
      option.value = folder.id;
      const indent = depth ? `${"— ".repeat(Math.min(depth, 4))}` : "";
      option.textContent = `${indent}${folder.name} · ${SECTION_LABELS[folder.section] || folder.section}`;
      fragment.append(option);
    });
    select.replaceChildren(fragment);
  }

  function fillFolderSelects() {
    appendFolderOptions(ui.uploadFolder, "upload");
    appendFolderOptions(ui.folderFilter, "filter");
    appendFolderOptions(ui.folderParent, "parent");
  }

  async function loadFolders() {
    const { data, error } = await db
      .from("gallery_folders")
      .select("id,name,section,parent_id,created_at")
      .order("section", { ascending: true })
      .order("name", { ascending: true });
    if (error) throw error;
    folders = data || [];
    fillFolderSelects();
    renderFolders();
  }

  function renderFolders() {
    ui.folderList.replaceChildren();
    if (!folders.length) {
      ui.folderList.append(emptyState("No folders created", "Create folders above to organize gallery content into sections."));
      return;
    }

    ["images", "videos", "audio", "pdfs", "general"].forEach((section) => {
      const sectionFolders = folders.filter((folder) => folder.section === section);
      if (!sectionFolders.length) return;
      const group = document.createElement("section");
      group.className = "rkg-folder-group";
      const heading = document.createElement("h3");
      heading.className = "rkg-folder-group-title";
      heading.textContent = SECTION_LABELS[section] || section;
      const list = document.createElement("div");
      list.className = "rkg-folder-list-inner";
      folderTree(null).filter((entry) => entry.folder.section === section).forEach(({ folder, depth }) => {
        const chip = document.createElement("div");
        chip.className = "rkg-folder-chip";
        chip.style.marginInlineStart = `${Math.min(depth, 5) * 14}px`;
        const label = document.createElement("span");
        label.textContent = `${depth ? "↳ " : ""}${folder.name}`;
        chip.append(label);
        const count = items.filter((item) => isInFolderTree(item.folder_id, folder.id)).length;
        const countLabel = document.createElement("small");
        countLabel.textContent = `${count} loaded`;
        chip.append(countLabel);
        const rename = document.createElement("button");
        rename.type = "button";
        rename.className = "rkg-folder-action";
        rename.textContent = "Rename";
        rename.addEventListener("click", () => renameFolder(folder));
        const del = document.createElement("button");
        del.type = "button";
        del.className = "rkg-folder-delete";
        del.textContent = "Delete";
        del.addEventListener("click", () => deleteFolder(folder));
        chip.append(rename, del);
        list.append(chip);
      });
      group.append(heading, list);
      ui.folderList.append(group);
    });
  }

  async function createFolder() {
    const name = String(ui.folderName.value || "").trim();
    const parentId = ui.folderParent.value || null;
    const parent = parentId ? folderById(parentId) : null;
    const section = parent ? parent.section : ui.folderSection.value;
    if (name.length < 2 || name.length > 60) {
      setMessage("Folder name must contain 2 to 60 characters.");
      return;
    }
    if (folders.some((folder) => folder.section === section && folder.name.toLowerCase() === name.toLowerCase())) {
      setMessage("A folder with this name already exists in this section. Choose another name.");
      return;
    }
    ui.createFolder.disabled = true;
    try {
      const { error } = await db.from("gallery_folders").insert({ name, section, parent_id: parentId, created_by: user.id });
      if (error) throw error;
      ui.folderName.value = "";
      ui.folderParent.value = "";
      ui.folderSection.disabled = false;
      await loadFolders();
      setMessage("Folder created successfully.");
    } catch (error) {
      setMessage(`Folder creation failed: ${error.message || "Please try again."}`);
    } finally {
      ui.createFolder.disabled = false;
    }
  }

  async function renameFolder(folder) {
    const nextName = window.prompt("Enter the new folder name:", folder.name);
    if (nextName === null) return;
    const name = nextName.trim();
    if (name.length < 2 || name.length > 60) {
      setMessage("Folder name must contain 2 to 60 characters.");
      return;
    }
    if (folders.some((entry) => entry.id !== folder.id && entry.section === folder.section && entry.name.toLowerCase() === name.toLowerCase())) {
      setMessage("A folder with this name already exists in this section.");
      return;
    }
    try {
      const { error } = await db.from("gallery_folders").update({ name }).eq("id", folder.id);
      if (error) throw error;
      await loadFolders();
      render();
      setMessage("Folder renamed successfully.");
    } catch (error) {
      setMessage(`Could not rename folder: ${error.message || "Please try again."}`);
    }
  }

  async function deleteFolder(folder) {
    const childCount = folders.filter((entry) => entry.parent_id === folder.id).length;
    const detail = childCount ? ` Its ${childCount} subfolder(s) will become top-level folders.` : "";
    if (!window.confirm(`Delete folder “${folder.name}”? Its content will remain in the Gallery as unsorted.${detail}`)) return;
    try {
      const { error } = await db.from("gallery_folders").delete().eq("id", folder.id);
      if (error) throw error;
      await Promise.all([loadFolders(), loadItems(true)]);
      if (ROLE_CAN_MANAGE.has(role)) loadAnalytics();
      setMessage("Folder deleted. Media files remain in Gallery.");
    } catch (error) {
      setMessage(`Could not delete folder: ${error.message || "Please try again."}`);
    }
  }

  function isInFolderTree(itemFolderId, selectedFolderId) {
    if (!selectedFolderId) return true;
    let currentId = itemFolderId;
    const seen = new Set();
    while (currentId && !seen.has(currentId)) {
      if (currentId === selectedFolderId) return true;
      seen.add(currentId);
      currentId = folderById(currentId)?.parent_id || null;
    }
    return false;
  }

  function filteredItems() {
    const query = String(ui.search.value || "").trim().toLowerCase();
    const folderId = ui.folderFilter.value;
    const filtered = items.filter((item) => {
      const mediaKind = mediaKindOf(item);
      const kindMatch = activeKind === "all" || mediaKind === activeKind;
      const folderMatch = isInFolderTree(item.folder_id, folderId);
      const haystack = [item.title, item.file_name, item.description, folderPath(item.folder_id), mediaKind]
        .filter(Boolean).join(" ").toLowerCase();
      return kindMatch && folderMatch && (!query || haystack.includes(query));
    });
    const sortMode = ui.sort?.value || "newest";
    filtered.sort((a, b) => {
      if (sortMode === "oldest") return new Date(a.created_at || 0) - new Date(b.created_at || 0);
      if (sortMode === "name-asc") return String(a.title || a.file_name).localeCompare(String(b.title || b.file_name));
      if (sortMode === "name-desc") return String(b.title || b.file_name).localeCompare(String(a.title || a.file_name));
      if (sortMode === "largest") return Number(b.file_size || 0) - Number(a.file_size || 0);
      if (sortMode === "smallest") return Number(a.file_size || 0) - Number(b.file_size || 0);
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });
    return filtered;
  }

  async function signedUrl(item) {
    const rawPath = String(item?.storage_path || "").trim();
    if (!rawPath) throw new Error("This Gallery record has no Storage file path. Check the gallery_items.storage_path value.");
    // Supabase Storage object keys are relative paths. Older rows occasionally
    // contain a leading slash; normalize it before requesting the signed URL.
    const objectPath = rawPath.replace(/^\/+/, "");
    // Older Gallery records may point to the legacy bucket or may not have the
    // storage_bucket column populated. Try the saved bucket first, then both
    // supported Gallery buckets. Do not change or move the original file.
    const preferred = String(item.storage_bucket || BUCKET).trim();
    const buckets = [...new Set([preferred, BUCKET, LEGACY_BUCKET].filter(Boolean))];
    const errors = [];

    for (const bucket of buckets) {
      const cacheKey = `${bucket}:${objectPath}`;
      const cached = signedUrlCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        try {
          const url = await cached.promise;
          item._resolvedStorageBucket = bucket;
          return url;
        } catch (error) {
          errors.push(`${bucket}: ${error.message || "URL failed"}`);
          signedUrlCache.delete(cacheKey);
          continue;
        }
      }

      const promise = db.storage.from(bucket).createSignedUrl(objectPath, 3600).then(({ data, error }) => {
        if (error || !data?.signedUrl) throw error || new Error("Supabase did not return a signed URL.");
        return data.signedUrl;
      });
      // Refresh successful signed URLs before their one-hour expiry.
      signedUrlCache.set(cacheKey, { promise, expiresAt: Date.now() + 50 * 60 * 1000 });
      try {
        const url = await promise;
        item._resolvedStorageBucket = bucket;
        return url;
      } catch (error) {
        errors.push(`${bucket}: ${error.message || "URL failed"}`);
        signedUrlCache.delete(cacheKey);
      }
    }

    throw new Error(`Could not open this file from Gallery Storage. ${errors.join(" | ")}`);
  }

  function attachLazyImagePreview(preview, item) {
    const placeholder = document.createElement("span");
    placeholder.className = "rkg-media-icon";
    placeholder.textContent = "▧";
    preview.append(placeholder);
    const load = async () => {
      try {
        const url = await signedUrl(item);
        if (!preview.isConnected) return;
        const img = document.createElement("img");
        img.src = url;
        img.alt = item.title || item.file_name;
        img.loading = "lazy";
        img.decoding = "async";
        img.addEventListener("load", () => { placeholder.remove(); }, { once: true });
        img.addEventListener("error", () => {
          img.remove();
          placeholder.textContent = "Preview unavailable";
          placeholder.classList.add("rkg-preview-error");
        }, { once: true });
        preview.prepend(img);
      } catch (error) {
        console.warn("Gallery preview unavailable", item.id, error);
      }
    };
    if (previewObserver) previewObserver.observe(preview);
    else load();
    preview.dataset.loadPreview = "true";
    preview._rkgLoadPreview = load;
  }

  function formatVideoDuration(seconds) {
    if (!Number.isFinite(Number(seconds)) || Number(seconds) < 0) return "";
    const total = Math.floor(Number(seconds));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    return hours
      ? `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
      : `${minutes}:${String(secs).padStart(2, "0")}`;
  }

  function attachLazyVideoPreview(preview, item) {
    const placeholder = document.createElement("span");
    placeholder.className = "rkg-media-icon rkg-video-placeholder";
    placeholder.textContent = "▶";
    const playMark = document.createElement("span");
    playMark.className = "rkg-video-preview-play";
    playMark.setAttribute("aria-hidden", "true");
    playMark.textContent = "▶";
    const duration = document.createElement("span");
    duration.className = "rkg-video-duration";
    duration.textContent = "VIDEO";
    preview.append(placeholder, playMark, duration);

    const load = async () => {
      if (preview.dataset.previewLoaded === "true") return;
      preview.dataset.previewLoaded = "true";
      try {
        const url = await signedUrl(item);
        if (!preview.isConnected) return;
        const thumb = document.createElement("video");
        thumb.className = "rkg-video-thumb";
        thumb.muted = true;
        thumb.playsInline = true;
        thumb.preload = "metadata";
        thumb.crossOrigin = "anonymous";
        thumb.setAttribute("aria-hidden", "true");
        thumb.setAttribute("tabindex", "-1");
        thumb.addEventListener("loadedmetadata", () => {
          const label = formatVideoDuration(thumb.duration);
          if (label) {
            duration.textContent = label;
            item._videoDurationLabel = label;
          }
          if (Number.isFinite(thumb.duration) && thumb.duration > 0) {
            try { thumb.currentTime = Math.min(0.15, thumb.duration / 100); } catch (_) { /* metadata-only preview fallback */ }
          }
        }, { once: true });
        const capturePoster = () => {
          try {
            const canvas = document.createElement("canvas");
            canvas.width = thumb.videoWidth || 320;
            canvas.height = thumb.videoHeight || 180;
            const context = canvas.getContext("2d");
            if (context && thumb.videoWidth && thumb.videoHeight) {
              context.drawImage(thumb, 0, 0, canvas.width, canvas.height);
              item._posterDataUrl = canvas.toDataURL("image/jpeg", 0.72);
            }
          } catch (_) {
            // A CORS-restricted source still gets the playable card and gradient placeholder.
          }
        };
        thumb.addEventListener("loadeddata", () => {
          placeholder.remove();
          preview.classList.add("has-video-thumbnail");
          capturePoster();
        }, { once: true });
        thumb.addEventListener("seeked", () => {
          thumb.pause();
          capturePoster();
        }, { once: true });
        thumb.addEventListener("error", () => {
          thumb.remove();
          placeholder.textContent = "▶";
          preview.classList.add("video-preview-fallback");
        }, { once: true });
        preview.insertBefore(thumb, playMark);
        thumb.src = url;
        thumb.load();
      } catch (error) {
        console.warn("Gallery video preview unavailable", item.id, error);
        preview.classList.add("video-preview-fallback");
      }
    };

    if (previewObserver) previewObserver.observe(preview);
    else load();
    preview.dataset.loadPreview = "true";
    preview._rkgLoadPreview = load;
  }

  function openCardViewer(item, sourceLabel = "Gallery card") {
    openViewer(item).catch((error) => {
      console.error(`${sourceLabel} failed`, item?.id, error);
      setMessage(`Could not open content: ${error.message || "Please refresh and try again."}`);
    });
  }

  function makeCard(item) {
    const card = document.createElement("article");
    const mediaKind = mediaKindOf(item);
    card.className = "rkg-media-card";
    const preview = document.createElement("div");
    preview.className = "rkg-media-preview";
    if (mediaKind === "image") attachLazyImagePreview(preview, item);
    else if (mediaKind === "video") attachLazyVideoPreview(preview, item);
    else {
      const icon = document.createElement("span");
      icon.className = "rkg-media-icon";
      icon.textContent = kindIcon(mediaKind);
      preview.append(icon);
    }
    if (mediaKind === "video") {
      preview.classList.add("rkg-video-preview-trigger");
      preview.setAttribute("role", "button");
      preview.setAttribute("tabindex", "0");
      preview.setAttribute("aria-label", `Play video ${item.title || item.file_name || "from Gallery"}`);
      preview.addEventListener("click", () => openCardViewer(item, "Gallery video preview"));
      preview.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openCardViewer(item, "Gallery video preview");
        }
      });
    }
    const badge = document.createElement("span");
    badge.className = "rkg-kind-badge";
    badge.textContent = kindLabel(mediaKind);
    preview.append(badge);

    const info = document.createElement("div");
    info.className = "rkg-media-info";
    const heading = document.createElement("h3");
    heading.textContent = item.title || item.file_name;
    heading.title = heading.textContent;
    const detail = document.createElement("p");
    const uploadedLabel = mediaKind === "video" && item.created_at
      ? `Uploaded ${new Date(item.created_at).toLocaleDateString()}`
      : "";
    detail.textContent = [folderPath(item.folder_id) || "Unsorted", uploadedLabel, bytesText(item.file_size)].filter(Boolean).join(" · ");
    info.append(heading, detail);

    const actions = document.createElement("div");
    actions.className = "rkg-media-actions";
    const add = (label, cls, fn) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `rkg-card-action ${cls || ""}`;
      button.textContent = label;
      button.addEventListener("click", (event) => fn(event));
      actions.append(button);
    };
    add(mediaKind === "video" ? "▶ Play Video" : "View", "primary", (event) => {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      openCardViewer(item, mediaKind === "video" ? "Gallery Play Video button" : "Gallery View button");
    });
    const canManageItem = Boolean(user && (ROLE_CAN_MANAGE.has(role) || item.uploaded_by === user.id));
    if (canManageItem) add("Access", "", () => openAccessSettings(item));
    if (item.visibility === "shared" || item.visibility === "public" || item.is_public) {
      const visibility = document.createElement("span");
      visibility.className = `rkg-privacy-badge is-${item.visibility || "shared"}`;
      visibility.textContent = item.visibility === "public" ? "PUBLIC" : "SHARED LINK";
      info.append(visibility);
    } else {
      const visibility = document.createElement("span");
      visibility.className = "rkg-privacy-badge is-private";
      visibility.textContent = "PRIVATE";
      info.append(visibility);
    }
    if (canManageItem && (item.visibility === "shared" || item.visibility === "public" || item.is_public)) add("Revoke Link", "danger", () => stopShare(item));
    if (item.allow_download !== false) add("Download", "", () => downloadItem(item));
    if (canManageItem) add("Delete", "danger", () => deleteItem(item));
    card.append(preview, info, actions);

    if (canManageItem) {
      const moveRow = document.createElement("div");
      moveRow.className = "rkg-card-move";
      const select = document.createElement("select");
      select.setAttribute("aria-label", `Move ${item.title || item.file_name} to folder`);
      appendFolderOptions(select, "move");
      select.value = item.folder_id || "";
      const moveButton = document.createElement("button");
      moveButton.type = "button";
      moveButton.className = "rkg-card-action";
      moveButton.textContent = "Move";
      moveButton.addEventListener("click", () => moveItem(item, select.value || null));
      moveRow.append(select, moveButton);
      card.append(moveRow);
    }
    return card;
  }

  function render() {
    if (previewObserver) previewObserver.disconnect();
    const visible = filteredItems();
    const fragment = document.createDocumentFragment();
    ui.total.textContent = String(items.length);
    ui.countLabel.textContent = `Showing ${visible.length} · ${items.length} loaded${hasMoreItems ? " · More content available" : ""}`;
    if (!visible.length) {
      fragment.append(emptyState("No content found", "Upload media or change the section, folder or search filter."));
    } else {
      visible.forEach((item) => fragment.append(makeCard(item)));
    }
    ui.grid.replaceChildren(fragment);
    if (ui.loadMore) ui.loadMore.hidden = !hasMoreItems || loadingItems;
    renderFolders();
  }

  async function loadItems(reset = true) {
    if (loadingItems) return;
    loadingItems = true;
    if (ui.refresh) ui.refresh.disabled = true;
    if (ui.loadMore) ui.loadMore.disabled = true;
    setMessage(reset ? "Loading Gallery content..." : "Loading more content...");
    try {

      if (reset) {
        items = [];
        totalRows = 0;
        nextOffset = 0;
        hasMoreItems = false;
      }

      const from = nextOffset;
      // Fetch one extra row to detect pagination without a slow exact COUNT(*).
      const { data, error } = await db
        .from("gallery_items")
        .select("id,title,description,file_name,storage_bucket,storage_path,mime_type,file_size,media_kind,folder_id,uploaded_by,is_public,share_token,visibility,share_expires_at,allow_download,comments_enabled,created_at,deleted_at,archived_at")
        .is("deleted_at", null)
        .is("archived_at", null)
        .order("created_at", { ascending: false })
        .range(from, from + PAGE_SIZE);
      if (error) throw error;

      const rows = data || [];
      const pageRows = rows.slice(0, PAGE_SIZE);
      hasMoreItems = rows.length > PAGE_SIZE;
      const existing = new Set(items.map((item) => item.id));
      pageRows.forEach((item) => { if (!existing.has(item.id)) items.push(item); });
      nextOffset = from + pageRows.length;
      totalRows = items.length;
      render();
      setMessage(items.length ? "Gallery content is ready. Use search, filters and folders to browse." : "No Gallery content has been uploaded yet.");
    } catch (error) {
      console.error("Gallery load failed", error);
      if (reset) items = [];
      hasMoreItems = false;
      render();
      const hint = error.code === "PGRST205" || /schema cache|gallery_items/i.test(error.message || "")
        ? "Run the Gallery Phase 1 SQL setup, then refresh."
        : "Check Super Admin Gallery table access and Storage policies.";
      setMessage(`Gallery load failed: ${error.message || hint}`);
    } finally {
      loadingItems = false;
      if (ui.refresh) ui.refresh.disabled = false;
      if (ui.loadMore) {
        ui.loadMore.disabled = false;
        ui.loadMore.hidden = !hasMoreItems;
      }
    }
  }


  function renderViewerStrip(list, currentId) {
    const strip = $("rkg-viewer-strip");
    if (!strip) return;
    strip.replaceChildren();
    const kind = mediaKindOf(activeViewerItem);
    const heading = document.createElement("div");
    heading.className = "rkg-viewer-strip-heading";
    heading.textContent = ["audio", "video"].includes(kind) ? "UP NEXT" : "PHOTO STRIP";
    strip.append(heading);
    (list || []).slice(0, 80).forEach((entry, index) => {
      const button = document.createElement("button");
      button.type = "button"; button.className = "rkg-viewer-strip-item";
      if (entry.id === currentId) button.classList.add("is-active");
      button.title = entry.title || entry.file_name || "Open media";
      const thumb = document.createElement("span"); thumb.className = "rkg-viewer-strip-thumb";
      if (mediaKindOf(entry) === "image" || (mediaKindOf(entry) === "video" && entry._posterDataUrl)) {
        const img = document.createElement("img"); img.alt = ""; img.loading = "lazy";
        if (mediaKindOf(entry) === "video") img.src = entry._posterDataUrl;
        else signedUrl(entry).then(url => { if (button.isConnected) img.src = url; }).catch(()=>{});
        thumb.append(img);
      } else thumb.textContent = kindIcon(mediaKindOf(entry));
      const name = document.createElement("span"); name.className = "rkg-viewer-strip-name"; name.textContent = entry.title || entry.file_name || "Media";
      button.append(thumb, name);
      button.addEventListener("click", () => openViewer(entry, list, index));
      strip.append(button);
    });
  }

  function setViewerControl(name, visible) {
    ui.viewer?.querySelectorAll(`[data-control="${name}"]`).forEach((element) => {
      element.hidden = !visible;
    });
  }

  function updateViewerImageTransform() {
    const image = ui.viewerStage?.querySelector("img[data-rkg-viewer-image]");
    if (!image) return;
    image.style.transform = `scale(${viewerImageScale}) rotate(${viewerImageRotation}deg)`;
    image.style.cursor = viewerImageScale > 1 ? "grab" : "zoom-in";
  }

  function renderViewerDetails(item) {
    if (!ui.viewerDetails) return;
    const rows = [
      ["File", item.file_name || "—"],
      ["Folder", folderPath(item.folder_id) || "Unsorted"],
      ["Uploaded", item.created_at ? new Date(item.created_at).toLocaleString() : "Not available"],
      ["File size", bytesText(item.file_size)],
      ["Format", item.mime_type || item.media_kind || "—"],
      ["Access", item.visibility || (item.is_public ? "shared" : "private")],
      ["Downloads", item.allow_download === false ? "Disabled" : "Allowed"]
    ];
    const fragment = document.createDocumentFragment();
    rows.forEach(([label, value]) => {
      const row = document.createElement("div"); row.className = "rkg-viewer-detail-row";
      const key = document.createElement("span"); key.textContent = label;
      const val = document.createElement("strong"); val.textContent = String(value);
      row.append(key, val); fragment.append(row);
    });
    ui.viewerDetails.replaceChildren(fragment);
  }

  function clearViewer() {
    viewerRequestId += 1;
    if (slideshowTimer) { clearInterval(slideshowTimer); slideshowTimer = null; }
    $("rkg-image-slideshow")?.classList.remove("is-active");
    ui.viewerStage.querySelectorAll("video,audio").forEach((media) => {
      try { media.pause(); media.removeAttribute("src"); media.load?.(); } catch (_) { /* ignored */ }
    });
    ui.viewerStage.replaceChildren();
    ui.viewerDetails?.replaceChildren();
    ui.engagementComments?.replaceChildren();
    if (ui.engagementStats) ui.engagementStats.textContent = "";
    ui.viewer.hidden = true;
    ui.viewer.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    activeViewerItem = null;
    activeViewerUrl = null;
    activeViewerIndex = -1;
    viewerImageScale = 1;
    viewerImageRotation = 0;
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  }

  async function navigateViewer(direction) {
    const list = filteredItems();
    if (!list.length) return;
    let index = activeViewerIndex;
    if (index < 0) index = list.findIndex((entry) => entry.id === activeViewerItem?.id);
    const next = index + direction;
    if (next < 0 || next >= list.length) return;
    await openViewer(list[next], list, next);
  }

  async function openViewer(item, list = filteredItems(), explicitIndex = -1) {
    if (!item || !item.id) {
      setMessage("This Gallery item is missing its record ID. Refresh the Gallery and try again.");
      return;
    }

    if (!ui.viewer || !ui.viewerStage || !ui.viewerTitle || !ui.viewerMeta) {
      setMessage("Gallery viewer elements are missing. Refresh the page or redeploy gallery.html.");
      console.error("Gallery viewer markup is incomplete", ui);
      return;
    }

    const currentList = Array.isArray(list) && list.length ? list : filteredItems();
    const requestId = ++viewerRequestId;
    const mediaKind = mediaKindOf(item);
    const listIndex = explicitIndex >= 0 ? explicitIndex : currentList.findIndex((entry) => entry.id === item.id);
    activeViewerItem = item;
    activeViewerIndex = listIndex;
    activeViewerUrl = null;
    viewerImageScale = 1;
    viewerImageRotation = 0;
    ui.viewerTitle.textContent = item.title || item.file_name || "Media Viewer";
    if (ui.viewerDescription) ui.viewerDescription.textContent = item.description || "";
    ui.viewerMeta.textContent = `${kindLabel(mediaKind)} · ${bytesText(item.file_size)}`;
    ui.viewerStage.replaceChildren();
    renderViewerStrip(currentList, item.id);
    ui.viewerStage.append(emptyState("Opening content…", "Preparing the secure file link."));
    ui.viewer.hidden = false;
    ui.viewer.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    setMessage(`Opening ${item.title || item.file_name || "Gallery content"}…`);

    let viewerStep = "create secure file link";
    try {
      const url = await signedUrl(item);
      if (requestId !== viewerRequestId) return;
      activeViewerUrl = url;
      activeViewerIndex = listIndex;
      ui.viewerTitle.textContent = item.title || item.file_name || "Media Viewer";
      if (ui.viewerDescription) ui.viewerDescription.textContent = item.description || "";
      ui.viewerMeta.textContent = `${kindLabel(mediaKind)} · ${bytesText(item.file_size)} · ${Math.max(0, activeViewerIndex + 1)} of ${currentList.length}`;
      ui.viewerStage.replaceChildren();
      renderViewerStrip(currentList, item.id);
      viewerStep = "initialize playback controls";
      setControlValue("rkg-viewer-speed", "1");
      setViewerControl("navigation", currentList.length > 1);
      setViewerControl("image", mediaKind === "image");
      setViewerControl("playback", mediaKind === "video" || mediaKind === "audio");
      setViewerControl("pdf", mediaKind === "pdf");

      let element;
      viewerStep = `render ${mediaKind || "unknown"} media`;
      if (mediaKind === "image") {
        element = document.createElement("img");
        element.alt = item.title || item.file_name || "Gallery image";
        element.dataset.rkgViewerImage = "true";
        element.decoding = "async";
        element.loading = "eager";
        element.addEventListener("load", () => {
          if (requestId === viewerRequestId) setMessage("Gallery image opened.");
        }, { once: true });
        element.addEventListener("error", () => {
          if (requestId !== viewerRequestId) return;
          ui.viewerStage.replaceChildren(emptyState("Image could not be displayed", "The Storage link was created, but the browser could not load this image. Check that the original file still exists in Supabase Storage."));
          setMessage("Image loading failed. Please check the stored file.");
        }, { once: true });
        element.addEventListener("dblclick", () => {
          viewerImageScale = viewerImageScale > 1 ? 1 : 2;
          updateViewerImageTransform();
        });
        ui.viewerStage.append(element);
        element.src = url;
      } else if (mediaKind === "video") {
        const shell = document.createElement("div");
        shell.className = "rk-bs-video-shell";
        const screen = document.createElement("div");
        screen.className = "rk-bs-video-screen";
        const vid = document.createElement("video");
        vid.controls = false;
        vid.playsInline = true;
        vid.preload = "metadata";
        vid.crossOrigin = "anonymous";
        if (item._posterDataUrl) vid.poster = item._posterDataUrl;
        vid.src = url;
        screen.appendChild(vid);

        const startOverlay = document.createElement("button");
        startOverlay.type = "button";
        startOverlay.className = "rk-bs-video-start";
        startOverlay.setAttribute("aria-label", `Play ${item.title || item.file_name || "video"}`);
        startOverlay.innerHTML = '<span class="rk-bs-video-start-icon" aria-hidden="true">▶</span><span class="rk-bs-video-start-label">Play Video</span>';
        screen.appendChild(startOverlay);

        const deck = document.createElement("div");
        deck.className = "rk-bs-video-deck";
        deck.innerHTML = `
          <div class="rk-bs-seek-row">
            <span class="rk-bs-time" data-rk-cur>0:00</span>
            <input type="range" class="rk-bs-seek" min="0" max="100" value="0" step="0.1" aria-label="Seek video">
            <span class="rk-bs-time" data-rk-dur>0:00</span>
          </div>
          <div class="rk-bs-ctrl-row">
            <div class="rk-bs-ctrl-group">
              <button type="button" class="rk-bs-btn" data-rk-play>▶ Play</button>
              <button type="button" class="rk-bs-btn" data-rk-rew>-10s</button>
              <button type="button" class="rk-bs-btn" data-rk-fwd>+10s</button>
              <button type="button" class="rk-bs-btn" data-rk-mute>🔊</button>
              <input type="range" class="rk-bs-vol" min="0" max="1" step="0.05" value="1" aria-label="Volume">
            </div>
            <div class="rk-bs-ctrl-group">
              <select class="rk-bs-btn" data-rk-rate aria-label="Playback speed">
                <option value="0.5">0.5x</option>
                <option value="0.75">0.75x</option>
                <option value="1" selected>1x</option>
                <option value="1.25">1.25x</option>
                <option value="1.5">1.5x</option>
                <option value="2">2x</option>
              </select>
              <button type="button" class="rk-bs-btn" data-rk-loop title="Loop video">↻ Loop</button>
              <button type="button" class="rk-bs-btn" data-rk-pip title="Picture-in-Picture">⧉ PiP</button>
              <span class="rk-bs-quality-note" title="This Gallery item uses the original uploaded file. Multiple quality choices require separately encoded video versions.">Quality: Original</span>
              <button type="button" class="rk-bs-btn" data-rk-fullscreen title="Fullscreen video player">⛶ Fullscreen</button>
            </div>
          </div>
        `;
        shell.append(screen, deck);
        ui.viewerStage.append(shell);
        element = vid;

        const fmtT = (sec) => {
          if (!Number.isFinite(sec) || sec < 0) return "0:00";
          const m = Math.floor(sec / 60);
          const s = Math.floor(sec % 60);
          return `${m}:${s < 10 ? "0" : ""}${s}`;
        };
        const playBtn = deck.querySelector("[data-rk-play]");
        const seek = deck.querySelector(".rk-bs-seek");
        const curEl = deck.querySelector("[data-rk-cur]");
        const durEl = deck.querySelector("[data-rk-dur]");
        const muteBtn = deck.querySelector("[data-rk-mute]");
        const volSlider = deck.querySelector(".rk-bs-vol");
        const rateSel = deck.querySelector("[data-rk-rate]");
        const loopBtn = deck.querySelector("[data-rk-loop]");
        const pipBtn = deck.querySelector("[data-rk-pip]");
        const fullBtn = deck.querySelector("[data-rk-fullscreen]");

        const startVideo = () => {
          if (vid.ended) vid.currentTime = 0;
          vid.play().catch((error) => {
            console.warn("Gallery video playback could not start", error);
            setMessage("Tap Play again or check whether your browser supports this video format.");
          });
        };
        startOverlay.addEventListener("click", startVideo);
        playBtn.addEventListener("click", () => {
          if (vid.paused) startVideo();
          else vid.pause();
        });
        vid.addEventListener("click", () => {
          if (vid.paused) startVideo();
          else vid.pause();
        });
        vid.addEventListener("play", () => {
          playBtn.textContent = "⏸ Pause";
          startOverlay.hidden = true;
        });
        vid.addEventListener("pause", () => {
          playBtn.textContent = "▶ Play";
          if (vid.currentTime === 0) startOverlay.hidden = false;
        });
        vid.addEventListener("ended", () => {
          playBtn.textContent = "↻ Replay";
          startOverlay.hidden = false;
          startOverlay.querySelector(".rk-bs-video-start-label").textContent = "Replay Video";
        });
        vid.addEventListener("loadedmetadata", () => {
          applyAdaptiveOrientation(vid, vid.videoWidth, vid.videoHeight);
          applyAdaptiveOrientation(shell, vid.videoWidth, vid.videoHeight);
          seek.max = vid.duration || 100;
          durEl.textContent = fmtT(vid.duration);
          const meta = ui.viewerMeta;
          if (meta && Number.isFinite(vid.duration)) meta.textContent = `${kindLabel(mediaKind)} · ${bytesText(item.file_size)} · ${fmtT(vid.duration)} · ${Math.max(0, activeViewerIndex + 1)} of ${currentList.length}`;
        });
        vid.addEventListener("timeupdate", () => {
          seek.value = vid.currentTime || 0;
          curEl.textContent = fmtT(vid.currentTime);
        });
        seek.addEventListener("input", () => {
          vid.currentTime = Number(seek.value) || 0;
        });
        deck.querySelector("[data-rk-rew]").addEventListener("click", () => {
          vid.currentTime = Math.max(0, (vid.currentTime || 0) - 10);
        });
        deck.querySelector("[data-rk-fwd]").addEventListener("click", () => {
          vid.currentTime = Math.min(vid.duration || 0, (vid.currentTime || 0) + 10);
        });
        muteBtn.addEventListener("click", () => {
          vid.muted = !vid.muted;
          muteBtn.textContent = vid.muted ? "🔇" : "🔊";
        });
        volSlider.addEventListener("input", () => {
          vid.volume = Number(volSlider.value);
          vid.muted = vid.volume === 0;
          muteBtn.textContent = vid.muted ? "🔇" : "🔊";
        });
        rateSel.addEventListener("change", () => {
          vid.playbackRate = Number(rateSel.value) || 1;
        });
        loopBtn.addEventListener("click", () => {
          vid.loop = !vid.loop;
          loopBtn.classList.toggle("is-on", vid.loop);
        });
        pipBtn.addEventListener("click", async () => {
          try {
            if (document.pictureInPictureElement) await document.exitPictureInPicture();
            else if (vid.requestPictureInPicture) await vid.requestPictureInPicture();
          } catch (_) {
            setMessage("Picture-in-Picture is not supported by this browser or device.");
          }
        });
        fullBtn.addEventListener("click", () => toggleViewerFullscreen());
        vid.addEventListener("error", () => {
          if (requestId === viewerRequestId) {
            ui.viewerStage.append(emptyState("Video could not be played", "This video may use an unsupported codec or the original file may be missing. MP4 (H.264) and WebM are recommended."));
            setMessage("Video playback failed. Check its format or Storage file.");
          }
        }, { once: true });
        vid.load();
      } else if (mediaKind === "audio") {
        const wrapper = document.createElement("div");
        wrapper.className = "rkg-audio-viewer-card";
        const icon = document.createElement("div"); icon.className = "rkg-audio-viewer-art"; icon.textContent = "♫";
        const name = document.createElement("strong"); name.textContent = item.title || item.file_name || "Audio";
        element = document.createElement("audio");
        element.controls = true;
        element.preload = "metadata";
        element.setAttribute("controlsList", "nodownload");
        element.addEventListener("error", () => {
          if (requestId === viewerRequestId) wrapper.append(emptyState("Audio could not be played", "Check that the original audio file still exists and uses a supported format such as MP3, M4A or WAV."));
        }, { once: true });
        wrapper.append(icon, name, element);
        ui.viewerStage.append(wrapper);
        element.src = url;
        element.load();
      } else if (mediaKind === "pdf") {
        let bookPage = 1;
        const bookShell = document.createElement("div");
        bookShell.className = "rk-bs-book-shell";
        bookShell.innerHTML = `
          <div class="rk-bs-book-header">
            <span class="rk-bs-book-badge">📘 RK BlogSphere Book Reader · Swipe Left/Right to Turn Page</span>
            <span class="rk-bs-book-badge" data-rk-book-page-label>Page 1</span>
          </div>
          <div class="rk-bs-book-page" data-rk-book-leaf>
            <iframe title="${escapeText(item.title || "PDF Book")}" loading="eager" allow="fullscreen"></iframe>
          </div>
          <div class="rk-bs-book-footer">
            <button type="button" class="rk-bs-btn" data-rk-book-prev>◀ Previous Page</button>
            <span style="font-size:12px;color:#cbd5e1;">Tip: Swipe horizontally on the book page to flip</span>
            <button type="button" class="rk-bs-btn" data-rk-book-next>Next Page ▶</button>
          </div>
        `;
        const leaf = bookShell.querySelector("[data-rk-book-leaf]");
        const frame = bookShell.querySelector("iframe");
        const pageLabel = bookShell.querySelector("[data-rk-book-page-label]");
        const renderBookPage = (pNum, dir = 0) => {
          bookPage = Math.max(1, pNum);
          if (pageLabel) pageLabel.textContent = `Page ${bookPage}`;
          if ($("rkg-pdf-page-indicator")) $("rkg-pdf-page-indicator").textContent = `Page ${bookPage}`;
          if (dir !== 0) {
            leaf.classList.add(dir > 0 ? "is-flip-next" : "is-flip-prev");
            setTimeout(() => leaf.classList.remove("is-flip-next", "is-flip-prev"), 260);
          }
          frame.src = `${url}#page=${bookPage}&toolbar=0&navpanes=0&view=FitH`;
        };
        renderBookPage(1, 0);

        bookShell.querySelector("[data-rk-book-prev]").addEventListener("click", () => renderBookPage(bookPage - 1, -1));
        bookShell.querySelector("[data-rk-book-next]").addEventListener("click", () => renderBookPage(bookPage + 1, 1));
        $("rkg-pdf-prev-page")?.addEventListener("click", () => renderBookPage(bookPage - 1, -1));
        $("rkg-pdf-next-page")?.addEventListener("click", () => renderBookPage(bookPage + 1, 1));
        $("rkg-pdf-open")?.addEventListener("click", () => {
          if (bookShell.requestFullscreen) bookShell.requestFullscreen().catch(() => {});
        });

        // Touch & Pointer Swipe Gesture to flip PDF book pages
        let swipeStartX = 0;
        let swipeStartY = 0;
        leaf.addEventListener("touchstart", (e) => {
          const t = e.touches?.[0];
          if (!t) return;
          swipeStartX = t.clientX;
          swipeStartY = t.clientY;
        }, { passive: true });
        leaf.addEventListener("touchend", (e) => {
          const t = e.changedTouches?.[0];
          if (!t) return;
          const dx = t.clientX - swipeStartX;
          const dy = t.clientY - swipeStartY;
          if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            if (dx < 0) renderBookPage(bookPage + 1, 1);
            else renderBookPage(bookPage - 1, -1);
          }
        }, { passive: true });

        ui.viewerStage.append(bookShell);
        element = frame;
      } else {
        throw new Error(`Unsupported Gallery file type: ${item.mime_type || mediaKind || "unknown"}`);
      }

      viewerStep = "render viewer details";
      renderViewerDetails(item);
      if (ui.viewerDownload) ui.viewerDownload.hidden = item.allow_download === false;
      setMessage("Content viewer opened.");
      // View-count and engagement calls must never block the media viewer.
      Promise.resolve(db.rpc("record_rkb_gallery_view", { p_item_id: item.id, p_share_token: null }))
        .then(({ error }) => { if (error) console.warn("Gallery view count unavailable", error); })
        .catch((error) => console.warn("Gallery view count unavailable", error));
      loadItemEngagement(item, null);
    } catch (error) {
      if (requestId !== viewerRequestId) return;
      console.error("Gallery viewer failed", item?.id, error);
      ui.viewerStage.replaceChildren(emptyState("Content could not be opened", error.message || "Could not create a secure media link. Check the Super Admin Storage permissions."));
      setMessage(`Viewer error while trying to ${viewerStep}: ${error.message || "Could not open this item."}`);
    }
  }

  function setViewerPlaybackRate(rate) {
    const media = ui.viewerStage?.querySelector("video,audio");
    if (media) media.playbackRate = Number(rate) || 1;
  }

  
  function applyAdaptiveOrientation(el, naturalW, naturalH) {
    if (!el || !naturalW || !naturalH) return;
    const isPortrait = naturalH > naturalW * 1.05;
    const isLandscape = naturalW > naturalH * 1.05;
    el.dataset.rkOrientation = isPortrait ? "portrait" : (isLandscape ? "landscape" : "square");
    if (isPortrait) {
      el.style.width = "auto";
      el.style.height = "auto";
      el.style.maxWidth = "min(92vw, 540px)";
      el.style.maxHeight = "74vh";
      el.style.aspectRatio = `${naturalW} / ${naturalH}`;
      el.style.objectFit = "contain";
    } else {
      el.style.width = "100%";
      el.style.maxWidth = "min(94vw, 960px)";
      el.style.maxHeight = "72vh";
      el.style.aspectRatio = `${naturalW} / ${naturalH}`;
      el.style.objectFit = "contain";
    }
  }

async function toggleViewerFullscreen() {
    const dialog = ui.viewer?.querySelector(".rkg-viewer-dialog") || ui.viewer;
    if (!dialog) return;
    const isFallbackActive = dialog.classList.contains("rk-bs-pseudo-fullscreen");
    const hasNativeFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);

    if (hasNativeFs || isFallbackActive) {
      dialog.classList.remove("rk-bs-pseudo-fullscreen");
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
      } catch (_) {}
      if ($("rkg-viewer-fullscreen")) $("rkg-viewer-fullscreen").classList.remove("is-active");
      return;
    }

    // Try native fullscreen on stage/dialog first, with guaranteed CSS full-viewport fallback
    dialog.classList.add("rk-bs-pseudo-fullscreen");
    if ($("rkg-viewer-fullscreen")) $("rkg-viewer-fullscreen").classList.add("is-active");
    try {
      if (dialog.requestFullscreen) {
        await dialog.requestFullscreen();
      } else if (dialog.webkitRequestFullscreen) {
        dialog.webkitRequestFullscreen();
      }
    } catch (_) {
      // Pseudo-fullscreen class remains active smoothly even when browser restricts native fullscreen API
    }
  }

  async function downloadItem(item) {
    if (item.allow_download === false) { setMessage("Downloads are disabled for this content."); return; }
    try {
      setMessage("Preparing download...");
      const buckets = [...new Set([item._resolvedStorageBucket, item.storage_bucket, BUCKET, LEGACY_BUCKET].filter(Boolean))];
      let downloadData = null;
      let downloadError = null;
      for (const bucket of buckets) {
        const result = await db.storage.from(bucket).download(item.storage_path);
        if (!result.error && result.data) { downloadData = result.data; item._resolvedStorageBucket = bucket; break; }
        downloadError = result.error || new Error(`Download failed from ${bucket}.`);
      }
      if (!downloadData) throw downloadError || new Error("The Gallery file could not be downloaded.");
      const url = URL.createObjectURL(downloadData);
      const link = document.createElement("a");
      link.href = url; link.download = fileNameSafe(item.file_name);
      document.body.append(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      setMessage("Download started.");
    } catch (error) {
      setMessage(`Download failed: ${error.message || "Please try again."}`);
    }
  }

  function toLocalDateTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  }

  function openAccessSettings(item) {
    if (!user || !(ROLE_CAN_MANAGE.has(role) || item.uploaded_by === user.id)) {
      setMessage("Only the Super Admin can change Gallery access settings.");
      return;
    }
    activeAccessItem = item;
    ui.accessName.textContent = item.title || item.file_name;
    ui.accessVisibility.value = item.visibility || (item.is_public ? "shared" : "private");
    ui.accessExpiry.value = toLocalDateTime(item.share_expires_at);
    ui.accessDownload.checked = item.allow_download !== false;
    ui.accessComments.checked = item.comments_enabled !== false;
    ui.accessMessage.textContent = "Private is the safest default. Shared links can be revoked or expire.";
    ui.accessModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeAccessSettings() {
    if (ui.accessModal) ui.accessModal.hidden = true;
    activeAccessItem = null;
    document.body.style.overflow = ui.viewer && !ui.viewer.hidden ? "hidden" : "";
  }

  async function saveAccessSettings(copyLink = false) {
    const item = activeAccessItem;
    if (!item) return;
    let visibility = ui.accessVisibility.value;
    if (copyLink && visibility === "private") {
      visibility = "shared";
      ui.accessVisibility.value = "shared";
    }
    let expiresAt = null;
    if (ui.accessExpiry.value) {
      const date = new Date(ui.accessExpiry.value);
      if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
        ui.accessMessage.textContent = "Choose an expiry time in the future, or leave it empty.";
        return;
      }
      expiresAt = date.toISOString();
    }
    if (visibility === "private") expiresAt = null;
    let token = null;
    if (visibility !== "private") {
      token = item.share_token || window.crypto?.randomUUID?.();
      if (!token) { ui.accessMessage.textContent = "Secure sharing is not supported by this browser."; return; }
    }
    ui.accessSave.disabled = true;
    ui.accessCopy.disabled = true;
    try {
      const payload = {
        visibility,
        is_public: visibility !== "private",
        share_token: token,
        share_expires_at: expiresAt,
        allow_download: Boolean(ui.accessDownload.checked),
        comments_enabled: Boolean(ui.accessComments.checked)
      };
      const { error } = await db.from("gallery_items").update(payload).eq("id", item.id);
      if (error) throw error;
      Object.assign(item, payload);
      render();
      ui.accessMessage.textContent = "Access settings saved.";
      if (copyLink && token) {
        const url = new URL(`gallery-view.html?share=${encodeURIComponent(token)}`, location.href).href;
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(url);
          ui.accessMessage.textContent = "Settings saved and secure share link copied.";
        } else {
          window.prompt("Copy this Gallery share link:", url);
          ui.accessMessage.textContent = "Settings saved. Share link is ready.";
        }
      }
      setMessage(`Access settings updated for “${item.title || item.file_name}”.`);
      if (!copyLink) window.setTimeout(closeAccessSettings, 450);
    } catch (error) {
      ui.accessMessage.textContent = `Could not save access settings: ${error.message || "Please try again."}`;
    } finally {
      ui.accessSave.disabled = false;
      ui.accessCopy.disabled = false;
    }
  }

  function shareItem(item) {
    openAccessSettings(item);
  }

  async function stopShare(item) {
    if (!window.confirm(`Revoke the share link for “${item.title || item.file_name}” and make it private?`)) return;
    try {
      const { error } = await db.from("gallery_items").update({
        visibility: "private", is_public: false, share_token: null, share_expires_at: null
      }).eq("id", item.id);
      if (error) throw error;
      Object.assign(item, { visibility: "private", is_public: false, share_token: null, share_expires_at: null });
      render(); setMessage("Share link revoked. This content is private again.");
    } catch (error) {
      setMessage(`Could not revoke share link: ${error.message || "Please try again."}`);
    }
  }

  async function loadItemEngagement(item, shareToken = null) {
    if (!item?.id || !ui.engagementStats) return;
    ui.engagementStats.textContent = "Loading likes, comments and views…";
    try {
      const { data, error } = await db.rpc("get_rkb_gallery_engagement", {
        p_item_id: item.id, p_share_token: shareToken
      });
      if (error) throw error;
      ui.engagementStats.textContent = `♥ ${data.likes_count || 0} likes · ${data.views_count || 0} views · ${data.comments_count || 0} comments`;
      ui.engagementLike.hidden = !user;
      ui.engagementLike.textContent = data.liked_by_me ? "♥ Liked" : "♡ Like";
      ui.engagementLike.setAttribute("aria-pressed", String(Boolean(data.liked_by_me)));
      renderCommentList(ui.engagementComments, data.comments || [], item.id, shareToken);
      ui.engagementForm.hidden = item.comments_enabled === false;
    } catch (error) {
      ui.engagementStats.textContent = "Engagement data is unavailable. Apply the Phase 3 SQL setup.";
      ui.engagementLike.hidden = true;
      ui.engagementForm.hidden = true;
      console.warn("Gallery engagement unavailable", error);
    }
  }

  function renderCommentList(container, comments, itemId, shareToken) {
    if (!container) return;
    container.replaceChildren();
    if (!comments.length) {
      const empty = document.createElement("p"); empty.className = "rkg-comment-empty";
      empty.textContent = "No comments yet."; container.append(empty); return;
    }
    comments.forEach((comment) => {
      const row = document.createElement("article"); row.className = "rkg-comment";
      const head = document.createElement("div"); head.className = "rkg-comment-head";
      const author = document.createElement("strong"); author.textContent = comment.author_name || "Member";
      const date = document.createElement("time"); date.textContent = comment.created_at ? new Date(comment.created_at).toLocaleString() : "";
      head.append(author, date);
      const body = document.createElement("p"); body.textContent = comment.body || "";
      row.append(head, body);
      if (comment.status === "pending") {
        const pending = document.createElement("span"); pending.className = "rkg-comment-status"; pending.textContent = "Pending review"; row.append(pending);
        if (ROLE_CAN_MANAGE.has(role)) {
          const approve = document.createElement("button"); approve.type = "button"; approve.className = "rkg-card-action"; approve.textContent = "Approve";
          approve.addEventListener("click", () => moderateComment(comment.id, "approved", itemId, shareToken));
          const hide = document.createElement("button"); hide.type = "button"; hide.className = "rkg-card-action danger"; hide.textContent = "Hide";
          hide.addEventListener("click", () => moderateComment(comment.id, "hidden", itemId, shareToken));
          row.append(approve, hide);
        }
      }
      if (user && (comment.user_id === user.id || ROLE_CAN_MANAGE.has(role))) {
        const remove = document.createElement("button"); remove.type = "button"; remove.className = "rkg-card-action danger"; remove.textContent = "Delete comment";
        remove.addEventListener("click", () => deleteComment(comment.id, itemId, shareToken)); row.append(remove);
      }
      container.append(row);
    });
  }

  async function moderateComment(commentId, status, itemId, shareToken) {
    try {
      const { error } = await db.rpc("moderate_rkb_gallery_comment", { p_comment_id: commentId, p_status: status });
      if (error) throw error;
      const item = items.find((entry) => entry.id === itemId) || activeViewerItem;
      if (item) await loadItemEngagement(item, shareToken);
      setMessage(`Comment ${status}.`);
    } catch (error) { setMessage(`Comment moderation failed: ${error.message || "Please try again."}`); }
  }

  async function deleteComment(commentId, itemId, shareToken) {
    if (!window.confirm("Delete this comment?")) return;
    try {
      const { error } = await db.rpc("delete_rkb_gallery_comment", { p_comment_id: commentId });
      if (error) throw error;
      const item = items.find((entry) => entry.id === itemId) || activeViewerItem;
      if (item) await loadItemEngagement(item, shareToken);
    } catch (error) { setMessage(`Could not delete comment: ${error.message || "Please try again."}`); }
  }

  async function toggleItemLike() {
    if (!activeViewerItem) return;
    try {
      const { data, error } = await db.rpc("toggle_rkb_gallery_like", { p_item_id: activeViewerItem.id, p_share_token: null });
      if (error) throw error;
      await loadItemEngagement(activeViewerItem, null);
    } catch (error) { setMessage(`Like failed: ${error.message || "Please try again."}`); }
  }

  async function postItemComment(event) {
    event.preventDefault();
    if (!activeViewerItem || !ui.engagementInput) return;
    const body = String(ui.engagementInput.value || "").trim();
    if (!body) return;
    try {
      const { error } = await db.rpc("add_rkb_gallery_comment", {
        p_item_id: activeViewerItem.id, p_share_token: null, p_body: body
      });
      if (error) throw error;
      ui.engagementInput.value = "";
      await loadItemEngagement(activeViewerItem, null);
      setMessage("Comment submitted and waiting for review.");
    } catch (error) { setMessage(`Comment failed: ${error.message || "Please try again."}`); }
  }

  async function moveItem(item, folderId) {
    if ((item.folder_id || null) === folderId) { setMessage("This content is already in that folder."); return; }
    try {
      const { error } = await db.from("gallery_items").update({ folder_id: folderId }).eq("id", item.id);
      if (error) throw error;
      item.folder_id = folderId;
      render();
      setMessage(`Moved “${item.title || item.file_name}” to ${folderId ? folderPath(folderId) : "Unsorted"}.`);
    } catch (error) {
      setMessage(`Could not move content: ${error.message || "Check Gallery permissions and SQL grants."}`);
    }
  }

  async function deleteItem(item) {
    if (!window.confirm(`Move “${item.title || item.file_name}” to Recycle Bin? It can be restored for 30 days.`)) return;
    try {
      const { error } = await db.from("gallery_items").update({ deleted_at: new Date().toISOString() }).eq("id", item.id);
      if (error) throw error;
      items = items.filter((entry) => entry.id !== item.id);
      totalRows = Math.max(0, totalRows - 1);
      nextOffset = Math.max(items.length, nextOffset - 1);
      render();
      setMessage("Content moved to Recycle Bin. Storage file has not been deleted.");
      loadAnalytics();
    } catch (error) { setMessage(`Could not move content to Recycle Bin: ${error.message || "Please run Phase 4 SQL."}`); }
  }

  function metricCard(label, value, note) {
    const box = document.createElement("div"); box.className = "rkg-metric-card";
    const strong = document.createElement("strong"); strong.textContent = value;
    const title = document.createElement("span"); title.textContent = label;
    const small = document.createElement("small"); small.textContent = note || "";
    box.append(strong, title, small); return box;
  }

  async function loadAnalytics() {
    if (!ui.analyticsCards || !user || !ROLE_CAN_MANAGE.has(role)) return;
    ui.analyticsCards.replaceChildren();
    try {
      const { data, error } = await db.rpc("rkb_gallery_admin_analytics");
      if (error) throw error;
      const stats = data || {};
      ui.analyticsCards.append(
        metricCard("Active media",String(stats.active_items ?? 0),"Not archived or deleted"),
        metricCard("Views",String(stats.total_views ?? 0),"Recorded viewer opens"),
        metricCard("Likes",String(stats.total_likes ?? 0),"Across Gallery items"),
        metricCard("Comments",String(stats.total_comments ?? 0),"All moderation statuses"),
        metricCard("Tracked storage",bytesText(stats.storage_bytes ?? 0),"Active Gallery records")
      );
    } catch(error) { ui.analyticsCards.textContent = `Analytics unavailable: ${error.message||"Run Phase 4 SQL and refresh."}`; }
  }

  async function loadTrash() {
    if (!ui.trashList || !ROLE_CAN_MANAGE.has(role)) return;
    ui.trashList.hidden = false; ui.trashList.textContent = "Loading Recycle Bin…";
    const { data, error } = await db.from("gallery_items").select("id,title,file_name,deleted_at").not("deleted_at","is",null).order("deleted_at",{ascending:false}).limit(100);
    if (error) { ui.trashList.textContent = `Recycle Bin unavailable: ${error.message}`; return; }
    ui.trashList.replaceChildren();
    if (!data?.length) { ui.trashList.textContent = "Recycle Bin is empty."; return; }
    data.forEach(item=>{
      const row=document.createElement("div"); row.className="rkg-folder-row";
      const label=document.createElement("span"); label.textContent=`${item.title||item.file_name} · deleted ${new Date(item.deleted_at).toLocaleDateString()}`;
      const restore=document.createElement("button"); restore.type="button"; restore.className="rkg-secondary"; restore.textContent="Restore";
      restore.addEventListener("click",async()=>{ restore.disabled=true; const {error:restoreError}=await db.from("gallery_items").update({deleted_at:null}).eq("id",item.id); if(restoreError){setMessage(restoreError.message);restore.disabled=false;return;} row.remove(); loadItems(true); loadAnalytics(); });
      row.append(label,restore); ui.trashList.append(row);
    });
  }

  async function uploadFiles() {
    const selected = Array.from(ui.files.files || []);
    if (!selected.length) { setMessage("Select or drop image, video, audio or PDF files first."); return; }
    if (!user || !ROLE_CAN_UPLOAD.has(role)) { setMessage("Only the Super Admin can upload Gallery content."); return; }
    if (selected.length > MAX_BATCH_FILES) { setMessage(`Select up to ${MAX_BATCH_FILES} files per batch.`); return; }

    const valid = [];
    const rejected = [];
    selected.forEach((file) => {
      const type = fileType(file);
      if (!type.kind || file.size <= 0 || file.size > MAX_BYTES) rejected.push(file.name);
      else valid.push({ file, ...type });
    });
    if (!valid.length) {
      setMessage(`No supported files to upload. Invalid or oversized: ${rejected.join(", ")}`);
      return;
    }

    ui.upload.disabled = true;
    ui.files.disabled = true;
    ui.progressBar.value = 0;
    const folderId = ui.uploadFolder.value || null;
    const customTitle = String(ui.uploadTitle.value || "").trim();
    let uploaded = 0;
    const failed = [...rejected];

    try {
      for (let index = 0; index < valid.length; index += 1) {
        const { file, mime, kind } = valid[index];
        const ext = extOf(file.name).replace(/[^a-z0-9]/g, "") || "bin";
        const unique = window.crypto?.randomUUID?.() || Math.random().toString(16).slice(2);
        const path = `${user.id}/${Date.now()}-${unique}.${ext}`;
        ui.progress.textContent = `Uploading ${index + 1}/${valid.length}: ${file.name} (${bytesText(file.size)})`;
        try {
          const upload = await db.storage.from(BUCKET).upload(path, file, { cacheControl: "3600", upsert: false, contentType: mime });
          if (upload.error) throw upload.error;
          const baseTitle = customTitle
            ? (valid.length === 1 ? customTitle : `${customTitle} - ${file.name.replace(/\.[^.]+$/, "")}`)
            : file.name.replace(/\.[^.]+$/, "");
          const insert = await db.from("gallery_items").insert({
            title: baseTitle.slice(0, 120), description: "", file_name: fileNameSafe(file.name),
            storage_bucket: BUCKET, storage_path: path, mime_type: mime, file_size: file.size,
            media_kind: kind, folder_id: folderId, uploaded_by: user.id
          });
          if (insert.error) {
            await db.storage.from(BUCKET).remove([path]);
            throw insert.error;
          }
          uploaded += 1;
        } catch (error) {
          console.error("One Gallery file upload failed", file.name, error);
          failed.push(`${file.name}: ${error.message || "Upload failed"}`);
        }
        ui.progressBar.value = Math.round(((index + 1) / valid.length) * 100);
      }
      ui.files.value = "";
      ui.uploadTitle.value = "";
      ui.progress.textContent = `${uploaded} uploaded · ${failed.length} failed`;
      await loadItems(true);
      if (failed.length) setMessage(`Upload complete: ${uploaded} uploaded, ${failed.length} failed. First error: ${failed[0]}`);
      else setMessage(`${uploaded} file(s) uploaded successfully.`);
    } finally {
      ui.upload.disabled = false;
      ui.files.disabled = false;
    }
  }

  function requireLogin() {
    try { localStorage.setItem("rkb_auth_return_to", "gallery.html"); } catch (_) { /* storage may be disabled */ }
    location.href = "login.html?mode=login";
  }

  function setupDropzone() {
    if (!ui.dropzone || !ui.files) return;
    ["dragenter", "dragover"].forEach((eventName) => ui.dropzone.addEventListener(eventName, (event) => {
      event.preventDefault(); ui.dropzone.classList.add("is-dragging");
    }));
    ["dragleave", "drop"].forEach((eventName) => ui.dropzone.addEventListener(eventName, (event) => {
      event.preventDefault(); ui.dropzone.classList.remove("is-dragging");
    }));
    ui.dropzone.addEventListener("drop", (event) => {
      const files = Array.from(event.dataTransfer?.files || []);
      if (!files.length) return;
      const transfer = new DataTransfer();
      files.slice(0, MAX_BATCH_FILES).forEach((file) => transfer.items.add(file));
      ui.files.files = transfer.files;
      ui.progress.textContent = `${transfer.files.length} file(s) selected. Press Upload Content.`;
    });
    ui.files.addEventListener("change", () => {
      const count = ui.files.files?.length || 0;
      ui.progress.textContent = count ? `${count} file(s) selected.` : "No files selected.";
    });
  }

  async function init() {
    const shell = document.querySelector(".rkg-shell");
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
      if (shell) shell.hidden = false;
      setMessage("Supabase is not configured. Check config.js.");
      ui.grid.append(emptyState("Gallery is not connected", "Check Supabase URL and public key."));
      return;
    }
    db = typeof window.getRKSupabaseClient === "function"
      ? window.getRKSupabaseClient()
      : (window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY));
    if (!db) {
      if (shell) shell.hidden = false;
      setMessage("Supabase client could not be initialized. Check config.js.");
      return;
    }
    if ("IntersectionObserver" in window) {
      previewObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          previewObserver.unobserve(entry.target);
          entry.target._rkgLoadPreview?.();
        });
      }, { rootMargin: "140px", threshold: 0.01 });
    }
    try {
      await readUser();
      if (shell) shell.hidden = false;
      await Promise.all([loadFolders(), loadItems(true)]);
    } catch (error) {
      console.error("Gallery initialization failed", error);
      if (shell) shell.hidden = false;
      setMessage(`Gallery could not load: ${error.message || "Check your Super Admin profile and Gallery permissions."}`);
      ui.grid?.replaceChildren(emptyState("Gallery is temporarily unavailable", "Your page is now visible. Check the error message above and Supabase Gallery permissions."));
    }
  }

  ui.analyticsRefresh?.addEventListener("click", loadAnalytics);
  ui.trashToggle?.addEventListener("click", () => { if (ui.trashList.hidden) loadTrash(); else ui.trashList.hidden = true; });
  ui.refresh?.addEventListener("click", async () => {
    try { await Promise.all([loadFolders(), loadItems(true)]); }
    catch (error) { setMessage(error.message || "Refresh failed."); }
  });
  ui.loadMore?.addEventListener("click", () => loadItems(false));
  ui.upload?.addEventListener("click", uploadFiles);
  ui.createFolder?.addEventListener("click", createFolder);
  ui.folderParent?.addEventListener("change", () => {
    const parent = folderById(ui.folderParent.value);
    if (parent) { ui.folderSection.value = parent.section; ui.folderSection.disabled = true; }
    else { ui.folderSection.disabled = false; }
  });
  ui.search?.addEventListener("input", render);
  ui.folderFilter?.addEventListener("change", render);
  ui.sort?.addEventListener("change", render);
  document.querySelectorAll(".rkg-filter").forEach((button) => button.addEventListener("click", () => {
    activeKind = button.dataset.kind || "all";
    document.querySelectorAll(".rkg-filter").forEach((entry) => {
      const active = entry === button;
      entry.classList.toggle("is-active", active);
      entry.setAttribute("aria-pressed", String(active));
    });
    render();
  }));
  ui.viewerClose?.addEventListener("click", clearViewer);
  ui.accessClose?.addEventListener("click", closeAccessSettings);
  ui.accessModal?.addEventListener("click", (event) => { if (event.target === ui.accessModal) closeAccessSettings(); });
  ui.accessSave?.addEventListener("click", () => saveAccessSettings(false));
  ui.accessCopy?.addEventListener("click", () => saveAccessSettings(true));
  ui.engagementLike?.addEventListener("click", toggleItemLike);
  ui.engagementForm?.addEventListener("submit", postItemComment);
  ui.viewer?.addEventListener("click", (event) => { if (event.target === ui.viewer) clearViewer(); });
  document.addEventListener("keydown", (event) => {
    if (!ui.viewer || ui.viewer.hidden) return;
    if (event.target && event.target.closest && event.target.closest('input,textarea,select,[contenteditable="true"]')) return;
    if (event.key === "Escape") clearViewer();
    else if (event.key === "ArrowLeft") navigateViewer(-1);
    else if (event.key === "ArrowRight") navigateViewer(1);
    else if (event.key === "+" || event.key === "=") { viewerImageScale = Math.min(4, viewerImageScale + 0.25); updateViewerImageTransform(); }
    else if (event.key === "-") { viewerImageScale = Math.max(0.5, viewerImageScale - 0.25); updateViewerImageTransform(); }
    else if (event.key.toLowerCase() === "r") { viewerImageRotation = (viewerImageRotation + 90) % 360; updateViewerImageTransform(); }
  });
  ui.viewerDownload?.addEventListener("click", () => { if (activeViewerItem) downloadItem(activeViewerItem); });
  ui.viewerShare?.addEventListener("click", () => { if (activeViewerItem) shareItem(activeViewerItem); });
  ui.viewerPrev?.addEventListener("click", () => navigateViewer(-1));
  ui.viewerNext?.addEventListener("click", () => navigateViewer(1));
  $("rkg-viewer-prev-bottom")?.addEventListener("click", () => navigateViewer(-1));
  $("rkg-viewer-next-bottom")?.addEventListener("click", () => navigateViewer(1));
  ui.imageZoomIn?.addEventListener("click", () => { viewerImageScale = Math.min(4, viewerImageScale + 0.25); updateViewerImageTransform(); });
  ui.imageZoomOut?.addEventListener("click", () => { viewerImageScale = Math.max(0.5, viewerImageScale - 0.25); updateViewerImageTransform(); });
  ui.imageRotate?.addEventListener("click", () => { viewerImageRotation = (viewerImageRotation + 90) % 360; updateViewerImageTransform(); });
  ui.imageReset?.addEventListener("click", () => { viewerImageScale = 1; viewerImageRotation = 0; updateViewerImageTransform(); });
  $("rkg-image-slideshow")?.addEventListener("click", () => {
    const button = $("rkg-image-slideshow");
    if (slideshowTimer) { clearInterval(slideshowTimer); slideshowTimer = null; button?.classList.remove("is-active"); button.textContent = "Slideshow"; return; }
    if (mediaKindOf(activeViewerItem) !== "image") return;
    button?.classList.add("is-active"); if (button) button.textContent = "Stop Slideshow";
    slideshowTimer = setInterval(() => navigateViewer(1), 3000);
  });
  ui.viewerSpeed?.addEventListener("change", () => setViewerPlaybackRate(ui.viewerSpeed.value));
  $("rkg-viewer-repeat")?.addEventListener("click", () => { const media=ui.viewerStage?.querySelector("audio,video"); if(media){media.loop=!media.loop; $("rkg-viewer-repeat").classList.toggle("is-active",media.loop);} });
  $("rkg-viewer-shuffle")?.addEventListener("click", () => { const list=filteredItems(); if(list.length<2)return; const candidates=list.filter(x=>x.id!==activeViewerItem?.id); const next=candidates[Math.floor(Math.random()*candidates.length)]; openViewer(next,list,list.findIndex(x=>x.id===next.id)); });
  ui.viewerFullscreen?.addEventListener("click", toggleViewerFullscreen);
  ui.pdfOpen?.addEventListener("click", () => { if (activeViewerUrl) window.open(activeViewerUrl, "_blank", "noopener,noreferrer"); });
  setupDropzone();
  init();

  // Strict Folder-Only Content Mode for RK BlogSphere Gallery
  let openedFolderId = null;

  function getDefaultContentFolders() {
    return [
      { id: "__kind_image", name: "Photos & Images", section: "images", icon: "🖼️", isVirtualKind: "image" },
      { id: "__kind_video", name: "Video Clips", section: "videos", icon: "🎬", isVirtualKind: "video" },
      { id: "__kind_audio", name: "Audio & Podcasts", section: "audio", icon: "🎵", isVirtualKind: "audio" },
      { id: "__kind_pdf", name: "PDF Documents", section: "pdf", icon: "📄", isVirtualKind: "pdf" }
    ];
  }

  function renderFolderShelf() {
    const shelf = document.getElementById("rkg-folder-shelf");
    const insideView = document.getElementById("rkg-inside-folder-view");
    const backBtn = document.getElementById("rkg-back-to-folders");
    const heading = document.getElementById("rkg-browse-heading");
    const subtitle = document.getElementById("rkg-browse-subtitle");
    const outsideMsg = document.getElementById("rkg-message-outside");
    if (!shelf || !insideView) return;

    const customFolders = Array.isArray(folders) ? folders : [];
    const allShelfFolders = [
      ...customFolders.map(f => ({
        id: String(f.id),
        name: f.name || "Folder",
        section: f.section || "general",
        icon: "📁",
        isVirtualKind: null
      })),
      ...getDefaultContentFolders()
    ];

    if (!openedFolderId) {
      shelf.hidden = false;
      insideView.hidden = true;
      if (backBtn) backBtn.hidden = true;
      if (heading) heading.textContent = "Content Folders";
      if (subtitle) subtitle.textContent = "Open any content folder to view its items inside the folder.";
      if (outsideMsg) outsideMsg.textContent = `Total ${allShelfFolders.length} content folders available. Open a folder to see content.`;

      shelf.innerHTML = allShelfFolders.map(f => {
        let count = 0;
        if (f.isVirtualKind) {
          count = (items || []).filter(it => String(it.kind || it.media_type || "").toLowerCase().includes(f.isVirtualKind)).length;
        } else {
          count = (items || []).filter(it => String(it.folder_id || "") === String(f.id)).length;
        }
        return `
          <button type="button" class="rk-folder-tile" data-open-folder="${escapeAttr(f.id)}" data-virtual-kind="${escapeAttr(f.isVirtualKind || "")}" data-folder-label="${escapeAttr(f.name)}">
            <span class="rk-folder-tile-icon" aria-hidden="true">${f.icon}</span>
            <span class="rk-folder-tile-meta">
              <span class="rk-folder-tile-name">${escapeText(f.name)}</span>
              <span class="rk-folder-tile-sub">${count} item${count === 1 ? "" : "s"}</span>
              <span class="rk-folder-tile-kind">${escapeText(f.section)}</span>
            </span>
          </button>
        `;
      }).join("");
    } else {
      shelf.hidden = true;
      insideView.hidden = false;
      if (backBtn) backBtn.hidden = false;
      const activeTile = allShelfFolders.find(f => String(f.id) === String(openedFolderId));
      if (heading) heading.textContent = `📁 ${activeTile?.name || "Folder Content"}`;
      if (subtitle) subtitle.textContent = "Viewing content inside this folder only.";
      if (outsideMsg) outsideMsg.textContent = "";
    }
  }

  function escapeAttr(v) {
    return String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }
  function escapeText(v) {
    return String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function openGalleryFolder(folderId, virtualKind = "") {
    openedFolderId = folderId;
    const fObj = (Array.isArray(folders) ? folders : []).find(f => String(f.id) === String(folderId));
    const secMap = { images: "image", videos: "video", audio: "audio", pdfs: "pdf" };
    const inferredKind = virtualKind || (fObj && secMap[String(fObj.section || "").toLowerCase()]) || "";

    if (ui.folderFilter) {
      if (inferredKind && !fObj) {
        ui.folderFilter.value = "";
      } else {
        ui.folderFilter.value = fObj ? String(fObj.id) : "";
      }
    }
    activeKind = inferredKind || "all";
    document.querySelectorAll(".rkg-filter").forEach(btn => {
      const match = btn.dataset.kind === activeKind;
      btn.classList.toggle("is-active", match);
      btn.setAttribute("aria-pressed", String(match));
    });
    renderFolderShelf();
    if (typeof renderGrid === "function") renderGrid();
  }

  function closeGalleryFolder() {
    openedFolderId = null;
    if (ui.folderFilter) ui.folderFilter.value = "";
    activeKind = "all";
    document.querySelectorAll(".rkg-filter").forEach(btn => {
      const isAll = btn.dataset.kind === "all";
      btn.classList.toggle("is-active", isAll);
      btn.setAttribute("aria-pressed", String(isAll));
    });
    renderFolderShelf();
  }

  document.addEventListener("click", (ev) => {
    const tile = ev.target.closest("[data-open-folder]");
    if (tile) {
      openGalleryFolder(tile.dataset.openFolder, tile.dataset.virtualKind || "");
      return;
    }
    if (ev.target.closest("#rkg-back-to-folders")) {
      closeGalleryFolder();
    }
  });

  const origRenderFolders = typeof renderFolders === "function" ? renderFolders : null;
  if (origRenderFolders) {
    window._rkgOrigRenderFolders = origRenderFolders;
  }
  setTimeout(renderFolderShelf, 120);

})();
