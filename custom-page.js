(() => {
  "use strict";
  const host = document.getElementById("rkCustomPage");
  const params = new URLSearchParams(location.search);
  const slug = String(params.get("slug") || "").trim().toLowerCase();
  const cfg = window.BLOGSPHERE_CONFIG || {};
  const db = typeof window.getRKSupabaseClient === "function" ? window.getRKSupabaseClient() : null;
  const showState = text => { const node = document.createElement("div"); node.className = "rk-custom-page-state"; node.textContent = text; host.replaceChildren(node); };
  function getBody(content) {
    if (typeof content === "string") { try { content = JSON.parse(content); } catch (_) { return content; } }
    if (!content || typeof content !== "object") return "";
    if (typeof content.body === "string") return content.body;
    if (typeof content.text === "string") return content.text;
    if (Array.isArray(content.blocks)) return content.blocks.map(item => String(item?.text || item?.body || "")).filter(Boolean).join("\n\n");
    return "";
  }
  async function load() {
    if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) { showState("This page address is invalid."); return; }
    if (!db || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) { showState("Website content service is unavailable. Please try again later."); return; }
    try {
      const { data, error } = await db.from("website_pages").select("title,slug,content,seo_data,status")
        .eq("slug", slug).eq("status", "published").maybeSingle();
      if (error) throw error;
      if (!data) { showState("This page is not available or has not been published."); return; }
      const seo = data.seo_data && typeof data.seo_data === "object" ? data.seo_data : {};
      const pageTitle = seo.title || seo.meta_title || data.title || "RK BlogSphere";
      document.title = `${pageTitle} | RK BlogSphere`;
      const description = seo.description || seo.meta_description || "";
      let meta = document.querySelector('meta[name="description"]');
      if (!meta) { meta = document.createElement("meta"); meta.name = "description"; document.head.appendChild(meta); }
      meta.content = String(description).slice(0, 320);
      host.replaceChildren();
      const title = document.createElement("h1"); title.textContent = data.title || pageTitle; host.appendChild(title);
      const body = document.createElement("div"); body.className = "rk-custom-page-body"; body.textContent = getBody(data.content); host.appendChild(body);
    } catch (error) {
      console.error("Custom page load failed:", error);
      showState("Unable to load this page right now.");
    }
  }
  load();
})();
