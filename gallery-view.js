/* RK BlogSphere Gallery Phase 2 — secure public share viewer with media controls. */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const cfg = window.BLOGSPHERE_CONFIG || {};
  const title = $("rkg-share-title");
  const description = $("rkg-share-description");
  const content = $("rkg-share-content");
  const meta = $("rkg-share-meta");
  const toolbar = $("rkg-share-toolbar");
  const token = new URLSearchParams(location.search).get("share");
  let mediaUrl = "";
  let mediaKind = "";
  let scale = 1;
  let rotation = 0;

  function showError(message) {
    title.textContent = "Shared content unavailable";
    description.textContent = message;
    content.textContent = "This Gallery share link may have expired, been disabled or been removed.";
    meta.textContent = "RK BlogSphere · Secure Media Viewer";
    toolbar.hidden = true;
  }

  function showControl(name, visible) {
    toolbar?.querySelectorAll(`[data-share-control="${name}"]`).forEach((el) => { el.hidden = !visible; });
  }

  function updateImage() {
    const image = content.querySelector("img[data-share-image]");
    if (!image) return;
    image.style.transform = `scale(${scale}) rotate(${rotation}deg)`;
    image.style.cursor = scale > 1 ? "grab" : "zoom-in";
  }

  function mediaSize(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(0)} KB`;
    return `${(n / 1048576).toFixed(1)} MB`;
  }

  async function init() {
    if (!token) { showError("This share link is incomplete."); return; }
    if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
      showError("The media viewer is not connected. Please contact the site administrator.");
      return;
    }

    try {
      const db = typeof window.getRKSupabaseClient === "function"
        ? window.getRKSupabaseClient()
        : (window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY));
      const { data, error: rpcError } = await db.rpc("get_rkb_gallery_shared_item", { p_share_token: token });
      if (rpcError) throw rpcError;
      if (!data) { showError("The owner may have disabled this share link."); return; }

      title.textContent = data.title || data.file_name || "Shared media";
      description.textContent = data.description || "This item was shared from the RK BlogSphere Gallery.";
      mediaKind = String(data.media_kind || "").toLowerCase();
      const { data: signed, error: urlError } = await db.storage
        .from(data.storage_bucket)
        .createSignedUrl(data.storage_path, 1800);
      if (urlError || !signed?.signedUrl) throw urlError || new Error("Secure media URL unavailable.");
      mediaUrl = signed.signedUrl;

      let element;
      if (mediaKind === "image") {
        element = document.createElement("img");
        element.src = mediaUrl;
        element.alt = title.textContent;
        element.dataset.shareImage = "true";
        element.decoding = "async";
        element.addEventListener("dblclick", () => {
          scale = scale > 1 ? 1 : 2;
          updateImage();
        });
      } else if (mediaKind === "video") {
        element = document.createElement("video");
        element.src = mediaUrl;
        element.controls = true;
        element.playsInline = true;
        element.preload = "metadata";
      } else if (mediaKind === "audio") {
        const wrapper = document.createElement("div");
        wrapper.className = "rkg-audio-viewer-card";
        const art = document.createElement("div");
        art.className = "rkg-audio-viewer-art";
        art.textContent = "♫";
        const name = document.createElement("strong");
        name.textContent = title.textContent;
        element = document.createElement("audio");
        element.src = mediaUrl;
        element.controls = true;
        element.preload = "metadata";
        wrapper.append(art, name, element);
        content.replaceChildren(wrapper);
      } else if (mediaKind === "pdf") {
        element = document.createElement("iframe");
        element.src = `${mediaUrl}#toolbar=1&navpanes=1&view=FitH`;
        element.title = title.textContent;
        element.loading = "lazy";
      } else {
        throw new Error("This media format is not supported by the Gallery viewer.");
      }
      if (mediaKind !== "audio") content.replaceChildren(element);

      showControl("image", mediaKind === "image");
      showControl("playback", mediaKind === "video" || mediaKind === "audio");
      showControl("pdf", mediaKind === "pdf");
      toolbar.hidden = false;

      const uploaded = data.created_at ? new Date(data.created_at).toLocaleString() : "Not available";
      meta.textContent = `${mediaKind.toUpperCase()} · ${mediaSize(data.file_size)} · Uploaded ${uploaded}`;
      const download = $("rkg-share-download");
      download.href = mediaUrl;
      download.download = data.file_name || "rkb-media";
      download.setAttribute("aria-label", `Download ${data.file_name || "shared content"}`);
    } catch (error) {
      console.error("Public Gallery share viewer failed", error);
      showError(error.message || "Unable to open this item.");
    }
  }

  $("rkg-share-zoom-in")?.addEventListener("click", () => { scale = Math.min(4, scale + 0.25); updateImage(); });
  $("rkg-share-zoom-out")?.addEventListener("click", () => { scale = Math.max(0.5, scale - 0.25); updateImage(); });
  $("rkg-share-rotate")?.addEventListener("click", () => { rotation = (rotation + 90) % 360; updateImage(); });
  $("rkg-share-reset")?.addEventListener("click", () => { scale = 1; rotation = 0; updateImage(); });
  $("rkg-share-speed")?.addEventListener("change", (event) => {
    const media = content.querySelector("video,audio");
    if (media) media.playbackRate = Number(event.target.value) || 1;
  });
  $("rkg-share-pdf-open")?.addEventListener("click", () => {
    if (mediaUrl) window.open(mediaUrl, "_blank", "noopener,noreferrer");
  });
  $("rkg-share-fullscreen")?.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (content.requestFullscreen) await content.requestFullscreen();
    } catch (error) { console.warn("Fullscreen unavailable", error); }
  });
  $("rkg-share-copy")?.addEventListener("click", async () => {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title: title.textContent, url });
      else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
      else window.prompt("Copy this share link:", url);
    } catch (error) {
      if (error.name !== "AbortError") window.prompt("Copy this share link:", url);
    }
  });

  init();
})();
