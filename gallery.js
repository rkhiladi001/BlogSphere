/* RK BlogSphere - independent image-only gallery. No posts/articles are queried here. */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const cfg = window.BLOGSPHERE_CONFIG || {};
  const BUCKET = "gallery-images";
  const MAX_FILE_BYTES = 8 * 1024 * 1024;
  const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
  const UPLOAD_ROLES = new Set(["super_admin"]);

  const ui = {
    total: $("rkg-total-count"), message: $("rkg-message"), grid: $("rkg-grid"),
    refresh: $("rkg-refresh"), panel: $("rkg-upload-panel"), files: $("rkg-files"),
    upload: $("rkg-upload")
  };
  let db = null;
  let currentUser = null;
  let currentRole = "guest";
  let images = [];

  function message(text) { ui.message.textContent = text; }

  function emptyState(title, detail) {
    const wrap = document.createElement("div");
    wrap.className = "rkg-empty";
    const heading = document.createElement("strong");
    heading.textContent = title;
    const note = document.createElement("p");
    note.textContent = detail;
    wrap.append(heading, note);
    return wrap;
  }

  function safeFileName(name) {
    const base = String(name || "image").split(/[\\/]/).pop();
    return base.replace(/[^a-z0-9._-]/gi, "_").slice(-100) || "image";
  }

  async function readUser() {
    const auth = await db.auth.getUser();
    currentUser = auth.data?.user || null;
    currentRole = "guest";
    if (currentUser) {
      const result = await db.from("profiles").select("role").eq("id", currentUser.id).maybeSingle();
      if (!result.error) currentRole = String(result.data?.role || "reader").toLowerCase();
    }
    ui.panel.hidden = currentRole !== "super_admin";
    if (currentRole !== "super_admin") {
      document.body.innerHTML = `<main style="max-width:680px;margin:12vh auto;padding:28px;text-align:center;font-family:system-ui"><h1>Access restricted</h1><p>Gallery management is available only to Super Admin.</p><a href="index.html">Return to Home</a></main>`;
      return false;
    }
    return true;
  }

  function render() {
    ui.grid.replaceChildren();
    ui.total.textContent = String(images.length);
    if (!images.length) {
      ui.grid.appendChild(emptyState("No images uploaded yet", "New gallery images will appear here."));
      return;
    }

    images.forEach(item => {
      const card = document.createElement("article");
      card.className = "rkg-image-card";
      const frame = document.createElement("div");
      frame.className = "rkg-image-frame";
      const image = document.createElement("img");
      image.src = item.image_url;
      image.alt = "RK BlogSphere gallery image";
      image.loading = "lazy";
      image.decoding = "async";
      image.addEventListener("error", () => card.remove(), { once: true });
      frame.appendChild(image);

      const actions = document.createElement("div");
      actions.className = "rkg-image-card-actions";
      const download = document.createElement("button");
      download.type = "button";
      download.className = "rkg-download";
      download.textContent = currentUser ? "⬇ Download Image" : "🔒 Sign In to Download";
      download.addEventListener("click", () => downloadImage(item));
      actions.appendChild(download);

      card.append(frame, actions);
      ui.grid.appendChild(card);
    });
  }

  async function loadImages() {
    ui.refresh.disabled = true;
    message("Loading gallery images...");
    try {
      const auth = await db.auth.getUser();
      currentUser = auth.data?.user || null;
      if (!currentUser) {
        images = [];
        ui.total.textContent = "—";
        ui.grid.replaceChildren(emptyState("Sign in to access the Gallery", "Gallery is an independent image library. Sign in to view and download its images."));
        message("Please sign in with a Super Admin account to view and download Gallery images.");
        return;
      }

      const result = await db.from("gallery_images")
        .select("id,file_name,storage_path,image_url,mime_type,file_size,created_at")
        .order("created_at", { ascending: false });
      if (result.error) throw result.error;

      const rows = (result.data || []).filter(item => item.storage_path);
      images = (await Promise.all(rows.map(async item => {
        const signed = await db.storage.from(BUCKET).createSignedUrl(item.storage_path, 3600);
        if (signed.error || !signed.data?.signedUrl) {
          console.warn("Gallery image preview unavailable:", item.storage_path, signed.error);
          return null;
        }
        return { ...item, image_url: signed.data.signedUrl };
      }))).filter(Boolean);

      render();
      message(images.length ? "Gallery images ready. Access and downloads are restricted to Super Admin." : "No accessible images uploaded yet.");
    } catch (error) {
      console.error("Gallery load failed:", error);
      images = [];
      ui.total.textContent = "0";
      ui.grid.replaceChildren(emptyState("Gallery could not be loaded", "Run the Gallery setup SQL in Supabase, then refresh this page."));
      message("Gallery error: " + (error.message || "Please try again."));
    } finally {
      ui.refresh.disabled = false;
    }
  }

  function requireLogin() {
    try { localStorage.setItem("rkb_after_login", "gallery.html"); } catch (_) {}
    location.href = "index.html?auth=login";
  }

  async function downloadImage(item) {
    const auth = await db.auth.getUser();
    if (!auth.data?.user) {
      requireLogin();
      return;
    }
    message("Preparing image download...");
    try {
      const result = await db.storage.from(BUCKET).download(item.storage_path);
      if (result.error) throw result.error;
      const objectURL = URL.createObjectURL(result.data);
      const link = document.createElement("a");
      link.href = objectURL;
      link.download = safeFileName(item.file_name || "RK-BlogSphere-Image");
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectURL), 1500);
      message("Image download started.");
    } catch (error) {
      console.error("Gallery download failed:", error);
      message("Download failed: " + (error.message || "Please try again."));
    }
  }

  async function uploadImages() {
    const files = Array.from(ui.files.files || []);
    if (!files.length) { message("Please select one or more image files."); return; }
    if (!currentUser || !UPLOAD_ROLES.has(currentRole)) {
      message("Only Super Admin can upload gallery images.");
      return;
    }

    const invalid = files.find(file => !ALLOWED_TYPES.has(file.type) || file.size > MAX_FILE_BYTES);
    if (invalid) {
      message("Only JPG, PNG, WEBP or GIF images up to 8 MB each are allowed. File: " + invalid.name);
      return;
    }

    ui.upload.disabled = true;
    ui.files.disabled = true;
    let completed = 0;
    try {
      for (const file of files) {
        message(`Uploading ${completed + 1} of ${files.length}: ${file.name}`);
        const extension = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
        const unique = (window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`);
        const path = `${currentUser.id}/${unique}.${extension}`;
        const upload = await db.storage.from(BUCKET).upload(path, file, {
          cacheControl: "3600", upsert: false, contentType: file.type
        });
        if (upload.error) throw upload.error;

        // This bucket is private. Keep the object path in metadata; previews
        // are generated as short-lived signed URLs for authenticated users.
        const record = await db.from("gallery_images").insert({
          file_name: safeFileName(file.name), storage_path: path,
          image_url: `private://${path}`, mime_type: file.type,
          file_size: file.size, uploaded_by: currentUser.id
        });
        if (record.error) {
          await db.storage.from(BUCKET).remove([path]);
          throw record.error;
        }
        completed += 1;
      }
      ui.files.value = "";
      message(`${completed} image(s) uploaded successfully.`);
      await loadImages();
    } catch (error) {
      console.error("Gallery upload failed:", error);
      message("Upload failed: " + (error.message || "Check the gallery bucket and policies in Supabase."));
      await loadImages();
    } finally {
      ui.upload.disabled = false;
      ui.files.disabled = false;
    }
  }

  async function init() {
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
      message("Supabase is not configured. Check config.js.");
      ui.grid.appendChild(emptyState("Gallery is not connected", "Check the Supabase project URL and public key."));
      return;
    }
    db = typeof window.getRKSupabaseClient === "function"
      ? window.getRKSupabaseClient()
      : (window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY));
    if (!db) {
      message("The shared Supabase client could not be initialized. Check config.js.");
      return;
    }
    try {
      const allowed = await readUser();
      if (!allowed) return;
      await loadImages();
    } catch (error) {
      console.error(error);
      message("Could not initialize Gallery: " + (error.message || "Please refresh."));
    }
  }

  ui.refresh.addEventListener("click", loadImages);
  ui.upload.addEventListener("click", uploadImages);
  init();
})();
