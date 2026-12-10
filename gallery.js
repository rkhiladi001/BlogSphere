/* RK BlogSphere Gallery — Phase 1: upload, folders, search, filters and legacy compatibility. */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const cfg = window.BLOGSPHERE_CONFIG || {};
  const BUCKET = "gallery-media";
  const LEGACY_BUCKET = "gallery-images";
  const MAX_BYTES = 50 * 1024 * 1024;
  const MAX_BATCH_FILES = 30;
  const PAGE_SIZE = 100;
  const ROLE_CAN_MANAGE = new Set(["editor", "admin", "super_admin"]);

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
    panel:$("rkg-upload-panel"), files:$("rkg-files"), upload:$("rkg-upload"), uploadFolder:$("rkg-upload-folder"),
    uploadTitle:$("rkg-upload-title"), progress:$("rkg-upload-progress"), progressBar:$("rkg-progress-bar"),
    dropzone:$("rkg-dropzone"), folderPanel:$("rkg-folder-panel"), folderName:$("rkg-folder-name"),
    folderSection:$("rkg-folder-section"), folderParent:$("rkg-folder-parent"), createFolder:$("rkg-create-folder"),
    folderList:$("rkg-folder-list"), folderFilter:$("rkg-folder-filter"), search:$("rkg-search"),
    sort:$("rkg-sort"), countLabel:$("rkg-count-label"), loadMore:$("rkg-load-more"),
    viewer:$("rkg-viewer"), viewerTitle:$("rkg-viewer-title"), viewerDescription:$("rkg-viewer-description"),
    viewerStage:$("rkg-viewer-stage"), viewerMeta:$("rkg-viewer-meta"), viewerClose:$("rkg-viewer-close"),
    viewerDownload:$("rkg-viewer-download")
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
  let viewerImageScale = 1;
  let viewerImageRotation = 0;
  let totalRows = 0;
  let nextOffset = 0;
  let loadingItems = false;
  let previewObserver = null;
  const signedUrlCache = new Map();

  const setMessage = (text) => { if (ui.message) ui.message.textContent = text; };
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
      role = String(result.data?.role || "reader").toLowerCase();
    }
    const canManage = ROLE_CAN_MANAGE.has(role);
    ui.panel.hidden = !canManage;
    ui.folderPanel.hidden = !canManage;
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
      const kindMatch = activeKind === "all" || item.media_kind === activeKind;
      const folderMatch = isInFolderTree(item.folder_id, folderId);
      const haystack = [item.title, item.file_name, item.description, folderPath(item.folder_id), item.media_kind]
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
    const bucket = item.storage_bucket || LEGACY_BUCKET;
    const cacheKey = `${bucket}:${item.storage_path}`;
    const cached = signedUrlCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.promise;
    const promise = db.storage.from(bucket).createSignedUrl(item.storage_path, 3600).then(({ data, error }) => {
      if (error || !data?.signedUrl) throw error || new Error("Could not create a secure media URL.");
      return data.signedUrl;
    }).catch((error) => { signedUrlCache.delete(cacheKey); throw error; });
    // Refresh signed URLs before Supabase's one-hour expiry.
    signedUrlCache.set(cacheKey, { promise, expiresAt: Date.now() + 50 * 60 * 1000 });
    return promise;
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
        img.addEventListener("error", () => { img.remove(); }, { once: true });
        placeholder.remove();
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

  function makeCard(item) {
    const card = document.createElement("article");
    card.className = "rkg-media-card";
    const preview = document.createElement("div");
    preview.className = "rkg-media-preview";
    if (item.media_kind === "image") attachLazyImagePreview(preview, item);
    else {
      const icon = document.createElement("span");
      icon.className = "rkg-media-icon";
      icon.textContent = kindIcon(item.media_kind);
      preview.append(icon);
    }
    const badge = document.createElement("span");
    badge.className = "rkg-kind-badge";
    badge.textContent = kindLabel(item.media_kind);
    preview.append(badge);

    const info = document.createElement("div");
    info.className = "rkg-media-info";
    const heading = document.createElement("h3");
    heading.textContent = item.title || item.file_name;
    heading.title = heading.textContent;
    const detail = document.createElement("p");
    detail.textContent = `${folderPath(item.folder_id) || "Unsorted"} · ${bytesText(item.file_size)}`;
    info.append(heading, detail);

    const actions = document.createElement("div");
    actions.className = "rkg-media-actions";
    const add = (label, cls, fn) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `rkg-card-action ${cls || ""}`;
      button.textContent = label;
      button.addEventListener("click", fn);
      actions.append(button);
    };
    add("View", "primary", () => openViewer(item));
    add("Share", "", () => shareItem(item));
    if (item.is_public) add("Stop Share", "danger", () => stopShare(item));
    add("Download", "", () => downloadItem(item));
    if (ROLE_CAN_MANAGE.has(role)) add("Delete", "danger", () => deleteItem(item));
    card.append(preview, info, actions);

    if (ROLE_CAN_MANAGE.has(role)) {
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
    ui.grid.replaceChildren();
    ui.total.textContent = String(totalRows || items.length);
    ui.countLabel.textContent = `Showing ${visible.length} loaded · ${items.length} loaded of ${totalRows} total`;
    if (!visible.length) {
      ui.grid.append(emptyState("No content found", "Upload media or change the section, folder or search filter."));
    } else {
      visible.forEach((item) => ui.grid.append(makeCard(item)));
    }
    if (ui.loadMore) ui.loadMore.hidden = nextOffset >= totalRows || loadingItems;
    renderFolders();
  }

  async function loadItems(reset = true) {
    if (loadingItems) return;
    loadingItems = true;
    if (ui.refresh) ui.refresh.disabled = true;
    if (ui.loadMore) ui.loadMore.disabled = true;
    setMessage(reset ? "Loading Gallery content..." : "Loading more content...");
    try {
      if (!user) {
        items = [];
        totalRows = 0;
        nextOffset = 0;
        ui.grid.replaceChildren(emptyState("Sign in to access Gallery", "Sign in to view, organize and share your Gallery content."));
        ui.total.textContent = "—";
        setMessage("Please sign in to access Gallery.");
        return;
      }
      if (reset) {
        items = [];
        totalRows = 0;
        nextOffset = 0;
      }
      const from = nextOffset;
      const to = from + PAGE_SIZE - 1;
      const { data, error, count } = await db
        .from("gallery_items")
        .select("id,title,description,file_name,storage_bucket,storage_path,mime_type,file_size,media_kind,folder_id,uploaded_by,is_public,share_token,created_at", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(from, to);
      if (error) throw error;
      const rows = data || [];
      totalRows = Number.isFinite(count) ? count : (reset ? rows.length : totalRows);
      const existing = new Set(items.map((item) => item.id));
      rows.forEach((item) => { if (!existing.has(item.id)) items.push(item); });
      nextOffset = from + rows.length;
      render();
      setMessage(items.length ? "Gallery content is ready. Use search, filters and folders to browse." : "No Gallery content has been uploaded yet.");
    } catch (error) {
      console.error("Gallery load failed", error);
      if (reset) items = [];
      render();
      const hint = error.code === "PGRST205" || /schema cache|gallery_items/i.test(error.message || "")
        ? "Run the Gallery Phase 1 SQL setup, then refresh."
        : "Check Gallery table access and Storage policies.";
      setMessage(`Gallery load failed: ${error.message || hint}`);
    } finally {
      loadingItems = false;
      if (ui.refresh) ui.refresh.disabled = false;
      if (ui.loadMore) {
        ui.loadMore.disabled = false;
        ui.loadMore.hidden = nextOffset >= totalRows;
      }
    }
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
      ["Format", item.mime_type || item.media_kind || "—"]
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
    ui.viewerStage.querySelectorAll("video,audio").forEach((media) => {
      try { media.pause(); media.removeAttribute("src"); media.load?.(); } catch (_) { /* ignored */ }
    });
    ui.viewerStage.replaceChildren();
    ui.viewerDetails?.replaceChildren();
    ui.viewer.hidden = true;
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
    setMessage("Preparing viewer...");
    try {
      const url = await signedUrl(item);
      // Stop any media that may still be playing when moving between items.
      ui.viewerStage.querySelectorAll("video,audio").forEach((media) => {
        try { media.pause(); media.removeAttribute("src"); media.load?.(); } catch (_) { /* ignored */ }
      });
      activeViewerItem = item;
      activeViewerUrl = url;
      activeViewerIndex = explicitIndex >= 0 ? explicitIndex : list.findIndex((entry) => entry.id === item.id);
      viewerImageScale = 1;
      viewerImageRotation = 0;
      ui.viewerTitle.textContent = item.title || item.file_name;
      ui.viewerDescription.textContent = item.description || "";
      ui.viewerMeta.textContent = `${kindLabel(item.media_kind)} · ${bytesText(item.file_size)} · ${Math.max(0, activeViewerIndex + 1)} of ${list.length}`;
      ui.viewerStage.replaceChildren();
      ui.viewerSpeed.value = "1";
      setViewerControl("navigation", list.length > 1);
      setViewerControl("image", item.media_kind === "image");
      setViewerControl("playback", item.media_kind === "video" || item.media_kind === "audio");
      setViewerControl("pdf", item.media_kind === "pdf");
      let element;
      if (item.media_kind === "image") {
        element = document.createElement("img");
        element.src = url; element.alt = item.title || item.file_name;
        element.dataset.rkgViewerImage = "true";
        element.decoding = "async";
        element.addEventListener("dblclick", () => {
          viewerImageScale = viewerImageScale > 1 ? 1 : 2;
          updateViewerImageTransform();
        });
      } else if (item.media_kind === "video") {
        element = document.createElement("video"); element.src = url; element.controls = true; element.playsInline = true; element.preload = "metadata";
      } else if (item.media_kind === "audio") {
        const wrapper = document.createElement("div"); wrapper.className = "rkg-audio-viewer-card";
        const icon = document.createElement("div"); icon.className = "rkg-audio-viewer-art"; icon.textContent = "♫";
        const name = document.createElement("strong"); name.textContent = item.title || item.file_name;
        element = document.createElement("audio"); element.src = url; element.controls = true; element.preload = "metadata";
        wrapper.append(icon, name, element);
        ui.viewerStage.append(wrapper);
      } else {
        element = document.createElement("iframe");
        element.src = `${url}#toolbar=1&navpanes=1&view=FitH`;
        element.title = item.title || "PDF viewer"; element.loading = "lazy";
        element.setAttribute("allow", "fullscreen");
      }
      if (item.media_kind !== "audio") ui.viewerStage.append(element);
      renderViewerDetails(item);
      ui.viewer.hidden = false;
      document.body.style.overflow = "hidden";
      setMessage("Opened in RK BlogSphere viewer.");
    } catch (error) {
      setMessage(`Viewer error: ${error.message || "Could not open this item."}`);
    }
  }

  function setViewerPlaybackRate(rate) {
    const media = ui.viewerStage?.querySelector("video,audio");
    if (media) media.playbackRate = Number(rate) || 1;
  }

  async function toggleViewerFullscreen() {
    const target = ui.viewerStage;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (target?.requestFullscreen) await target.requestFullscreen();
      else setMessage("Fullscreen is not supported by this browser.");
    } catch (error) { setMessage(`Fullscreen unavailable: ${error.message || "Browser restriction."}`); }
  }

  async function downloadItem(item) {
    try {
      setMessage("Preparing download...");
      const { data, error } = await db.storage.from(item.storage_bucket || LEGACY_BUCKET).download(item.storage_path);
      if (error) throw error;
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url; link.download = fileNameSafe(item.file_name);
      document.body.append(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      setMessage("Download started.");
    } catch (error) {
      setMessage(`Download failed: ${error.message || "Please try again."}`);
    }
  }

  async function shareItem(item) {
    try {
      let token = item.share_token;
      if (!item.is_public || !token) {
        token = window.crypto?.randomUUID?.();
        if (!token) throw new Error("Secure share link could not be generated on this browser.");
        const { error } = await db.from("gallery_items").update({ is_public: true, share_token: token }).eq("id", item.id);
        if (error) throw error;
        item.is_public = true; item.share_token = token;
      }
      const url = new URL(`gallery-view.html?share=${encodeURIComponent(token)}`, location.href).href;
      if (navigator.share) {
        try { await navigator.share({ title: item.title || item.file_name, text: "Shared from RK BlogSphere Gallery", url }); setMessage("Share link opened."); return; }
        catch (error) { if (error.name === "AbortError") return; }
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setMessage("Public share link copied. Anyone with the link can view this item.");
      } else {
        window.prompt("Copy this Gallery share link:", url);
        setMessage("Share link is ready.");
      }
      render();
    } catch (error) {
      setMessage(`Share link failed: ${error.message || "Please try again."}`);
    }
  }

  async function stopShare(item) {
    if (!window.confirm(`Disable the public share link for “${item.title || item.file_name}”?`)) return;
    try {
      const { error } = await db.from("gallery_items").update({ is_public: false, share_token: null }).eq("id", item.id);
      if (error) throw error;
      item.is_public = false; item.share_token = null;
      render(); setMessage("Public share link disabled.");
    } catch (error) {
      setMessage(`Could not disable share link: ${error.message || "Please try again."}`);
    }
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
    if (!window.confirm(`Delete “${item.title || item.file_name}” from the Gallery?`)) return;
    try {
      if ((item.storage_bucket || BUCKET) === LEGACY_BUCKET) {
        // Remove the source legacy metadata too; otherwise the next compatibility
        // migration would re-import the deleted image into gallery_items.
        const { error: legacyRowError } = await db.from("gallery_images").delete().eq("storage_path", item.storage_path);
        if (legacyRowError) throw legacyRowError;
      }
      const { error: rowError } = await db.from("gallery_items").delete().eq("id", item.id);
      if (rowError) throw rowError;
      const { error: fileError } = await db.storage.from(item.storage_bucket || BUCKET).remove([item.storage_path]);
      if (fileError) console.warn("Gallery record deleted but storage cleanup failed", fileError);
      items = items.filter((entry) => entry.id !== item.id);
      totalRows = Math.max(0, totalRows - 1);
      render();
      setMessage("Gallery item deleted.");
    } catch (error) {
      setMessage(`Delete failed: ${error.message || "Please try again."}`);
    }
  }

  async function uploadFiles() {
    const selected = Array.from(ui.files.files || []);
    if (!selected.length) { setMessage("Select or drop image, video, audio or PDF files first."); return; }
    if (!user || !ROLE_CAN_MANAGE.has(role)) { setMessage("Only Editors, Admins and Super Admins can upload Gallery content."); return; }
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
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
      setMessage("Supabase is not configured. Check config.js.");
      ui.grid.append(emptyState("Gallery is not connected", "Check Supabase URL and public key."));
      return;
    }
    db = typeof window.getRKSupabaseClient === "function"
      ? window.getRKSupabaseClient()
      : (window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY));
    if ("IntersectionObserver" in window) {
      previewObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          previewObserver.unobserve(entry.target);
          entry.target._rkgLoadPreview?.();
        });
      }, { rootMargin: "180px" });
    }
    try {
      await readUser();
      if (!user) { requireLogin(); return; }
      await Promise.all([loadFolders(), loadItems(true)]);
    } catch (error) {
      console.error("Gallery initialization failed", error);
      setMessage(`Could not initialize Gallery: ${error.message || "Please refresh."}`);
    }
  }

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
  ui.imageZoomIn?.addEventListener("click", () => { viewerImageScale = Math.min(4, viewerImageScale + 0.25); updateViewerImageTransform(); });
  ui.imageZoomOut?.addEventListener("click", () => { viewerImageScale = Math.max(0.5, viewerImageScale - 0.25); updateViewerImageTransform(); });
  ui.imageRotate?.addEventListener("click", () => { viewerImageRotation = (viewerImageRotation + 90) % 360; updateViewerImageTransform(); });
  ui.imageReset?.addEventListener("click", () => { viewerImageScale = 1; viewerImageRotation = 0; updateViewerImageTransform(); });
  ui.viewerSpeed?.addEventListener("change", () => setViewerPlaybackRate(ui.viewerSpeed.value));
  ui.viewerFullscreen?.addEventListener("click", toggleViewerFullscreen);
  ui.pdfOpen?.addEventListener("click", () => { if (activeViewerUrl) window.open(activeViewerUrl, "_blank", "noopener,noreferrer"); });
  setupDropzone();
  init();
})();
