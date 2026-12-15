(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const status = $("sc-status");
  const app = $("sc-app");
  const db = window.getRKSupabaseClient?.();
  let user = null;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const say = (node, message) => { if (node) node.textContent = message; };
  const fail = error => { console.error("[RK Social Connect]", error); return error?.message || "Something went wrong."; };

  async function start() {
    if (!db) { say(status, "Supabase is not configured. Please check config.js."); return; }
    const { data, error } = await db.auth.getSession();
    if (error) { say(status, fail(error)); return; }
    user = data.session?.user || null;
    if (!user) { say(status, "Please log in to use RK Social Connect."); return; }
    const { error: schemaError } = await db.from("social_profiles").select("id").limit(1);
    if (schemaError) {
      say(status, "Social Connect database setup is required. Run RK_BlogSphere_Social_Connect_Phase1_Setup.sql in Supabase SQL Editor. Details: " + schemaError.message);
      return;
    }
    status.hidden = true; app.hidden = false;
    await loadOwnProfile();
    await loadCounts();
    await loadRequests();
  }

  async function loadOwnProfile() {
    const { data, error } = await db.from("social_profiles").select("*").eq("id", user.id).maybeSingle();
    if (error) throw error;
    const p = data || {};
    $("sc-display-name").value = p.display_name || user.user_metadata?.full_name || user.email?.split("@")[0] || "";
    $("sc-username").value = p.username || "";
    $("sc-bio").value = p.bio || "";
    $("sc-visibility").value = p.visibility || "public";
  }

  $("sc-profile-form").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("sc-profile-msg"); say(msg, "Saving...");
    const username = $("sc-username").value.trim().replace(/^@/,"").toLowerCase();
    if (!/^[a-z0-9_.-]{3,30}$/.test(username)) { say(msg, "Username must be 3–30 characters: letters, numbers, dot, underscore or hyphen."); return; }
    const payload = {
      id: user.id,
      display_name: $("sc-display-name").value.trim(),
      username,
      bio: $("sc-bio").value.trim(),
      visibility: $("sc-visibility").value,
      updated_at: new Date().toISOString()
    };
    const { error } = await db.from("social_profiles").upsert(payload, { onConflict: "id" });
    if (error) { say(msg, fail(error)); return; }
    say(msg, "Social profile saved successfully.");
    await loadCounts();
  });

  async function loadCounts() {
    const [followers, following] = await Promise.all([
      db.from("social_follows").select("follower_id", {count:"exact",head:true}).eq("following_id",user.id).eq("status","accepted"),
      db.from("social_follows").select("following_id", {count:"exact",head:true}).eq("follower_id",user.id).eq("status","accepted")
    ]);
    if (followers.error || following.error) { console.warn(followers.error || following.error); return; }
    $("sc-followers-count").textContent = followers.count || 0;
    $("sc-following-count").textContent = following.count || 0;
  }

  $("sc-search-form").addEventListener("submit", async e => {
    e.preventDefault();
    const q = $("sc-search").value.trim();
    const box = $("sc-results");
    if (q.length < 2) { box.innerHTML = '<p class="sc-empty">Enter at least 2 characters.</p>'; return; }
    box.innerHTML = '<p class="sc-empty">Searching...</p>';
    const clean = q.replace(/[,%()]/g," ").trim();
    const { data, error } = await db.from("social_profiles")
      .select("id,display_name,username,bio,visibility")
      .neq("id",user.id)
      .or(`display_name.ilike.%${clean}%,username.ilike.%${clean}%`)
      .limit(25);
    if (error) { box.innerHTML = `<p class="sc-empty">${esc(fail(error))}</p>`; return; }
    if (!data?.length) { box.innerHTML = '<p class="sc-empty">No matching profiles found.</p>'; return; }
    const ids = data.map(p=>p.id);
    const { data: rels, error: relError } = await db.from("social_follows").select("following_id,status").eq("follower_id",user.id).in("following_id",ids);
    if (relError) console.warn(relError);
    const map = new Map((rels||[]).map(r=>[r.following_id,r.status]));
    box.innerHTML = data.map(p => {
      const rel = map.get(p.id);
      const label = rel === "accepted" ? "Unfollow" : rel === "pending" ? "Cancel Request" : "Follow";
      return `<article class="sc-person"><div class="sc-avatar">${esc((p.display_name||p.username||"?").slice(0,1).toUpperCase())}</div><div class="sc-person-info"><strong>${esc(p.display_name)}</strong><span>@${esc(p.username)} · ${p.visibility === "private" ? "Private profile" : "Public profile"}</span><span>${esc(p.bio||"")}</span></div><button type="button" data-follow="${esc(p.id)}" data-state="${esc(rel||"none")}">${label}</button><button type="button" class="sc-secondary" data-report-user="${esc(p.id)}">Report</button><button type="button" class="sc-secondary" data-block-user="${esc(p.id)}">Block</button></article>`;
    }).join("");
    box.querySelectorAll("[data-follow]").forEach(btn => btn.addEventListener("click", () => follow(btn.dataset.follow, btn)));
    box.querySelectorAll("[data-report-user]").forEach(btn=>btn.addEventListener("click",()=>reportUser(btn.dataset.reportUser)));
    box.querySelectorAll("[data-block-user]").forEach(btn=>btn.addEventListener("click",()=>blockUser(btn.dataset.blockUser)));
  });

  async function reportUser(targetId){const reason=prompt("Report reason (3–1000 characters):");if(reason===null)return;if(reason.trim().length<3){alert("Please enter at least 3 characters.");return;}const {error}=await db.from("social_reports").insert({reporter_id:user.id,reported_user_id:targetId,reason:reason.trim()});if(error){alert(fail(error));return;}alert("Report submitted.");}
  async function blockUser(targetId){if(!confirm("Block this user?"))return;const {error}=await db.from("social_blocks").insert({blocker_id:user.id,blocked_id:targetId});if(error){alert(fail(error));return;}alert("User blocked.");}

  async function follow(targetId, btn) {
    const prior = btn.dataset.state || "none";
    btn.disabled = true; btn.textContent = prior === "none" ? "Sending..." : "Updating...";
    if (prior === "accepted" || prior === "pending") {
      const { error } = await db.from("social_follows").delete().eq("follower_id",user.id).eq("following_id",targetId);
      if (error) { btn.disabled = false; btn.textContent = prior === "accepted" ? "Unfollow" : "Cancel Request"; alert(fail(error)); return; }
      btn.dataset.state = "none"; btn.textContent = "Follow"; btn.disabled = false; await loadCounts(); return;
    }
    const { error } = await db.from("social_follows").insert({follower_id:user.id,following_id:targetId,status:"pending"});
    if (error) {
      btn.disabled = false; btn.textContent = "Follow";
      alert(error.code === "23505" ? "You already sent a follow request." : fail(error));
      return;
    }
    // Database trigger converts status to accepted for public profiles, pending for private profiles.
    const { data } = await db.from("social_follows").select("status").eq("follower_id",user.id).eq("following_id",targetId).maybeSingle();
    btn.dataset.state = data?.status || "pending";
    btn.textContent = data?.status === "accepted" ? "Unfollow" : "Cancel Request";
    btn.disabled = false;
    await loadCounts();
  }

  $("sc-refresh-requests").addEventListener("click", loadRequests);
  async function loadRequests() {
    const box = $("sc-requests"); box.innerHTML = '<p class="sc-empty">Loading requests...</p>';
    const { data, error } = await db.from("social_follows").select("follower_id,created_at").eq("following_id",user.id).eq("status","pending").order("created_at",{ascending:false});
    if (error) { box.innerHTML = `<p class="sc-empty">${esc(fail(error))}</p>`; return; }
    if (!data?.length) { box.innerHTML = '<p class="sc-empty">No pending follow requests.</p>'; return; }
    const ids = data.map(x=>x.follower_id);
    const { data: people, error: pErr } = await db.from("social_profiles").select("id,display_name,username,bio").in("id",ids);
    if (pErr) { box.innerHTML = `<p class="sc-empty">${esc(fail(pErr))}</p>`; return; }
    const byId = new Map((people||[]).map(p=>[p.id,p]));
    box.innerHTML = data.map(r => {
      const p=byId.get(r.follower_id); if(!p) return "";
      return `<article class="sc-person"><div class="sc-avatar">${esc((p.display_name||p.username||"?").slice(0,1).toUpperCase())}</div><div class="sc-person-info"><strong>${esc(p.display_name)}</strong><span>@${esc(p.username)}</span></div><button type="button" data-accept="${esc(r.follower_id)}">Accept</button><button type="button" class="sc-secondary" data-reject="${esc(r.follower_id)}">Decline</button></article>`;
    }).join("");
    box.querySelectorAll("[data-accept]").forEach(b=>b.addEventListener("click",()=>respond(b.dataset.accept,"accepted")));
    box.querySelectorAll("[data-reject]").forEach(b=>b.addEventListener("click",()=>respond(b.dataset.reject,"declined")));
  }
  async function respond(followerId, decision) {
    const { error } = await db.from("social_follows").update({status:decision}).eq("follower_id",followerId).eq("following_id",user.id).eq("status","pending");
    if(error) { alert(fail(error)); return; }
    await loadRequests(); await loadCounts();
  }
  start().catch(e => { say(status, fail(e)); });
})();