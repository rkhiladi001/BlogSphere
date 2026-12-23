/* RK BlogSphere — Cloud Vault (Google Drive, TeraBox, OneDrive, Dropbox — up to 3 GB) */
(() => {
  "use strict";
  const MAX_BYTES = 3 * 1024 * 1024 * 1024;
  const $ = (id) => document.getElementById(id);
  let editingId = null;

  function esc(str) {
    return String(str ?? "").replace(/[&<>"']/g, ch => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[ch]);
  }

  function parseCloudSource(provider, rawUrl) {
    const url = String(rawUrl || "").trim();
    const p = String(provider || "other").toLowerCase();
    if (p === "gdrive" || /drive\.google\.com/i.test(url)) {
      const m = url.match(/\/d\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
      return {
        provider: "gdrive",
        source_url: url,
        embed_url: m ? `https://drive.google.com/file/d/${m[1]}/preview` : ""
      };
    }
    if (p === "terabox" || /(terabox|1024terabox|teraboxapp|teraboxlink|terafileshare)/i.test(url)) {
      const m = url.match(/\/s\/([a-zA-Z0-9_-]+)/) || url.match(/[?&]surl=([a-zA-Z0-9_-]+)/);
      const surl = m ? m[1] : "";
      return {
        provider: "terabox",
        source_url: url,
        embed_url: surl ? `https://www.1024terabox.com/sharing/embed?surl=${encodeURIComponent(surl)}` : ""
      };
    }
    return { provider: p, source_url: url, embed_url: "" };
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
    if (ext) {
      ext.href = parsed.source_url;
      ext.textContent = parsed.provider === "terabox" ? "Open in TeraBox App" : "Open in Cloud App";
    }
    if (parsed.provider === "gdrive" && parsed.embed_url) {
      mount.innerHTML = `<iframe src="${esc(parsed.embed_url)}" width="100%" height="460" allow="autoplay" allowfullscreen style="border:0;border-radius:14px;"></iframe>`;
      return;
    }
    if (item.media_type === "video" && /\.(mp4|webm|ogg)(\?|$)/i.test(parsed.source_url)) {
      mount.innerHTML = `<video src="${esc(parsed.source_url)}" controls playsinline style="width:100%;max-height:480px;border-radius:14px;"></video>`;
      return;
    }
    if (item.media_type === "audio" && /\.(mp3|m4a|wav|ogg)(\?|$)/i.test(parsed.source_url)) {
      mount.innerHTML = `<audio src="${esc(parsed.source_url)}" controls style="width:100%;"></audio>`;
      return;
    }
    mount.innerHTML = `<p><strong>${esc(parsed.provider.toUpperCase())}</strong> links browser embed mein restrict ho sakte hain. Upar <strong>${esc(ext?.textContent || "Open in Cloud App")}</strong> button se open/stream karein.</p>`;
  }

  function resetForm() {
    editingId = null;
    $("rkVaultImportForm")?.reset();
    if ($("cvSubmitBtn")) $("cvSubmitBtn").textContent = "Import to Vault";
    if ($("cvCancelEditBtn")) $("cvCancelEditBtn").hidden = true;
  }

  async function init() {
    const db = typeof window.getRKSupabaseClient === "function" ? window.getRKSupabaseClient() : window.RK_SUPABASE_CLIENT;
    const statusEl = $("rkVaultStatus");
    if (!db) {
      if (statusEl) statusEl.textContent = "Supabase client not initialized.";
      return;
    }
    const { data: { session } } = await db.auth.getSession();
    if (!session?.user) {
      if (statusEl) statusEl.textContent = "Please login to access Cloud Vault.";
      if ($("rkVaultList")) $("rkVaultList").innerHTML = '<p><a href="login.html">Sign in</a> to view and play cloud media.</p>';
      return;
    }
    const { data: profile } = await db.from("profiles").select("role").eq("id", session.user.id).maybeSingle();
    const isSuper = ["super_admin", "superadmin"].includes(String(profile?.role || "").toLowerCase());
    if ($("rkSuperAdminImportBox")) $("rkSuperAdminImportBox").hidden = !isSuper;
    if (statusEl) statusEl.textContent = isSuper ? "Super Admin Mode: Import, Edit, Manage & Play (up to 3 GB)" : "Member Mode: Stream & Open Cloud Content";

    const loadItems = async () => {
      const host = $("rkVaultList");
      if (!host) return;
      const { data, error } = await db.from("cloud_vault_items").select("*").order("created_at", { ascending: false });
      if (error) { host.textContent = error.message; return; }
      const items = data || [];
      if (!items.length) { host.innerHTML = "<p>No cloud media items added yet.</p>"; return; }
      host.innerHTML = items.map((it, idx) => `
        <div class="rk-cv-row">
          <div>
            <strong>${esc(it.title)}</strong>
            <div style="font-size:12.5px;color:#475569;">${esc(it.provider.toUpperCase())} · ${esc(it.media_type)} · ${(Number(it.size_bytes || 0) / (1024 ** 3)).toFixed(2)} GB${it.is_active ? "" : " · (Hidden)"}</div>
          </div>
          <div class="rk-cv-actions">
            <button type="button" class="rk-cv-btn" data-play-idx="${idx}">Play / Open</button>
            ${isSuper ? `
              <button type="button" class="rk-cv-btn secondary" data-edit-id="${esc(it.id)}">Edit</button>
              <button type="button" class="rk-cv-btn secondary" data-toggle-id="${esc(it.id)}" data-active="${it.is_active ? "1" : "0"}">${it.is_active ? "Hide" : "Show"}</button>
              <button type="button" class="rk-cv-btn danger" data-del-id="${esc(it.id)}">Delete</button>
            ` : ""}
          </div>
        </div>
      `).join("");

      host.onclick = async (e) => {
        const playBtn = e.target.closest("[data-play-idx]");
        if (playBtn) { renderPlayer(items[Number(playBtn.dataset.playIdx)]); return; }
        if (!isSuper) return;
        const editBtn = e.target.closest("[data-edit-id]");
        if (editBtn) {
          const item = items.find(x => String(x.id) === String(editBtn.dataset.editId));
          if (!item) return;
          editingId = item.id;
          $("cvTitle").value = item.title || "";
          $("cvProvider").value = item.provider || "other";
          $("cvMediaType").value = item.media_type || "video";
          $("cvSizeGb").value = (Number(item.size_bytes || 0) / (1024 ** 3)).toFixed(2);
          $("cvUrl").value = item.source_url || "";
          if ($("cvSubmitBtn")) $("cvSubmitBtn").textContent = "Update Item";
          if ($("cvCancelEditBtn")) $("cvCancelEditBtn").hidden = false;
          $("rkVaultImportForm")?.scrollIntoView({ behavior: "smooth" });
          return;
        }
        const toggleBtn = e.target.closest("[data-toggle-id]");
        if (toggleBtn) {
          const { error: tErr } = await db.from("cloud_vault_items").update({ is_active: toggleBtn.dataset.active !== "1" }).eq("id", toggleBtn.dataset.toggleId);
          if (tErr) return alert(tErr.message);
          await loadItems();
          return;
        }
        const delBtn = e.target.closest("[data-del-id]");
        if (delBtn) {
          if (!confirm("Delete this Cloud Vault item?")) return;
          const { error: dErr } = await db.from("cloud_vault_items").delete().eq("id", delBtn.dataset.delId);
          if (dErr) return alert(dErr.message);
          if (editingId === delBtn.dataset.delId) resetForm();
          await loadItems();
        }
      };
    };

    $("cvCancelEditBtn")?.addEventListener("click", resetForm);
    $("rkVaultImportForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!isSuper) return;
      const sizeGb = Number($("cvSizeGb")?.value || 0);
      const sizeBytes = Math.round(sizeGb * 1024 * 1024 * 1024);
      if (sizeBytes <= 0 || sizeBytes > MAX_BYTES) {
        alert("File size must be between 0.01 GB and 3.00 GB.");
        return;
      }
      const parsed = parseCloudSource($("cvProvider")?.value || "other", $("cvUrl")?.value || "");
      const payload = {
        title: ($("cvTitle")?.value || "").trim(),
        provider: parsed.provider,
        media_type: $("cvMediaType")?.value || "video",
        size_bytes: sizeBytes,
        source_url: parsed.source_url,
        embed_url: parsed.embed_url || null,
        created_by: session.user.id
      };
      const { error } = editingId
        ? await db.from("cloud_vault_items").update(payload).eq("id", editingId)
        : await db.from("cloud_vault_items").insert(payload);
      if (error) { alert(error.message); return; }
      resetForm();
      await loadItems();
    });

    await loadItems();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
