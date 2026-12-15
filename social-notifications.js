(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const db = window.getRKSupabaseClient?.();
  let user = null, channel = null;
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const say = (node, value) => { if (node) node.textContent = value; };
  const errorText = e => { console.error("[RK Social Notifications]", e); return e?.message || "Something went wrong."; };
  const destination = type => type === "private_message" ? "social-chat.html" : "social-connect.html";
  const titleFor = type => ({
    follow_request:"New follow request", follow_accepted:"Follow request accepted",
    private_message:"New private message", group_message:"New group message",
    post_like:"Someone liked your post", post_comment:"New comment on your post"
  }[type] || "Social Connect update");
  function render(rows) {
    const list = $("sn-list"), unread = (rows || []).filter(n => !n.is_read).length;
    say($("sn-summary"), `${rows?.length || 0} notifications · ${unread} unread`);
    if (!rows?.length) { list.innerHTML = '<p class="sn-empty">You are all caught up. New activity will appear here.</p>'; return; }
    list.innerHTML = rows.map(n => {
      const target = destination(n.notification_type);
      const title = titleFor(n.notification_type);
      const message = n.message || title;
      return `<article class="sn-item ${n.is_read ? "read" : "unread"}" data-id="${esc(n.id)}"><span class="sn-dot" aria-hidden="true"></span><div class="sn-copy"><strong>${esc(title)}</strong><p>${esc(message)}</p><time>${esc(new Date(n.created_at).toLocaleString())}</time></div>${n.is_read ? "" : '<button type="button" data-read="' + esc(n.id) + '">Mark read</button>'}<a class="sn-go" href="${target}" aria-label="Open related section">Open</a></article>`;
    }).join("");
    list.querySelectorAll("[data-read]").forEach(btn => btn.addEventListener("click", () => markRead(btn.dataset.read, btn)));
  }
  async function load() {
    const { data, error } = await db.from("social_notifications")
      .select("id,recipient_id,actor_id,notification_type,reference_id,message,is_read,created_at")
      .eq("recipient_id", user.id).order("created_at", {ascending:false}).limit(100);
    if (error) { say($("sn-status"), "Could not load notifications: " + errorText(error)); return; }
    $("sn-status").hidden = true; $("sn-app").hidden = false; render(data || []);
  }
  async function markRead(id, button) {
    button.disabled = true; button.textContent = "Saving...";
    const { error } = await db.from("social_notifications").update({is_read:true}).eq("id",id).eq("recipient_id",user.id);
    if (error) { button.disabled = false; button.textContent = "Mark read"; alert(errorText(error)); return; }
    await load();
  }
  async function markAllRead() {
    const btn = $("sn-read-all"); btn.disabled = true;
    const { error } = await db.from("social_notifications").update({is_read:true}).eq("recipient_id",user.id).eq("is_read",false);
    btn.disabled = false;
    if (error) { alert(errorText(error)); return; }
    await load();
  }
  async function start() {
    if (!db) { say($("sn-status"), "Supabase is not configured. Please check config.js."); return; }
    const { data, error } = await db.auth.getSession();
    if (error) { say($("sn-status"), errorText(error)); return; }
    user = data.session?.user;
    if (!user) { say($("sn-status"), "Please log in to view your notifications."); return; }
    const { error: schemaError } = await db.from("social_notifications").select("id").limit(1);
    if (schemaError) { say($("sn-status"), "Notifications database setup is missing. Run the Phase 5 Notifications SQL migration in Supabase. Details: " + schemaError.message); return; }
    $("sn-refresh").addEventListener("click", load);
    $("sn-read-all").addEventListener("click", markAllRead);
    await load();
    try {
      channel = db.channel("rk-social-notifications-" + user.id)
        .on("postgres_changes", {event:"*",schema:"public",table:"social_notifications",filter:"recipient_id=eq." + user.id}, load)
        .subscribe();
    } catch (e) { console.warn("[RK Social Notifications] Realtime unavailable; use Refresh.", e); }
  }
  window.addEventListener("beforeunload", () => { if (channel) db.removeChannel(channel); });
  start().catch(e => say($("sn-status"), errorText(e)));
})();