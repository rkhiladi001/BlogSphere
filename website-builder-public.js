(() => {
  "use strict";
  const host = document.getElementById("rkDynamicHomepageSections");
  if (!host) return;
  const cfg = window.BLOGSPHERE_CONFIG || {};
  const db = typeof window.getRKSupabaseClient === "function" ? window.getRKSupabaseClient() : null;
  if (!db || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return;
  const safeUrl = value => {
    if (!value) return "";
    try { const url = new URL(value, location.href); return ["http:", "https:"].includes(url.protocol) ? url.href : ""; }
    catch (_) { return ""; }
  };
  async function load() {
    try {
      const { data, error } = await db.from("homepage_sections")
        .select("id,section_type,section_configuration,display_order,status")
        .eq("status", true).order("display_order", { ascending: true });
      if (error) throw error;
      host.replaceChildren();
      (data || []).forEach(row => {
        const config = row.section_configuration && typeof row.section_configuration === "object" ? row.section_configuration : {};
        const section = document.createElement("section");
        section.className = "rk-home-builder-section";
        section.dataset.sectionType = String(row.section_type || "content");
        if (config.title) { const heading = document.createElement("h2"); heading.textContent = config.title; section.appendChild(heading); }
        if (config.body || config.text) { const body = document.createElement("p"); body.textContent = config.body || config.text; section.appendChild(body); }
        const imageUrl = safeUrl(config.image_url);
        if (imageUrl) { const image = document.createElement("img"); image.src = imageUrl; image.alt = String(config.title || "Homepage image"); image.loading = "lazy"; image.referrerPolicy = "no-referrer"; section.appendChild(image); }
        const buttonUrl = safeUrl(config.button_url);
        if (config.button_label && buttonUrl) { const link = document.createElement("a"); link.href = buttonUrl; link.textContent = config.button_label; if (/^https?:\/\//i.test(buttonUrl) && !buttonUrl.startsWith(location.origin)) { link.target = "_blank"; link.rel = "noopener noreferrer"; } section.appendChild(link); }
        if (section.childNodes.length) host.appendChild(section);
      });
      host.hidden = !host.childElementCount;
    } catch (error) {
      console.warn("RK BlogSphere dynamic homepage sections are unavailable:", error);
    }
  }
  load();
})();
