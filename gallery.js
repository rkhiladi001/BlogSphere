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
    viewerTitle: $("rkg-viewer-title"), closeViewer: $("rkg-close-viewer"),
    previous: $("rkg-previous"), next: $("rkg-next"), viewerDownload: $("rkg-viewer-download"),
    tools: $("rkg-media-tools"), fullscreen: $("rkg-fullscreen"), viewerPanel: document.querySelector(".rkg-viewer-panel"),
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

  function addTool(label, action, title = label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "rkg-media-tool";
    button.textContent = label;
    button.title = title;
    button.addEventListener("click", action);
    ui.tools.appendChild(button);
    return button;
  }

  function addSpeedControl(media) {
    const label = document.createElement("label");
    label.className = "rkg-speed-control";
    label.textContent = "Speed";
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Playback speed");
    [0.5, 0.75, 1, 1.25, 1.5, 2].forEach(speed => {
      const option = document.createElement("option");
      option.value = String(speed);
      option.textContent = `${speed}×`;
      if (speed === 1) option.selected = true;
      select.appendChild(option);
    });
    select.addEventListener("change", () => { media.playbackRate = Number(select.value); });
    label.appendChild(select);
    ui.tools.appendChild(label);
  }

  function buildMediaTools(item, media) {
    ui.tools.replaceChildren();
    if (item.media_type === "image") {
      let zoom = 1;
      let rotation = 0;
      const apply = () => { media.style.transform = `scale(${zoom}) rotate(${rotation}deg)`; };
      addTool("−", () => { zoom = Math.max(.25, zoom - .2); apply(); }, "Zoom out");
      addTool("+", () => { zoom = Math.min(5, zoom + .2); apply(); }, "Zoom in");
      addTool("Reset", () => { zoom = 1; rotation = 0; apply(); }, "Reset image view");
      addTool("Rotate ↶", () => { rotation -= 90; apply(); }, "Rotate left");
      addTool("Rotate ↷", () => { rotation += 90; apply(); }, "Rotate right");
    } else if (item.media_type === "video") {
      addTool("Play / Pause", () => media.paused ? media.play().catch(() => {}) : media.pause());
      addTool("Mute / Unmute", () => { media.muted = !media.muted; });
      addTool("−10 sec", () => { media.currentTime = Math.max(0, media.currentTime - 10); });
      addTool("+10 sec", () => { media.currentTime = Math.min(media.duration || Infinity, media.currentTime + 10); });
      addSpeedControl(media);
    } else if (item.media_type === "audio") {
      addTool("Play / Pause", () => media.paused ? media.play().catch(() => {}) : media.pause());
      addTool("−10 sec", () => { media.currentTime = Math.max(0, media.currentTime - 10); });
      addTool("+10 sec", () => { media.currentTime = Math.min(media.duration || Infinity, media.currentTime + 10); });
      addTool("Mute / Unmute", () => { media.muted = !media.muted; });
      addSpeedControl(media);
    } else if (item.media_type === "pdf") {
      let zoom = 1;
      const apply = () => {
        media.style.transform = `scale(${zoom})`;
        media.style.transformOrigin = "top center";
        media.style.width = `${100 / zoom}%`;
      };
      addTool("−", () => { zoom = Math.max(.6, zoom - .1); apply(); }, "Zoom out PDF");
      addTool("+", () => { zoom = Math.min(2, zoom + .1); apply(); }, "Zoom in PDF");
      addTool("Fit", () => { zoom = 1; apply(); }, "Fit PDF to viewer");
      addTool("Open PDF", () => window.open(item.media_url, "_blank", "noopener,noreferrer"));
    } else {
      addTool("Open file", () => window.open(item.media_url, "_blank", "noopener,noreferrer"));
    }
  }

  function openViewer(index) {
    if (index < 0 || index >= visibleItems.length) return;
    viewerIndex = index;
    const item = visibleItems[index];
    ui.viewerTitle.textContent = item.file_name;
    ui.stage.replaceChildren();
    ui.tools.replaceChildren();
    let media;
    if (item.media_type === "image") {
      media = document.createElement("img");
      media.src = item.media_url;
      media.alt = item.file_name;
      media.draggable = false;
    } else if (item.media_type === "video") {
      media = document.createElement("video");
      media.src = item.media_url;
      media.controls = true;
      media.playsInline = true;
      media.preload = "metadata";
    } else if (item.media_type === "audio") {
      media = document.createElement("audio");
      media.src = item.media_url;
      media.controls = true;
      media.preload = "metadata";
    } else if (item.media_type === "pdf") {
      media = document.createElement("iframe");
      media.src = `${item.media_url}#toolbar=1&navpanes=0&view=FitH`;
      media.title = item.file_name;
      media.setAttribute("allowfullscreen", "true");
    } else {
      media = document.createElement("div");
      media.className = "rkg-unsupported-file";
      media.textContent = "This file type cannot be previewed in the browser. Use Download to open it.";
    }
    media.classList.add("rkg-viewer-media");
    ui.stage.appendChild(media);
    buildMediaTools(item, media);
    ui.previous.disabled = index === 0;
    ui.next.disabled = index === visibleItems.length - 1;
    ui.viewer.hidden = false;
    document.body.classList.add("rkg-viewer-open");
  }

  function closeViewer() {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    ui.viewer.hidden = true;
    ui.stage.replaceChildren();
    ui.tools.replaceChildren();
    viewerIndex = -1;
    document.body.classList.remove("rkg-viewer-open");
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
