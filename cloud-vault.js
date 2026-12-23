/* RK BlogSphere — Cloud Vault (Google Drive, TeraBox & Direct Cloud Links up to 3 GB) */
(() => {
  "use strict";

  const MAX_BYTES = 3 * 1024 * 1024 * 1024; // 3 GB
  const $ = (id) => document.getElementById(id);

  let allItems = [];
  let isSuper = false;
  let editingId = null;

  function escHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
  }

  function getClient() {
    if (typeof window.getRKSupabaseClient === "function") return window.getRKSupabaseClient();
    if (window.RK_SUPABASE_CLIENT) return window.RK_SUPABASE_CLIENT;
    if (window.supabase?.createClient && window.BLOGSPHERE_CONFIG?.SUPABASE_URL && window.BLOGSPHERE_CONFIG?.SUPABASE_ANON_KEY) {
      return window.supabase.createClient(window.BLOGSPHERE_CONFIG.SUPABASE_URL, window.BLOGSPHERE_CONFIG.SUPABASE_ANON_KEY);
    }
    return null;
  }

  function parseCloudSource(provider, rawUrl) {
    const url = String(rawUrl || "").trim();
    const normalizedProvider = String(provider || "other").toLowerCase();

    if (normalizedProvider === "gdrive" || /drive\.google\.com/i.test(url)) {
      const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
      return {
        provider: "gdrive",
        source_url: url,
        embed_url: match ? `https://drive.google.com/file/d/${match[1]}/preview` : "",
        can_embed: Boolean(match)
      };
    }

    if (normalizedProvider === "terabox" || /(terabox|1024terabox|teraboxapp|teraboxlink|terafileshare)/i.test(url)) {
      const shareMatch = url.match(/\/s\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]surl=([a-zA-Z0-9_-]+)/);
      const surl = shareMatch ? shareMatch[1] : "";
      return {
        provider: "terabox",
        source_url: url,
        embed_url: surl ? `https://www.1024terabox.com/sharing/embed?surl=${encodeURIComponent(surl)}` : "",
        can_embed: false
      };
    }

    return {
      provider: normalizedProvider,
      source_url: url,
      embed_url: "",
      can_embed: /\.(mp4|webm|ogg|mp3|m4a|wav|pdf)(\?|$)/i.test(url)
    };
  }

  function renderPlayer(item) {
    const stage = $("rkVaultPlayerStage");
    const mount = $("cvPlayerMount");
    const title = $("cvNowPlayingTitle");
    const ext = $("cvExternalOpenBtn");
    if (!stage || !mount) return;

    const parsed = parseCloudSource(item.provider, item.source_url);
    stage.hidden = false;
    if (title) title.textContent = `${item.title} · ${parsed.provider.toUpperCase()}`;
    const pdl = $("cvPlayerDownloadBtn");
    if (pdl) pdl.dataset.itemId = String(item.id || "");
    if (ext) {
      ext.href = parsed.source_url;
      ext.textContent = parsed.provider === "terabox" ? "Open in TeraBox App" : "Open in Cloud App";
    }

    if (parsed.provider === "gdrive" && parsed.embed_url) {
      mount.innerHTML = `<iframe src="${escHtml(parsed.embed_url)}" width="100%" height="460" allow="autoplay" allowfullscreen></iframe>`;
      stage.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (item.media_type === "video" && /\.(mp4|webm|ogg)(\?|$)/i.test(parsed.source_url)) {
      mount.innerHTML = `<video src="${escHtml(parsed.source_url)}" controls playsinline style="width:100%;max-height:480px;"></video>`;
      stage.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (item.media_type === "audio" && /\.(mp3|m4a|wav|ogg)(\?|$)/i.test(parsed.source_url)) {
      mount.innerHTML = `<audio src="${escHtml(parsed.source_url)}" controls style="width:100%;"></audio>`;
      stage.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    mount.innerHTML =
      `<p style="margin:6px 0;color:#334155;"><strong>${escHtml(parsed.provider.toUpperCase())}</strong> 3 GB links browser embed mein restrict ho sakte hain. ` +
      `Kripya upar <strong>${escHtml(ext?.textContent || "Open in Cloud App")}</strong> button se stream/open karein.</p>`;
    stage.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function resetForm() {
    editingId = null;
    $("rkVaultImportForm")?.reset();
    if ($("cvFormHeading")) $("cvFormHeading").textContent = "Import Cloud Media (Super Admin)";
    if ($("cvSubmitBtn")) $("cvSubmitBtn").textContent = "Import to Vault";
    if ($("cvCancelEditBtn")) $("cvCancelEditBtn").hidden = true;
    if ($("cvFormFeedback")) $("cvFormFeedback").textContent = "";
  }

  function renderList() {
    const host = $("rkVaultList");
    if (!host) return;
    const filter = $("cvProviderFilter")?.value || "all";
    const visible = filter === "all" ? allItems : allItems.filter(it => String(it.provider || "").toLowerCase() === filter);

    if (!visible.length) {
      host.innerHTML = '<p style="color:#64748b;margin:0;">Abhi koi Cloud Vault item available nahi hai.</p>';
      return;
    }

    host.innerHTML = visible.map((item) => {
      const sizeGb = ((Number(item.size_bytes) || 0) / (1024 ** 3)).toFixed(2);
      const adminBtns = isSuper
        ? `
          <button type="button" class="rk-cv-btn secondary" data-edit-id="${escHtml(item.id)}">Edit</button>
          <button type="button" class="rk-cv-btn secondary" data-toggle-id="${escHtml(item.id)}" data-active="${item.is_active ? "1" : "0"}">${item.is_active ? "Hide" : "Show"}</button>
          <button type="button" class="rk-cv-btn danger" data-del-id="${escHtml(item.id)}">Delete</button>
        `
        : "";

      return `
        <article class="rk-vault-row">
          <div class="rk-vault-meta">
            <strong>${escHtml(item.title)} ${!item.is_active ? '<span style="color:#dc2626;font-size:12px;">(Hidden)</span>' : ''}</strong>
            <small>${escHtml(String(item.provider || "other").toUpperCase())} · ${escHtml(item.media_type || "video")} · ${sizeGb} GB</small>
          </div>
          <div class="rk-vault-row-btns">
            <button type="button" class="rk-cv-btn" data-play-id="${escHtml(item.id)}">Play / Open</button>
            <button type="button" class="rk-cv-btn secondary" data-download-id="${escHtml(item.id)}">⬇ Download</button>
            ${adminBtns}
          </div>
        </article>
      `;
    }).join("");
  }

  async function init() {
    const db = getClient();
    const statusEl = $("rkVaultStatus");
    if (!db) {
      if (statusEl) statusEl.textContent = "Supabase client initialize nahi hua.";
      return;
    }

    const { data: sessionRes } = await db.auth.getSession();
    const session = sessionRes?.session;
    if (!session?.user) {
      if (statusEl) statusEl.textContent = "Cloud Vault access karne ke liye kripya login karein.";
      return;
    }

    const { data: profile } = await db
      .from("profiles")
      .select("role")
      .eq("id", session.user.id)
      .maybeSingle();

    isSuper = ["super_admin", "superadmin"].includes(String(profile?.role || "").toLowerCase());
    if ($("rkSuperAdminImportBox")) $("rkSuperAdminImportBox").hidden = !isSuper;
    if (statusEl) {
      statusEl.textContent = isSuper
        ? "Super Admin Mode: Import, Edit, Hide/Show & Play"
        : "Member Mode: Stream & Open Cloud Media";
    }

    async function loadItems() {
      const { data, error } = await db
        .from("cloud_vault_items")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        const host = $("rkVaultList");
        if (host) host.textContent = error.message;
        return;
      }
      allItems = data || [];
      renderList();
    }

    $("cvProviderFilter")?.addEventListener("change", renderList);
    $("cvCancelEditBtn")?.addEventListener("click", resetForm);

    $("rkVaultList")?.addEventListener("click", async (e) => {
      const playBtn = e.target.closest("[data-play-id]");
      if (playBtn) {
        const item = allItems.find(x => String(x.id) === String(playBtn.dataset.playId));
        if (item) renderPlayer(item);
        return;
      }
      const dlBtn = e.target.closest("[data-download-id]");
      if (dlBtn) {
        const item = allItems.find(x => String(x.id) === String(dlBtn.dataset.downloadId));
        if (item) await triggerDownload(item);
        return;
      }

      if (!isSuper) return;

      const editBtn = e.target.closest("[data-edit-id]");
      if (editBtn) {
        const item = allItems.find(x => String(x.id) === String(editBtn.dataset.editId));
        if (!item) return;
        editingId = item.id;
        $("cvTitle").value = item.title || "";
        $("cvProvider").value = item.provider || "other";
        $("cvMediaType").value = item.media_type || "video";
        $("cvSizeGb").value = ((Number(item.size_bytes) || 0) / (1024 ** 3)).toFixed(2);
        $("cvUrl").value = item.source_url || "";
        if ($("cvFormHeading")) $("cvFormHeading").textContent = "Edit Cloud Media Item";
        if ($("cvSubmitBtn")) $("cvSubmitBtn").textContent = "Update Item";
        if ($("cvCancelEditBtn")) $("cvCancelEditBtn").hidden = false;
        $("rkSuperAdminImportBox")?.scrollIntoView({ behavior: "smooth" });
        return;
      }

      const toggleBtn = e.target.closest("[data-toggle-id]");
      if (toggleBtn) {
        const id = toggleBtn.dataset.toggleId;
        const nextActive = toggleBtn.dataset.active !== "1";
        const { error } = await db.from("cloud_vault_items").update({ is_active: nextActive }).eq("id", id);
        if (error) return alert(error.message);
        await loadItems();
        return;
      }

      const delBtn = e.target.closest("[data-del-id]");
      if (delBtn) {
        if (!confirm("Kya aap is Cloud Vault item ko delete karna chahte hain?")) return;
        const { error } = await db.from("cloud_vault_items").delete().eq("id", delBtn.dataset.delId);
        if (error) return alert(error.message);
        if (String(editingId) === String(delBtn.dataset.delId)) resetForm();
        await loadItems();
      }
    });

    $("cvFileInput")?.addEventListener("change", () => {
      const file = $("cvFileInput")?.files?.[0];
      if (!file) return;
      if ($("cvTitle") && !$("cvTitle").value.trim()) {
        $("cvTitle").value = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
      }
      if ($("cvSizeGb")) {
        $("cvSizeGb").value = (file.size / (1024 ** 3)).toFixed(3);
      }
      const mime = String(file.type || "").toLowerCase();
      if ($("cvMediaType")) {
        if (mime.startsWith("video/")) $("cvMediaType").value = "video";
        else if (mime.startsWith("audio/")) $("cvMediaType").value = "audio";
        else if (mime === "application/pdf") $("cvMediaType").value = "document";
        else $("cvMediaType").value = "archive";
      }
    });

    async function triggerDownload(item) {
      const rawUrl = String(item?.source_url || "").trim();
      if (!rawUrl) return;
      const parsed = parseCloudSource(item.provider, rawUrl);
      let downloadUrl = rawUrl;
      if (parsed.provider === "gdrive") {
        const m = rawUrl.match(/\/d\/([a-zA-Z0-9_-]+)/) || rawUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
        if (m) downloadUrl = `https://drive.google.com/uc?export=download&id=${m[1]}`;
      }
      const safeName = String(item.title || "cloud-vault-file").replace(/[^a-zA-Z0-9._-]+/g, "_");
      try {
        const res = await fetch(downloadUrl);
        if (!res.ok) throw new Error("Direct fetch blocked");
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = objUrl;
        a.download = safeName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
      } catch (_) {
        const a = document.createElement("a");
        a.href = downloadUrl;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.download = safeName;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    }

    $("cvPlayerDownloadBtn")?.addEventListener("click", async (e) => {
      e.preventDefault();
      const activeId = $("cvPlayerDownloadBtn")?.dataset.itemId;
      const item = allItems.find(x => String(x.id) === String(activeId));
      if (item) await triggerDownload(item);
    });

    $("rkVaultImportForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!isSuper) return;
      const fb = $("cvFormFeedback");
      const fileInput = $("cvFileInput");
      const pickedFile = fileInput?.files?.[0] || null;
      let finalUrl = ($("cvUrl")?.value || "").trim();
      let sizeBytes = Math.round(Number($("cvSizeGb")?.value || 0) * 1024 * 1024 * 1024);

      if (pickedFile) {
        if (pickedFile.size <= 0 || pickedFile.size > MAX_BYTES) {
          if (fb) fb.textContent = "File size 0 se 3 GB ke beech hona chahiye.";
          return;
        }
        sizeBytes = pickedFile.size;
        const pWrap = $("cvUploadProgressWrap");
        const pBar = $("cvUploadProgressBar");
        const pTxt = $("cvUploadProgressText");
        if (pWrap) pWrap.hidden = false;
        if (pBar) pBar.style.width = "35%";
        if (pTxt) pTxt.textContent = "Uploading file to Cloud Vault storage…";
        if (fb) fb.textContent = "Uploading…";

        const safeFileName = pickedFile.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
        const storagePath = `${session.user.id}/${Date.now()}_${safeFileName}`;
        const upRes = await db.storage.from("cloud-vault").upload(storagePath, pickedFile, {
          cacheControl: "3600",
          upsert: false,
          contentType: pickedFile.type || "application/octet-stream"
        });
        if (upRes.error) {
          if (pWrap) pWrap.hidden = true;
          if (fb) fb.textContent = "Upload failed: " + upRes.error.message;
          return;
        }
        if (pBar) pBar.style.width = "100%";
        if (pTxt) pTxt.textContent = "Upload complete ✓";
        const pub = db.storage.from("cloud-vault").getPublicUrl(storagePath);
        finalUrl = pub?.data?.publicUrl || "";
      }

      if (!finalUrl) {
        if (fb) fb.textContent = "Kripya file choose/upload karein ya Cloud Share URL paste karein.";
        return;
      }
      if (sizeBytes <= 0 || sizeBytes > MAX_BYTES) {
        if (fb) fb.textContent = "File size 0 se 3 GB ke beech hona chahiye.";
        return;
      }

      const parsed = parseCloudSource($("cvProvider")?.value, finalUrl);
      const payload = {
        title: ($("cvTitle")?.value || "").trim(),
        provider: parsed.provider,
        media_type: $("cvMediaType")?.value || "video",
        size_bytes: sizeBytes,
        source_url: parsed.source_url,
        embed_url: parsed.embed_url || null
      };

      const res = editingId
        ? await db.from("cloud_vault_items").update(payload).eq("id", editingId)
        : await db.from("cloud_vault_items").insert({ ...payload, created_by: session.user.id });

      if (res.error) {
        if (fb) fb.textContent = "Error: " + res.error.message;
        return;
      }

      resetForm();
      if (fb) fb.textContent = "Saved successfully ✓";
      await loadItems();
    });

    await loadItems();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
