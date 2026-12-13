/* RK BlogSphere — Standalone Article Moderation */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const allowedRoles = new Set(["editor", "admin", "super_admin"]);
  let db = null;
  let allArticles = [];

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDate = (v) => v ? new Date(v).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";

  function setStatus(msg) {
    const el = $("modStatus");
    if (el) el.textContent = msg;
  }

  function closePreviewModal() {
    const modal = $("modPreviewModal");
    if (modal) {
      modal.hidden = true;
      modal.style.display = "none";
    }
  }

  function openPreview(id) {
    const post = allArticles.find(a => String(a.id) === String(id));
    if (!post) return;
    const modal = $("modPreviewModal");
    $("modPreviewTitle").textContent = post.title || "Untitled Article";
    $("modPreviewMeta").textContent = `By ${post.author_name || "Author"} · Status: ${post.status} · ${fmtDate(post.created_at)}`;
    $("modPreviewBody").innerHTML = post.content || "<p>No content available.</p>";
    if (modal) {
      modal.hidden = false;
      modal.style.display = "flex";
    }
  }

  function getClient() {
    if (db) return db;
    if (typeof window.getRKSupabaseClient === "function") db = window.getRKSupabaseClient();
    else if (window.RK_SUPABASE_CLIENT) db = window.RK_SUPABASE_CLIENT;
    else {
      const cfg = window.BLOGSPHERE_CONFIG || {};
      if (window.supabase?.createClient && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
        db = window.RK_SUPABASE_CLIENT = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
      }
    }
    return db;
  }

  async function verifyAccess() {
    const client = getClient();
    if (!client) {
      setStatus("Supabase connection unavailable.");
      return false;
    }
    const { data: sess } = await client.auth.getSession();
    const user = sess?.session?.user;
    if (!user) {
      setStatus("Please sign in with an Editor, Admin, or Super Admin account.");
      return false;
    }
    const { data: prof } = await client.from("profiles").select("role").eq("id", user.id).maybeSingle();
    const role = String(prof?.role || "").toLowerCase().replace(/[\s-]+/g, "_");
    if (!allowedRoles.has(role)) {
      setStatus("Access denied: Article Moderation is restricted to Editors, Admins, and Super Admins.");
      return false;
    }
    return true;
  }

  async function loadQueue() {
    setStatus("Loading articles for moderation…");
    try {
      const { data, error } = await db
        .from("posts")
        .select("id,title,excerpt,content,author_name,status,created_at,scheduled_at,cover_image")
        .in("status", ["pending", "published", "rejected"])
        .order("created_at", { ascending: false })
        .limit(300);

      if (error) throw error;
      allArticles = data || [];

      $("modPendingCount").textContent = allArticles.filter(a => a.status === "pending").length;
      $("modPublishedCount").textContent = allArticles.filter(a => a.status === "published").length;
      $("modRejectedCount").textContent = allArticles.filter(a => a.status === "rejected").length;

      renderList();
      setStatus("Article Moderation queue is ready.");
    } catch (err) {
      setStatus("Failed to load articles: " + (err.message || err));
    }
  }

  function renderList() {
    const host = $("modList");
    const q = ($("modSearchInput")?.value || "").trim().toLowerCase();
    const filter = $("modStatusFilter")?.value || "pending";

    const filtered = allArticles.filter(item => {
      if (filter !== "all" && item.status !== filter) return false;
      if (!q) return true;
      return String(item.title || "").toLowerCase().includes(q) ||
             String(item.author_name || "").toLowerCase().includes(q);
    });

    if (!filtered.length) {
      host.innerHTML = `<div class="mod-empty"><strong>No articles found</strong><p>There are no articles matching this filter right now.</p></div>`;
      return;
    }

    host.innerHTML = filtered.map(post => {
      const st = String(post.status || "pending");
      const badgeCls = st === "published" ? "is-published" : (st === "rejected" ? "is-rejected" : "");
      return `
        <article class="mod-card">
          <div class="mod-card-main">
            <span class="mod-badge ${badgeCls}">${esc(st)}</span>
            <h3>${esc(post.title || "Untitled Article")}</h3>
            <p>${esc(post.excerpt || "No short summary provided.")}</p>
            <small>Author: <strong>${esc(post.author_name || "Author")}</strong> · Submitted: ${esc(fmtDate(post.created_at))}</small>
          </div>
          <div class="mod-card-actions">
            <button class="mod-btn mod-btn-preview" type="button" data-preview="${esc(post.id)}">Preview</button>
            ${st !== "published" ? `<button class="mod-btn mod-btn-primary" type="button" data-moderate="${esc(post.id)}" data-next="published">Approve &amp; Publish</button>` : ""}
            ${st !== "rejected" ? `<button class="mod-btn mod-btn-danger" type="button" data-moderate="${esc(post.id)}" data-next="rejected">Reject</button>` : ""}
          </div>
        </article>
      `;
    }).join("");
  }

  async function moderate(id, nextStatus) {
    if (window.RK_MPIN && typeof window.RK_MPIN.confirmAction === "function") {
      const ok = await window.RK_MPIN.confirmAction(`${nextStatus === "published" ? "publishing" : "rejecting"} this article`);
      if (!ok) return;
    }
    const label = nextStatus === "published" ? "approve and publish" : "reject";
    if (!confirm(`Are you sure you want to ${label} this article?`)) return;

    try {
      const patch = nextStatus === "published"
        ? { status: "published", published_at: new Date().toISOString() }
        : { status: "rejected" };
      const { error } = await db.from("posts").update(patch).eq("id", id);
      if (error) throw error;
      await loadQueue();
    } catch (err) {
      alert("Moderation action failed: " + (err.message || err));
    }
  }

  async function init() {
    closePreviewModal();
    $("modPreviewClose")?.addEventListener("click", closePreviewModal);
    $("modPreviewModal")?.addEventListener("click", (e) => {
      if (e.target === $("modPreviewModal")) closePreviewModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closePreviewModal();
    });

    const yr = $("modYear");
    if (yr) yr.textContent = new Date().getFullYear();

    const ok = await verifyAccess();
    if (!ok) return;

    $("modWorkspace").hidden = false;
    await loadQueue();

    $("modRefreshBtn")?.addEventListener("click", loadQueue);
    $("modSearchInput")?.addEventListener("input", renderList);
    $("modStatusFilter")?.addEventListener("change", renderList);
    $("modList")?.addEventListener("click", (e) => {
      const prev = e.target.closest("[data-preview]");
      if (prev) { openPreview(prev.dataset.preview); return; }
      const mod = e.target.closest("[data-moderate]");
      if (mod) moderate(mod.dataset.moderate, mod.dataset.next);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
