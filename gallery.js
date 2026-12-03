/* RK BlogSphere - private Super Admin media gallery, independent of articles. */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const cfg = window.BLOGSPHERE_CONFIG || {};
  const BUCKET = "gallery-images";
  // Scan only Gallery buckets; never pull article media from blog-images.
  const GALLERY_BUCKETS = ["gallery-images", "gallery"];
  const MAX_FILE_BYTES = 50 * 1024 * 1024;
  const ALLOWED_TYPES = new Set([
    "image/jpeg", "image/png", "image/webp", "image/gif",
    "video/mp4", "video/webm", "video/quicktime",
    "audio/mpeg", "audio/wav", "audio/x-wav", "audio/ogg", "audio/mp4",
    "application/pdf"
  ]);
  const UPLOAD_ROLES = new Set(["super_admin"]);
  const ui = {
    total: $("rkg-total-count"), message: $("rkg-message"), grid: $("rkg-grid"),
    refresh: $("rkg-refresh"), panel: $("rkg-upload-panel"), files: $("rkg-files"),
    upload: $("rkg-upload"), viewer: $("rkg-viewer"), stage: $("rkg-viewer-stage"),
    viewerTitle: $("rkg-viewer-title"), viewerMeta: $("rkg-viewer-meta"), closeViewer: $("rkg-close-viewer"),
    previous: $("rkg-previous"), next: $("rkg-next"), viewerDownload: $("rkg-viewer-download"),
    viewerShare: $("rkg-viewer-share"), favorite: $("rkg-viewer-favorite"), minimizeAudio: $("rkg-minimize-audio"),
    audioDock: $("rkg-audio-dock"), audioDockTitle: $("rkg-audio-dock-title"), audioDockToggle: $("rkg-audio-dock-toggle"),
    audioDockOpen: $("rkg-audio-dock-open"), audioDockClose: $("rkg-audio-dock-close"),
    playerSidebar: $("rkg-player-sidebar"), tools: $("rkg-media-tools"), fullscreen: $("rkg-fullscreen"),
    viewerPanel: document.querySelector(".rkg-viewer-panel"),
    folderPanel: $("rkg-folder-panel"), folderName: $("rkg-folder-name"), createFolder: $("rkg-create-folder"),
    folderNav: $("rkg-folder-nav"), folderTarget: $("rkg-folder-target")
  };
  let db = null;
  let currentUser = null;
  let currentRole = "guest";
  let mediaItems = [];
  let visibleItems = [];
  let folderItems = [];
  let foldersAvailable = false;
  // __all__ shows every file; null selects the root/unfiled area; a UUID selects one folder.
  let activeFolderId = "__all__";
  let viewerIndex = -1;
  let activeMedia = null;
  let slideshowTimer = null;
  let pdfDocument = null;
  let pdfPageNumber = 1;
  let pdfZoom = 1;
  let pdfRotation = 0;
  let pdfRenderToken = 0;
  let pdfCurrentItem = null;
  let audioRepeat = false;
  let audioShuffle = false;

  function message(text) { if (ui.message) ui.message.textContent = text; }
  function normalizeRole(value) { return String(value || "guest").toLowerCase().replace(/[\s-]+/g, "_"); }
  function safeFileName(name) {
    const base = String(name || "media").split(/[\\/]/).pop();
    return base.replace(/[^a-z0-9._-]/gi, "_").slice(-120) || "media";
  }
  function emptyState(title, detail) {
    const wrap = document.createElement("div");
    wrap.className = "rkg-empty";
    const heading = document.createElement("strong"); heading.textContent = title;
    const note = document.createElement("p"); note.textContent = detail;
    wrap.append(heading, note); return wrap;
  }
  function pathFrom(row) {
    const direct = row.storage_path || row.file_path || row.object_path || row.path || row.filePath || "";
    if (direct) return direct;
    const legacy = row.image_url || row.file_url || row.media_url || row.url || "";
    return typeof legacy === "string" && legacy.startsWith("private://") ? legacy.slice("private://".length) : "";
  }
  function rawUrlFrom(row) {
    const value = row.image_url || row.file_url || row.public_url || row.url || row.media_url || "";
    return typeof value === "string" && /^https?:\/\//i.test(value) ? value : "";
  }
  function inferType(row) {
    const mime = String(row.mime_type || row.content_type || row.file_type || "").toLowerCase();
    if (mime.startsWith("image/")) return "image";
    if (mime.startsWith("video/")) return "video";
    if (mime.startsWith("audio/")) return "audio";
    if (mime === "application/pdf" || /\.pdf$/i.test(row.file_name || row.name || "")) return "pdf";
    const file = String(row.file_name || row.name || pathFrom(row)).toLowerCase();
    if (/\.(jpe?g|png|webp|gif)$/.test(file)) return "image";
    if (/\.(mp4|webm|mov)$/.test(file)) return "video";
    if (/\.(mp3|wav|ogg|m4a)$/.test(file)) return "audio";
    if (/\.pdf$/.test(file)) return "pdf";
    return "file";
  }
  function inferredMime(file) {
    if (file.type) return file.type.toLowerCase();
    const ext = file.name.split(".").pop().toLowerCase();
    return ({ jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
      mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mp3: "audio/mpeg", wav: "audio/wav",
      ogg: "audio/ogg", m4a: "audio/mp4", pdf: "application/pdf" })[ext] || "";
  }
  async function signLegacyPath(row) {
    const path = pathFrom(row);
    if (!path) return null;
    const firstBucket = row.bucket_id || row.bucket || BUCKET;
    const buckets = [...new Set([firstBucket, ...GALLERY_BUCKETS])].filter(name => GALLERY_BUCKETS.includes(name));
    for (const bucket of buckets) {
      try {
        const result = await db.storage.from(bucket).createSignedUrl(path, 3600);
        if (!result.error && result.data?.signedUrl) return { url: result.data.signedUrl, bucket };
      } catch (error) { console.warn("Gallery signed URL fallback:", bucket, error); }
    }
    return null;
  }
  async function resolveMedia(row) {
    const signed = await signLegacyPath(row);
    const url = signed?.url || rawUrlFrom(row);
    if (!url) return null;
    return {
      ...row,
      id: row.id || `${pathFrom(row)}-${row.created_at || "legacy"}`,
      file_name: row.file_name || row.name || pathFrom(row).split("/").pop() || "Gallery file",
      mime_type: row.mime_type || row.content_type || "",
      media_type: inferType(row),
      storage_path: pathFrom(row),
      bucket_id: signed?.bucket || row.bucket_id || row.bucket || BUCKET,
      media_url: url
    };
  }


  async function listBucketObjects(bucket = BUCKET, prefix = "", depth = 0, found = []) {
    if (depth > 5) return found;
    let offset = 0;
    while (offset < 2000) {
      const result = await db.storage.from(bucket).list(prefix, {
        limit: 100, offset, sortBy: { column: "name", order: "asc" }
      });
      if (result.error) throw result.error;
      const entries = result.data || [];
      for (const entry of entries) {
        const path = prefix ? `${prefix}/${entry.name}` : entry.name;
        const isFolder = entry.id == null && entry.metadata == null;
        if (isFolder) {
          await listBucketObjects(bucket, path, depth + 1, found);
        } else {
          found.push({
            id: `storage-only-${path}`,
            file_name: entry.name,
            storage_path: path,
            bucket_id: bucket,
            image_url: `private://${path}`,
            mime_type: entry.metadata?.mimetype || entry.metadata?.contentType || "",
            file_size: entry.metadata?.size || entry.metadata?.contentLength || 0,
            created_at: entry.created_at || entry.updated_at || null
          });
        }
      }
      if (entries.length < 100) break;
      offset += 100;
    }
    return found;
  }

  async function includeUnindexedStorageFiles(rows) {
    try {
      const objects = [];
      for (const bucket of GALLERY_BUCKETS) {
        try { await listBucketObjects(bucket, "", 0, objects); }
        catch (bucketError) { console.warn("Gallery storage scan skipped:", bucket, bucketError); }
      }
      const knownPaths = new Set(rows.map(pathFrom).filter(Boolean));
      const seenObjects = new Set();
      const extras = objects.filter(item => {
        const key = `${item.bucket_id}:${item.storage_path}`;
        if (knownPaths.has(item.storage_path) || seenObjects.has(key)) return false;
        seenObjects.add(key);
        return true;
      });
      return rows.concat(extras);
    } catch (error) {
      // Metadata-backed items still remain viewable if bucket listing is restricted.
      console.warn("Gallery bucket scan skipped:", error);
      return rows;
    }
  }

  async function readUser() {
    const auth = await db.auth.getUser();
    currentUser = auth.data?.user || null;
    currentRole = "guest";
    if (!currentUser) return;
    const result = await db.from("profiles").select("role").eq("id", currentUser.id).maybeSingle();
    if (result.error) throw result.error;
    currentRole = normalizeRole(result.data?.role || "reader");
    ui.panel.hidden = !UPLOAD_ROLES.has(currentRole);
  }

  function renderFolderNavigation() {
    if (!ui.folderNav || !foldersAvailable) return;
    ui.folderNav.replaceChildren();
    const entries = [
      { id: "__all__", label: "All Media", icon: "▦" },
      { id: null, label: "Unfiled", icon: "▱" },
      ...folderItems.map(folder => ({ id: folder.id, label: folder.name, icon: "📁" }))
    ];
    entries.forEach(entry => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "rkg-folder-chip" + (activeFolderId === entry.id ? " is-active" : "");
      button.setAttribute("aria-pressed", activeFolderId === entry.id ? "true" : "false");
      button.textContent = `${entry.icon} ${entry.label}`;
      button.addEventListener("click", () => {
        activeFolderId = entry.id;
        renderFolderNavigation();
        render();
      });
      ui.folderNav.appendChild(button);
    });
    const selected = folderItems.find(folder => folder.id === activeFolderId);
    const destination = selected ? selected.name : "Root / Unfiled";
    if (ui.folderTarget) ui.folderTarget.textContent = `Upload destination: ${destination}`;
  }

  async function loadFolders() {
    try {
      const result = await db.from("gallery_folders").select("id,name,created_at").order("name", { ascending: true });
      if (result.error) throw result.error;
      folderItems = result.data || [];
      foldersAvailable = true;
      if (activeFolderId !== "__all__" && activeFolderId !== null && !folderItems.some(folder => folder.id === activeFolderId)) {
        activeFolderId = "__all__";
      }
      if (ui.folderPanel) ui.folderPanel.hidden = !UPLOAD_ROLES.has(currentRole);
      renderFolderNavigation();
      return true;
    } catch (error) {
      foldersAvailable = false;
      folderItems = [];
      if (ui.folderPanel) ui.folderPanel.hidden = true;
      console.warn("Gallery folders unavailable. Apply the Gallery folders SQL migration:", error);
      return false;
    }
  }

  async function createFolder() {
    if (!foldersAvailable || !currentUser || !UPLOAD_ROLES.has(currentRole)) return;
    const name = String(ui.folderName?.value || "").trim().replace(/\s+/g, " ");
    if (!name) { message("Enter a folder name first."); ui.folderName?.focus(); return; }
    if (name.length > 60) { message("Folder name must be 60 characters or fewer."); return; }
    if (folderItems.some(folder => folder.name.toLowerCase() === name.toLowerCase())) {
      message("A folder with this name already exists."); return;
    }
    ui.createFolder.disabled = true;
    try {
      const result = await db.from("gallery_folders").insert({ name, created_by: currentUser.id }).select("id,name,created_at").single();
      if (result.error) throw result.error;
      folderItems.push(result.data);
      folderItems.sort((a, b) => a.name.localeCompare(b.name));
      activeFolderId = result.data.id;
      ui.folderName.value = "";
      renderFolderNavigation();
      render();
      message(`Folder “${result.data.name}” created. Uploads will go into this folder.`);
    } catch (error) {
      console.error("Gallery folder creation failed:", error);
      message("Could not create folder: " + (error.message || "Check folder migration and permissions."));
    } finally { ui.createFolder.disabled = false; }
  }

  function createMediaPreview(item, compact = false) {
    let node;
    if (item.media_type === "image") {
      node = document.createElement("img");
      node.src = item.media_url; node.alt = item.file_name; node.loading = "lazy";
    } else if (item.media_type === "video") {
      node = document.createElement("video"); node.src = item.media_url; node.muted = true; node.preload = "metadata";
    } else if (item.media_type === "audio") {
      node = document.createElement("div"); node.className = "rkg-file-icon"; node.textContent = "♫";
    } else if (item.media_type === "pdf") {
      node = document.createElement("div"); node.className = "rkg-file-icon"; node.textContent = "PDF";
    } else {
      node = document.createElement("div"); node.className = "rkg-file-icon"; node.textContent = "FILE";
    }
    if (compact) node.classList.add("rkg-card-preview-media");
    return node;
  }

  function render() {
    ui.grid.replaceChildren();
    visibleItems = foldersAvailable && activeFolderId !== "__all__"
      ? mediaItems.filter(item => (item.folder_id || null) === activeFolderId)
      : mediaItems.slice();
    ui.total.textContent = String(visibleItems.length);
    if (!visibleItems.length) {
      const title = foldersAvailable && activeFolderId !== "__all__" ? "This folder is empty" : "No accessible media files";
      const detail = foldersAvailable && activeFolderId !== "__all__"
        ? "Upload media while this folder is selected to add files here."
        : "Previously uploaded files will appear here when their Gallery records or storage URLs are available.";
      ui.grid.appendChild(emptyState(title, detail));
      return;
    }
    visibleItems.forEach((item, index) => {
      const card = document.createElement("article"); card.className = "rkg-media-card";
      const preview = document.createElement("button"); preview.type = "button"; preview.className = "rkg-media-preview";
      preview.setAttribute("aria-label", `Open ${item.file_name}`);
      preview.appendChild(createMediaPreview(item, true));
      preview.addEventListener("click", () => openViewer(index));
      const details = document.createElement("div"); details.className = "rkg-media-details";
      const name = document.createElement("strong"); name.textContent = item.file_name;
      const type = document.createElement("small"); type.textContent = `${item.media_type.toUpperCase()} · ${formatSize(item.file_size)}`;
      details.append(name, type);
      const actions = document.createElement("div"); actions.className = "rkg-media-actions";
      const open = document.createElement("button"); open.type = "button"; open.textContent = "Open / View"; open.addEventListener("click", () => openViewer(index));
      const download = document.createElement("button"); download.type = "button"; download.textContent = "Download"; download.addEventListener("click", () => downloadMedia(item));
      actions.append(open, download);
      if (UPLOAD_ROLES.has(currentRole)) {
        const remove = document.createElement("button"); remove.type = "button"; remove.className = "rkg-delete"; remove.textContent = "Delete";
        remove.addEventListener("click", () => deleteMedia(item)); actions.append(remove);
      }
      card.append(preview, details, actions); ui.grid.appendChild(card);
    });
  }

  function formatSize(bytes) {
    const n = Number(bytes || 0); if (!n) return "Size unavailable";
    if (n < 1024) return `${n} B`; if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  async function loadMedia() {
    if (ui.refresh) ui.refresh.disabled = true;
    message("Loading Gallery media...");
    try {
      if (!currentUser) {
        const auth = await db.auth.getUser(); currentUser = auth.data?.user || null;
      }
      if (!currentUser) {
        mediaItems = []; ui.total.textContent = "—";
        ui.grid.replaceChildren(emptyState("Super Admin sign-in required", "Sign in with the Super Admin account to open the private Gallery."));
        message("Please sign in with the Super Admin account."); return;
      }
      await loadFolders();
      const result = await db.from("gallery_images").select("*").order("created_at", { ascending: false });
      const tableRows = result.error ? [] : (result.data || []);
      if (result.error) console.warn("Gallery metadata table could not be read; checking Gallery storage buckets:", result.error);
      // Include older files that reached Storage but did not get a metadata row.
      const rows = await includeUnindexedStorageFiles(tableRows);
      const resolved = await Promise.all(rows.map(resolveMedia));
      mediaItems = resolved.filter(Boolean);
      renderFolderNavigation();
      render();
      const unavailable = rows.length - mediaItems.length;
      const tableNote = result.error ? " Metadata rows could not be read; showing files discovered in Gallery Storage." : "";
      const folderNote = foldersAvailable ? "" : " Folder feature is disabled until the Gallery Folders SQL migration is applied.";
      message(`${mediaItems.length} media file(s) loaded.${unavailable ? ` ${unavailable} record(s) have no usable file URL; their database rows were kept.` : ""}${tableNote}${folderNote}`);
    } catch (error) {
      console.error("Gallery load failed:", error);
      mediaItems = []; ui.total.textContent = "0";
      ui.grid.replaceChildren(emptyState("Gallery could not be loaded", "Check the Gallery SQL migration, table permissions and private storage bucket."));
      message("Gallery error: " + (error.message || "Please try again."));
    } finally { if (ui.refresh) ui.refresh.disabled = false; }
  }

  function addTool(label, action, title = label, className = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `rkg-media-tool ${className}`.trim();
    button.textContent = label;
    button.title = title;
    button.addEventListener("click", action);
    ui.tools.appendChild(button);
    return button;
  }

  function addSpeedControl(media) {
    const label = document.createElement("label");
    label.className = "rkg-speed-control";
    label.append(document.createTextNode("Speed"));
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Playback speed");
    [0.5, 0.75, 1, 1.25, 1.5, 2].forEach(speed => {
      const option = document.createElement("option");
      option.value = String(speed); option.textContent = `${speed}×`;
      if (speed === 1) option.selected = true;
      select.appendChild(option);
    });
    select.addEventListener("change", () => { media.playbackRate = Number(select.value); });
    label.appendChild(select); ui.tools.appendChild(label);
  }

  function currentItem() { return visibleItems[viewerIndex] || null; }
  function stopSlideshow() { if (slideshowTimer) window.clearInterval(slideshowTimer); slideshowTimer = null; }
  function setSidebar(visible) {
    ui.playerSidebar.hidden = !visible;
    ui.playerSidebar.classList.remove("rkg-pdf-sidebar");
    ui.playerSidebar.replaceChildren();
  }
  function makeButton(label, action, title = label, className = "") {
    const button = document.createElement("button");
    button.type = "button"; button.className = className; button.textContent = label;
    button.title = title; button.addEventListener("click", action); return button;
  }
  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const s = Math.floor(seconds), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}:${String(m).padStart(2,"0")}:${String(r).padStart(2,"0")}` : `${m}:${String(r).padStart(2,"0")}`;
  }
  function favoriteKey(item) { return `rkbs-gallery-favorite:${item.id || item.media_url}`; }
  function isFavorite(item) { try { return localStorage.getItem(favoriteKey(item)) === "1"; } catch (_) { return false; } }
  function updateFavoriteButton() {
    const item = currentItem(); if (!item) return;
    const active = isFavorite(item);
    ui.favorite.textContent = active ? "♥" : "♡";
    ui.favorite.classList.toggle("is-favorite", active);
    ui.favorite.title = active ? "Remove from favorites" : "Add to favorites";
    ui.favorite.setAttribute("aria-label", ui.favorite.title);
  }
  function toggleFavorite() {
    const item = currentItem(); if (!item) return;
    try { if (isFavorite(item)) localStorage.removeItem(favoriteKey(item)); else localStorage.setItem(favoriteKey(item), "1"); }
    catch (error) { message("Favorites are unavailable in this browser."); }
    updateFavoriteButton();
  }
  async function shareCurrent() {
    const item = currentItem(); if (!item) return;
    try {
      if (navigator.share) await navigator.share({ title: item.file_name, text: "RK BlogSphere Gallery media", url: item.media_url });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(item.media_url); message("Media link copied."); }
      else { window.open(item.media_url, "_blank", "noopener,noreferrer"); }
    } catch (error) { if (error?.name !== "AbortError") message("Sharing is not available on this device."); }
  }
  function updateNavButtons() {
    ui.previous.disabled = viewerIndex <= 0;
    ui.next.disabled = viewerIndex < 0 || viewerIndex >= visibleItems.length - 1;
  }
  function renderTypeSidebar(type) {
    const matches = visibleItems.map((item, index) => ({ item, index })).filter(x => x.item.media_type === type);
    if (!matches.length) { setSidebar(false); return; }
    setSidebar(true);
    const heading = document.createElement("div"); heading.className = "rkg-sidebar-title";
    heading.textContent = type === "image" ? "PHOTO STRIP" : type === "video" ? "PLAYLIST" : "UP NEXT";
    ui.playerSidebar.appendChild(heading);
    matches.forEach(({ item, index }) => {
      const button = document.createElement("button"); button.type = "button";
      button.className = "rkg-sidebar-item" + (index === viewerIndex ? " is-active" : "");
      const preview = document.createElement("span"); preview.className = "rkg-sidebar-thumb";
      if (type === "image") { const img = document.createElement("img"); img.src = item.media_url; img.alt = ""; preview.appendChild(img); }
      else preview.textContent = type === "video" ? "▶" : "♫";
      const name = document.createElement("span"); name.className = "rkg-sidebar-name"; name.textContent = item.file_name;
      button.append(preview, name); button.addEventListener("click", () => openViewer(index));
      ui.playerSidebar.appendChild(button);
    });
  }

  function buildPhotoViewer(item) {
    renderTypeSidebar("image");
    const wrap = document.createElement("div"); wrap.className = "rkg-photo-wrap";
    const image = document.createElement("img"); image.className = "rkg-photo-image";
    image.src = item.media_url; image.alt = item.file_name; image.draggable = false;
    wrap.appendChild(image); ui.stage.appendChild(wrap); activeMedia = image;
    let zoom = 1, rotation = 0, panX = 0, panY = 0, dragging = false, startX = 0, startY = 0;
    const apply = () => { image.style.transform = `translate(${panX}px,${panY}px) scale(${zoom}) rotate(${rotation}deg)`; };
    const reset = () => { zoom = 1; rotation = 0; panX = 0; panY = 0; image.style.filter = ""; apply(); };
    addTool("− Zoom", () => { zoom = Math.max(.25, zoom - .2); apply(); });
    addTool("＋ Zoom", () => { zoom = Math.min(5, zoom + .2); apply(); });
    addTool("Rotate", () => { rotation = (rotation + 90) % 360; apply(); });
    addTool("Fit Screen", reset);
    addTool("Slideshow", () => {
      if (slideshowTimer) { stopSlideshow(); message("Slideshow paused."); return; }
      message("Slideshow playing · 4 seconds per photo.");
      slideshowTimer = window.setInterval(() => {
        const indexes = visibleItems.map((x,i) => x.media_type === "image" ? i : -1).filter(i => i >= 0);
        if (indexes.length < 2) { stopSlideshow(); return; }
        const pos = indexes.indexOf(viewerIndex); openViewer(indexes[(pos + 1) % indexes.length], true);
      }, 4000);
    });
    let filterMode = 0;
    addTool("Image Filter", () => {
      const filters = ["none", "brightness(1.12) contrast(1.08) saturate(1.12)", "grayscale(1)", "sepia(.55) contrast(1.05)"];
      filterMode = (filterMode + 1) % filters.length; image.style.filter = filters[filterMode];
      message(["Original image", "Enhanced preview", "Grayscale preview", "Sepia preview"][filterMode]);
    });
    addTool("Info", () => message(`${item.file_name} · ${formatSize(item.file_size)} · ${image.naturalWidth || "?"} × ${image.naturalHeight || "?"} px`));
    image.addEventListener("pointerdown", event => { if (zoom <= 1) return; dragging = true; startX = event.clientX - panX; startY = event.clientY - panY; image.setPointerCapture(event.pointerId); });
    image.addEventListener("pointermove", event => { if (!dragging) return; panX = event.clientX - startX; panY = event.clientY - startY; apply(); });
    image.addEventListener("pointerup", () => { dragging = false; });
    image.addEventListener("pointercancel", () => { dragging = false; });
    image.addEventListener("dblclick", () => { zoom = zoom > 1 ? 1 : 2; apply(); });
    image.addEventListener("load", () => { ui.viewerMeta.textContent = `${image.naturalWidth} × ${image.naturalHeight} px · ${formatSize(item.file_size)}`; });
  }

  function buildVideoViewer(item) {
    renderTypeSidebar("video");
    const shell = document.createElement("div"); shell.className = "rkg-video-shell";
    const video = document.createElement("video"); video.className = "rkg-video-element";
    video.src = item.media_url; video.controls = true; video.playsInline = true; video.preload = "metadata";
    video.addEventListener("loadedmetadata", () => { ui.viewerMeta.textContent = `${formatTime(video.duration)} · ${formatSize(item.file_size)}`; });
    shell.appendChild(video); ui.stage.appendChild(shell); activeMedia = video;
    addTool("Play / Pause", () => video.paused ? video.play().catch(() => {}) : video.pause());
    addTool("−10 sec", () => { video.currentTime = Math.max(0, video.currentTime - 10); });
    addTool("+10 sec", () => { video.currentTime = Math.min(video.duration || Infinity, video.currentTime + 10); });
    addTool("Mute", () => { video.muted = !video.muted; });
    addTool("Loop", () => { video.loop = !video.loop; message(video.loop ? "Repeat enabled." : "Repeat disabled."); });
    addTool("Picture-in-Picture", async () => {
      try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else if (document.pictureInPictureEnabled && video.requestPictureInPicture) await video.requestPictureInPicture(); else message("Picture-in-Picture is not supported by this browser."); }
      catch (_) { message("Picture-in-Picture could not be started."); }
    });
    addSpeedControl(video);
    addTool("Captions", () => {
      const tracks = Array.from(video.textTracks || []);
      if (!tracks.length) { message("This video has no embedded caption tracks."); return; }
      const current = tracks.findIndex(track => track.mode === "showing");
      tracks.forEach(track => { track.mode = "disabled"; });
      if (current < tracks.length - 1) tracks[current + 1].mode = "showing";
      message("Caption track updated.");
    });
    video.addEventListener("ended", () => { if (video.loop) return; const list = visibleItems.map((x,i)=>x.media_type === "video" ? i : -1).filter(i=>i>=0); const pos=list.indexOf(viewerIndex); if (list.length>1) openViewer(list[(pos+1)%list.length]); });
  }

  function buildAudioViewer(item) {
    renderTypeSidebar("audio");
    const shell = document.createElement("div"); shell.className = "rkg-audio-shell";
    const cover = document.createElement("div"); cover.className = "rkg-audio-cover"; cover.textContent = "♫";
    const eyebrow = document.createElement("span"); eyebrow.className = "rkg-audio-eyebrow"; eyebrow.textContent = "NOW PLAYING";
    const title = document.createElement("h2"); title.textContent = item.file_name;
    const subtitle = document.createElement("p"); subtitle.textContent = "RK BlogSphere Audio";
    const audio = document.createElement("audio"); audio.src = item.media_url; audio.preload = "metadata";
    const progressRow = document.createElement("div"); progressRow.className = "rkg-audio-progress-row";
    const elapsed = document.createElement("span"); elapsed.textContent = "0:00";
    const seek = document.createElement("input"); seek.type = "range"; seek.min = "0"; seek.max = "1000"; seek.value = "0"; seek.setAttribute("aria-label", "Audio position");
    const duration = document.createElement("span"); duration.textContent = "0:00";
    progressRow.append(elapsed, seek, duration);
    const controls = document.createElement("div"); controls.className = "rkg-audio-controls";
    const prev = makeButton("|◀", () => moveAudioTrack(-1), "Previous track");
    const play = makeButton("▶", () => audio.paused ? audio.play().catch(()=>{}) : audio.pause(), "Play or pause", "rkg-audio-play");
    const next = makeButton("▶|", () => moveAudioTrack(1), "Next track");
    const mute = makeButton("🔊", () => { audio.muted = !audio.muted; mute.textContent = audio.muted ? "🔇" : "🔊"; }, "Mute or unmute");
    controls.append(prev, play, next, mute);
    const volumeRow = document.createElement("div"); volumeRow.className = "rkg-audio-volume";
    const volumeLabel = document.createElement("span"); volumeLabel.textContent = "VOLUME";
    const volume = document.createElement("input"); volume.type = "range"; volume.min = "0"; volume.max = "1"; volume.step = "0.01"; volume.value = "0.85"; volume.setAttribute("aria-label", "Audio volume");
    volumeRow.append(volumeLabel, volume);
    shell.append(cover, eyebrow, title, subtitle, audio, progressRow, controls, volumeRow);
    ui.stage.appendChild(shell); activeMedia = audio;
    audio.volume = .85;
    audio.addEventListener("loadedmetadata", () => { duration.textContent = formatTime(audio.duration); ui.viewerMeta.textContent = `${formatTime(audio.duration)} · ${formatSize(item.file_size)}`; });
    audio.addEventListener("timeupdate", () => { elapsed.textContent = formatTime(audio.currentTime); if (Number.isFinite(audio.duration) && audio.duration) seek.value = String(Math.round(audio.currentTime / audio.duration * 1000)); });
    audio.addEventListener("play", () => { play.textContent = "Ⅱ"; if (ui.audioDock) ui.audioDockToggle.textContent = "Ⅱ"; });
    audio.addEventListener("pause", () => { play.textContent = "▶"; if (ui.audioDock) ui.audioDockToggle.textContent = "▶"; });
    audio.addEventListener("ended", () => {
      if (audioRepeat) { audio.currentTime = 0; audio.play().catch(()=>{}); return; }
      moveAudioTrack(1);
    });
    seek.addEventListener("input", () => { if (Number.isFinite(audio.duration)) audio.currentTime = audio.duration * Number(seek.value) / 1000; });
    volume.addEventListener("input", () => { audio.volume = Number(volume.value); });
    addTool("Repeat", () => { audioRepeat = !audioRepeat; message(audioRepeat ? "Repeat one enabled." : "Repeat one disabled."); });
    addTool("Shuffle", () => { audioShuffle = !audioShuffle; message(audioShuffle ? "Shuffle enabled." : "Shuffle disabled."); });
    addSpeedControl(audio);
    addTool("Track Info", () => message(`${item.file_name} · ${formatSize(item.file_size)}`));
    ui.minimizeAudio.hidden = false;
    ui.audioDockTitle.textContent = item.file_name;
    // Native audio remains mounted while minimized so playback can continue.
    play.addEventListener("keydown", event => { if (event.key === "Enter") audio.paused ? audio.play().catch(()=>{}) : audio.pause(); });
  }

  function moveAudioTrack(direction) {
    const indexes = visibleItems.map((x,i)=>x.media_type === "audio" ? i : -1).filter(i=>i>=0);
    if (indexes.length < 2) return;
    const pos = indexes.indexOf(viewerIndex);
    const nextIndex = audioShuffle ? indexes[Math.floor(Math.random()*indexes.length)] : indexes[(pos + direction + indexes.length) % indexes.length];
    openViewer(nextIndex);
    const media = ui.stage.querySelector("audio"); if (media) media.play().catch(()=>{});
  }

  async function buildPdfViewer(item) {
    setSidebar(true);
    ui.playerSidebar.classList.add("rkg-pdf-sidebar");
    const label = document.createElement("div"); label.className = "rkg-sidebar-title"; label.textContent = "PAGES & BOOKMARKS";
    ui.playerSidebar.appendChild(label);
    const stage = document.createElement("div"); stage.className = "rkg-pdf-stage";
    const loading = document.createElement("div"); loading.className = "rkg-pdf-loading"; loading.textContent = "Opening PDF document…";
    stage.appendChild(loading); ui.stage.appendChild(stage);
    const addNote = () => {
      const note = prompt(`Add a private note for page ${pdfPageNumber}. Notes are stored in this browser, not written into the PDF.`);
      if (!note || !note.trim()) return;
      const key = `rkbs-pdf-notes:${item.id || item.media_url}`;
      try { const notes = JSON.parse(localStorage.getItem(key) || "[]"); notes.push({ page: pdfPageNumber, note: note.trim(), createdAt: new Date().toISOString() }); localStorage.setItem(key, JSON.stringify(notes)); message(`Note saved for page ${pdfPageNumber} in this browser.`); }
      catch (_) { message("Could not save this browser note."); }
    };
    const bookmarkKey = `rkbs-pdf-bookmarks:${item.id || item.media_url}`;
    const savedBookmarks = () => { try { return JSON.parse(localStorage.getItem(bookmarkKey) || "[]"); } catch (_) { return []; } };
    const renderBookmarks = () => {
      ui.playerSidebar.querySelectorAll(".rkg-pdf-bookmark").forEach(node => node.remove());
      savedBookmarks().forEach(pageNum => {
        const b = makeButton(`★ Page ${pageNum}`, () => { pdfPageNumber = pageNum; renderPdfPage(); }, `Go to bookmarked page ${pageNum}`, "rkg-pdf-bookmark");
        ui.playerSidebar.appendChild(b);
      });
    };
    addTool("− Zoom", () => { pdfZoom = Math.max(.4, pdfZoom - .15); renderPdfPage(); });
    addTool("＋ Zoom", () => { pdfZoom = Math.min(2.8, pdfZoom + .15); renderPdfPage(); });
    addTool("Fit Page", () => { pdfZoom = 1; renderPdfPage(true); });
    addTool("Fit Width", () => { pdfZoom = 1; renderPdfPage(true, true); });
    addTool("Rotate", () => { pdfRotation = (pdfRotation + 90) % 360; renderPdfPage(); });
    addTool("Bookmark", () => {
      const pages = savedBookmarks(); if (!pages.includes(pdfPageNumber)) pages.push(pdfPageNumber);
      localStorage.setItem(bookmarkKey, JSON.stringify(pages.sort((a,b)=>a-b))); renderBookmarks(); message(`Page ${pdfPageNumber} bookmarked.`);
    });
    addTool("Add Note", addNote);
    addTool("Search", async () => {
      const query = prompt("Find text in this PDF:"); if (!query) return;
      const wanted = query.toLowerCase(); message("Searching PDF text…");
      try {
        for (let n = 1; n <= pdfDocument.numPages; n++) {
          const page = await pdfDocument.getPage(n); const textContent = await page.getTextContent();
          if (textContent.items.some(part => String(part.str || "").toLowerCase().includes(wanted))) { pdfPageNumber = n; await renderPdfPage(); message(`Found “${query}” on page ${n}.`); return; }
        }
        message(`No text match found for “${query}”.`);
      } catch (error) { message("PDF text search unavailable for this file."); }
    });
    addTool("Open to Print", () => window.open(item.media_url, "_blank", "noopener,noreferrer"));
    addTool("Open Original", () => window.open(item.media_url, "_blank", "noopener,noreferrer"));

    if (!window.pdfjsLib) {
      loading.remove(); const frame = document.createElement("iframe"); frame.className = "rkg-pdf-fallback"; frame.src = `${item.media_url}#toolbar=1&navpanes=1&view=FitH`; frame.title = item.file_name; stage.appendChild(frame);
      ui.viewerMeta.textContent = `PDF · ${formatSize(item.file_size)} · browser viewer fallback`;
      addTool("Browser PDF", () => window.open(item.media_url, "_blank", "noopener,noreferrer"));
      return;
    }
    try {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      const task = window.pdfjsLib.getDocument({ url: item.media_url });
      pdfDocument = await task.promise; pdfCurrentItem = item; pdfPageNumber = 1; pdfZoom = 1; pdfRotation = 0;
      loading.remove();
      const pageLabel = document.createElement("div"); pageLabel.className = "rkg-pdf-page-label";
      const pagePrev = makeButton("‹", () => { pdfPageNumber = Math.max(1, pdfPageNumber - 1); renderPdfPage(); }, "Previous page");
      const pageNext = makeButton("›", () => { pdfPageNumber = Math.min(pdfDocument.numPages, pdfPageNumber + 1); renderPdfPage(); }, "Next page");
      const pageInput = document.createElement("input"); pageInput.type = "number"; pageInput.min = "1"; pageInput.max = String(pdfDocument.numPages); pageInput.value = "1"; pageInput.setAttribute("aria-label", "PDF page number");
      const pageTotal = document.createElement("span"); pageTotal.textContent = `/ ${pdfDocument.numPages}`;
      pageInput.addEventListener("change", () => { pdfPageNumber = Math.max(1, Math.min(pdfDocument.numPages, Number(pageInput.value) || 1)); renderPdfPage(); });
      pageLabel.append(pagePrev, pageInput, pageTotal, pageNext); stage.appendChild(pageLabel);
      const canvasWrap = document.createElement("div"); canvasWrap.className = "rkg-pdf-canvas-wrap";
      const canvas = document.createElement("canvas"); canvas.className = "rkg-pdf-canvas"; canvasWrap.appendChild(canvas); stage.appendChild(canvasWrap);
      ui.pdfCanvas = canvas; ui.pdfPageInput = pageInput;
      ui.viewerMeta.textContent = `PDF · ${pdfDocument.numPages} pages · ${formatSize(item.file_size)}`;
      // Compact page thumbnails; page buttons remain available for long documents too.
      const thumbList = document.createElement("div"); thumbList.className = "rkg-pdf-thumbs"; ui.playerSidebar.appendChild(thumbList);
      const loadedDocumentForThumbs = pdfDocument;
      const thumbLimit = Math.min(pdfDocument.numPages, 80);
      for (let n = 1; n <= thumbLimit; n++) {
        const pageButton = makeButton(`Page ${n}`, () => { pdfPageNumber = n; renderPdfPage(); }, `Open PDF page ${n}`, "rkg-pdf-thumb");
        thumbList.appendChild(pageButton);
      }
      renderBookmarks();
      await renderPdfPage(true);
      async function renderThumbs() {
        const buttons = Array.from(thumbList.children);
        for (let i = 0; i < buttons.length; i++) {
          if (pdfDocument !== loadedDocumentForThumbs) return;
          try {
            const page = await loadedDocumentForThumbs.getPage(i + 1); const viewport = page.getViewport({ scale: .13 });
            const c = document.createElement("canvas"); c.width = viewport.width; c.height = viewport.height;
            await page.render({ canvasContext: c.getContext("2d"), viewport }).promise;
            buttons[i].textContent = ""; buttons[i].appendChild(c);
            const small = document.createElement("small"); small.textContent = String(i + 1); buttons[i].appendChild(small);
          } catch (_) { /* keep page-number fallback */ }
        }
      }
      renderThumbs();
    } catch (error) {
      console.error("PDF viewer error:", error); loading.textContent = "PDF preview could not be rendered. Use Open Original or Download.";
      ui.viewerMeta.textContent = `PDF · ${formatSize(item.file_size)} · preview unavailable`;
      const frame = document.createElement("iframe"); frame.className = "rkg-pdf-fallback"; frame.src = item.media_url; frame.title = item.file_name; stage.appendChild(frame);
    }
  }

  async function renderPdfPage(fitPage = false, fitWidth = false) {
    if (!pdfDocument || !ui.pdfCanvas) return;
    const token = ++pdfRenderToken;
    try {
      const page = await pdfDocument.getPage(pdfPageNumber);
      let scale = pdfZoom;
      const base = page.getViewport({ scale: 1, rotation: pdfRotation });
      if (fitPage || fitWidth) {
        const width = Math.max(300, ui.stage.clientWidth - 50);
        const height = Math.max(300, ui.stage.clientHeight - 90);
        scale = fitWidth ? width / base.width : Math.min(width / base.width, height / base.height);
        scale = Math.max(.35, Math.min(2.4, scale)); pdfZoom = scale;
      }
      const viewport = page.getViewport({ scale, rotation: pdfRotation });
      const canvas = ui.pdfCanvas, context = canvas.getContext("2d");
      const outputScale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(viewport.width * outputScale); canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${viewport.width}px`; canvas.style.height = `${viewport.height}px`;
      const transform = outputScale !== 1 ? [outputScale,0,0,outputScale,0,0] : null;
      await page.render({ canvasContext: context, viewport, transform }).promise;
      if (token !== pdfRenderToken) return;
      if (ui.pdfPageInput) ui.pdfPageInput.value = String(pdfPageNumber);
      ui.viewerMeta.textContent = `Page ${pdfPageNumber} of ${pdfDocument.numPages} · ${Math.round(scale * 100)}%`;
      ui.playerSidebar.querySelectorAll(".rkg-pdf-thumb").forEach((button, i) => button.classList.toggle("is-active", i + 1 === pdfPageNumber));
    } catch (error) { if (token === pdfRenderToken) message("Could not render this PDF page."); }
  }

  async function openViewer(index, fromSlideshow = false) {
    if (index < 0 || index >= visibleItems.length) return;
    if (!fromSlideshow) stopSlideshow();
    if (activeMedia && typeof activeMedia.pause === "function") { try { activeMedia.pause(); } catch (_) {} }
    viewerIndex = index; activeMedia = null; pdfDocument = null; pdfCurrentItem = null; pdfRenderToken++;
    const item = visibleItems[index];
    ui.viewerTitle.textContent = item.file_name;
    ui.viewerMeta.textContent = `${item.media_type.toUpperCase()} · ${formatSize(item.file_size)}`;
    ui.stage.replaceChildren(); ui.tools.replaceChildren(); setSidebar(false);
    ui.minimizeAudio.hidden = true; ui.audioDock.hidden = true;
    updateFavoriteButton(); updateNavButtons();
    ui.viewer.hidden = false; document.body.classList.add("rkg-viewer-open");
    if (item.media_type === "image") buildPhotoViewer(item);
    else if (item.media_type === "video") buildVideoViewer(item);
    else if (item.media_type === "audio") buildAudioViewer(item);
    else if (item.media_type === "pdf") await buildPdfViewer(item);
    else {
      const empty = document.createElement("div"); empty.className = "rkg-unsupported-file";
      empty.textContent = "This file type cannot be previewed in the browser. Use Download to open it."; ui.stage.appendChild(empty);
      addTool("Open file", () => window.open(item.media_url, "_blank", "noopener,noreferrer"));
    }
    updateNavButtons();
  }

  function closeViewer(stopAudio = true) {
    stopSlideshow();
    if (stopAudio) { const audio = ui.stage.querySelector("audio"); if (audio) audio.pause(); ui.audioDock.hidden = true; }
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    ui.viewer.hidden = true; ui.stage.replaceChildren(); ui.tools.replaceChildren(); setSidebar(false);
    viewerIndex = -1; activeMedia = null; pdfDocument = null; pdfCurrentItem = null; pdfRenderToken++;
    ui.minimizeAudio.hidden = true; document.body.classList.remove("rkg-viewer-open");
  }

  function minimizeAudioViewer() {
    const audio = ui.stage.querySelector("audio"); if (!audio) return;
    ui.audioDockTitle.textContent = currentItem()?.file_name || "Now Playing";
    ui.audioDockToggle.textContent = audio.paused ? "▶" : "Ⅱ";
    ui.audioDock.hidden = false;
    ui.viewer.hidden = true; document.body.classList.remove("rkg-viewer-open");
  }

  async function downloadMedia(item) {
    message("Preparing download...");
    try {
      let result;
      if (item.storage_path) result = await db.storage.from(item.bucket_id || BUCKET).download(item.storage_path);
      if (result?.error || !result?.data) {
        const response = await fetch(item.media_url);
        if (!response.ok) throw result?.error || new Error(`Download failed (${response.status})`);
        result = { data: await response.blob() };
      }
      const objectURL = URL.createObjectURL(result.data);
      const link = document.createElement("a"); link.href = objectURL; link.download = safeFileName(item.file_name);
      document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectURL), 2000);
      message("Download started.");
    } catch (error) { console.error("Gallery download failed:", error); message("Download failed: " + (error.message || "Please try again.")); }
  }
  async function deleteMedia(item) {
    if (!UPLOAD_ROLES.has(currentRole)) return;
    if (!confirm(`Permanently delete “${item.file_name}” from the Gallery?`)) return;
    message("Deleting media...");
    try {
      if (item.storage_path) {
        const removed = await db.storage.from(item.bucket_id || BUCKET).remove([item.storage_path]);
        if (removed.error) throw removed.error;
      }
      if (item.id && !String(item.id).startsWith("storage-only-") && !String(item.id).includes("-legacy")) {
        const deleted = await db.from("gallery_images").delete().eq("id", item.id);
        if (deleted.error) throw deleted.error;
      }
      message("Media deleted."); await loadMedia();
    } catch (error) { console.error("Gallery delete failed:", error); message("Delete failed: " + error.message); }
  }

  async function uploadMedia() {
    const files = Array.from(ui.files.files || []);
    if (!files.length) { message("Select one or more image, video, audio or PDF files."); return; }
    if (!currentUser || !UPLOAD_ROLES.has(currentRole)) { message("Only the Super Admin can upload Gallery media."); return; }
    const invalid = files.find(file => !ALLOWED_TYPES.has(inferredMime(file)) || file.size > MAX_FILE_BYTES || file.size === 0);
    if (invalid) { message(`Unsupported file or file over 50 MB: ${invalid.name}`); return; }
    ui.upload.disabled = true; ui.files.disabled = true;
    let completed = 0;
    try {
      for (const file of files) {
        const mime = inferredMime(file);
        const extension = safeFileName(file.name).split(".").pop().toLowerCase() || "bin";
        const unique = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
        const targetFolderId = foldersAvailable && activeFolderId !== "__all__" ? activeFolderId : null;
        const path = `${currentUser.id}/${targetFolderId ? `${targetFolderId}/` : ""}${unique}.${extension}`;
        message(`Uploading ${completed + 1} of ${files.length}: ${file.name}`);
        const upload = await db.storage.from(BUCKET).upload(path, file, { cacheControl: "3600", upsert: false, contentType: mime });
        if (upload.error) throw upload.error;
        const recordData = {
          file_name: safeFileName(file.name), storage_path: path, image_url: `private://${path}`,
          mime_type: mime, file_size: file.size, uploaded_by: currentUser.id
        };
        if (foldersAvailable) recordData.folder_id = targetFolderId;
        const record = await db.from("gallery_images").insert(recordData);
        if (record.error) {
          await db.storage.from(BUCKET).remove([path]);
          throw record.error;
        }
        completed += 1;
      }
      ui.files.value = ""; message(`${completed} media file(s) uploaded successfully.`); await loadMedia();
    } catch (error) {
      console.error("Gallery upload failed:", error);
      message("Upload failed: " + (error.message || "Check the Gallery SQL migration and storage permissions."));
      await loadMedia();
    } finally { ui.upload.disabled = false; ui.files.disabled = false; }
  }

  async function init() {
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
      message("Supabase is not configured. Check config.js.");
      ui.grid.appendChild(emptyState("Gallery is not connected", "Check the Supabase project URL and public key.")); return;
    }
    db = window.RK_SUPABASE_CLIENT || window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    window.RK_SUPABASE_CLIENT = db;
    try {
      await readUser();
      if (!currentUser) { location.href = "auth.html?mode=login&returnTo=gallery.html"; return; }
      if (!UPLOAD_ROLES.has(currentRole)) {
        ui.total.textContent = "—";
        ui.grid.replaceChildren(emptyState("Super Admin access required", "Only the Super Admin can open this private Gallery page."));
        message("Access denied. Super Admin permission is required.");
        ui.refresh.disabled = true; return;
      }
      await loadMedia();
    } catch (error) {
      console.error("Gallery initialization failed:", error);
      message("Could not initialize Gallery: " + (error.message || "Please refresh."));
    }
  }

  ui.refresh.addEventListener("click", loadMedia);
  ui.upload.addEventListener("click", uploadMedia);
  ui.createFolder?.addEventListener("click", createFolder);
  ui.folderName?.addEventListener("keydown", event => { if (event.key === "Enter") createFolder(); });
  ui.closeViewer.addEventListener("click", closeViewer);
  ui.previous.addEventListener("click", () => openViewer(viewerIndex - 1));
  ui.next.addEventListener("click", () => openViewer(viewerIndex + 1));
  ui.viewerDownload.addEventListener("click", () => { if (visibleItems[viewerIndex]) downloadMedia(visibleItems[viewerIndex]); });
  ui.viewerShare?.addEventListener("click", shareCurrent);
  ui.favorite?.addEventListener("click", toggleFavorite);
  ui.minimizeAudio?.addEventListener("click", minimizeAudioViewer);
  ui.audioDockToggle?.addEventListener("click", () => { const audio = ui.stage.querySelector("audio"); if (!audio) return; audio.paused ? audio.play().catch(()=>{}) : audio.pause(); ui.audioDockToggle.textContent = audio.paused ? "Ⅱ" : "▶"; });
  ui.audioDockOpen?.addEventListener("click", () => { ui.viewer.hidden = false; ui.audioDock.hidden = true; document.body.classList.add("rkg-viewer-open"); });
  ui.audioDockClose?.addEventListener("click", () => closeViewer(true));
  ui.fullscreen?.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (ui.viewerPanel?.requestFullscreen) await ui.viewerPanel.requestFullscreen();
    } catch (error) { message("Full-screen mode is not available in this browser."); }
  });
  ui.viewer.addEventListener("click", event => { if (event.target === ui.viewer) closeViewer(); });
  document.addEventListener("keydown", event => {
    if (ui.viewer.hidden) return;
    if (event.key === "Escape") closeViewer();
    if (event.key === "ArrowLeft" && viewerIndex > 0) openViewer(viewerIndex - 1);
    if (event.key === "ArrowRight" && viewerIndex < visibleItems.length - 1) openViewer(viewerIndex + 1);
  });
  init();
})();
