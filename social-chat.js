(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const status = $("sch-status"), app = $("sch-app");
  const db = window.getRKSupabaseClient?.();
  let user = null, activeConversation = null, activePeer = null, refreshTimer = null;
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const say = (node, msg) => { if (node) node.textContent = msg; };
  const errText = e => { console.error("[RK Social Chat]", e); return e?.message || "Something went wrong."; };
  const orderedPair = otherId => user.id < otherId ? [user.id, otherId] : [otherId, user.id];

  async function start() {
    if (!db) { say(status, "Supabase is not configured. Check config.js."); return; }
    const { data, error } = await db.auth.getSession();
    if (error) throw error;
    user = data.session?.user;
    if (!user) { say(status, "Please log in to use Private Chats."); return; }
    const { error: schemaError } = await db.from("social_conversations").select("id").limit(1);
    if (schemaError) { say(status, "Run RK_BlogSphere_Social_Connect_Phase2_Chat_Setup.sql in Supabase SQL Editor. Details: " + schemaError.message); return; }
    status.hidden = true; app.hidden = false;
    await loadConversations();
  }

  async function loadConversations() {
    const box = $("sch-conversations");
    const { data: rows, error } = await db.from("social_conversations").select("id,user_one,user_two,started_by,created_at").order("created_at", {ascending:false});
    if (error) { box.innerHTML = `<p class="sch-empty">${esc(errText(error))}</p>`; return; }
    if (!rows?.length) { box.innerHTML = '<p class="sch-empty">No chats yet. Start a chat with someone you follow.</p>'; return; }
    const peerIds = [...new Set(rows.map(r => r.user_one === user.id ? r.user_two : r.user_one))];
    const { data: profiles, error: profileError } = await db.from("social_profiles").select("id,display_name,username").in("id", peerIds);
    if (profileError) { box.innerHTML = `<p class="sch-empty">${esc(errText(profileError))}</p>`; return; }
    const profileMap = new Map((profiles || []).map(p => [p.id,p]));
    box.innerHTML = rows.map(r => {
      const peerId = r.user_one === user.id ? r.user_two : r.user_one;
      const p = profileMap.get(peerId); if (!p) return "";
      const name = p.display_name || p.username || "BlogSphere user";
      return `<button type="button" class="sch-convo" data-conversation="${esc(r.id)}" data-peer="${esc(peerId)}"><span class="sch-avatar">${esc(name.slice(0,1).toUpperCase())}</span><span class="sch-convo-info"><strong>${esc(name)}</strong><span>@${esc(p.username || "user")}</span></span></button>`;
    }).join("");
    box.querySelectorAll("[data-conversation]").forEach(b => b.addEventListener("click", () => openConversation(b.dataset.conversation,b.dataset.peer,b)));
    if (activeConversation) {
      const active = box.querySelector(`[data-conversation="${CSS.escape(activeConversation)}"]`);
      if (active) active.setAttribute("aria-current","true");
    }
  }

  async function openConversation(conversationId, peerId, button) {
    activeConversation = conversationId; activePeer = peerId;
    document.querySelectorAll(".sch-convo").forEach(b => b.removeAttribute("aria-current"));
    button?.setAttribute("aria-current","true");
    const { data: profile } = await db.from("social_profiles").select("display_name,username").eq("id",peerId).maybeSingle();
    const name = profile?.display_name || profile?.username || "Conversation";
    $("sch-chat-head").innerHTML = `<div><h2>${esc(name)}</h2><p>@${esc(profile?.username || "user")} · Private one-to-one chat</p></div>`;
    $("sch-send-form").hidden = false;
    await loadMessages();
  }

  async function loadMessages() {
    if (!activeConversation) return;
    const box = $("sch-messages");
    const { data, error } = await db.from("social_messages").select("id,sender_id,recipient_id,body,created_at,read_at").eq("conversation_id",activeConversation).order("created_at",{ascending:true}).limit(300);
    if (error) { box.innerHTML = `<p class="sch-empty">${esc(errText(error))}</p>`; return; }
    if (!data?.length) { box.innerHTML = '<p class="sch-empty">This chat is ready. Send the first message.</p>'; return; }
    box.innerHTML = data.map(m => `<div class="sch-bubble ${m.sender_id === user.id ? "mine" : ""}">${esc(m.body)}<time>${new Date(m.created_at).toLocaleString()}</time></div>`).join("");
    box.scrollTop = box.scrollHeight;
    const unread = data.filter(m => m.recipient_id === user.id && !m.read_at).map(m => m.id);
    if (unread.length) await db.from("social_messages").update({read_at:new Date().toISOString()}).in("id",unread);
  }

  $("sch-new-form").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("sch-new-msg"); say(msg,"Checking connection...");
    const username = $("sch-username").value.trim().replace(/^@/,"").toLowerCase();
    if (!/^[a-z0-9_.-]{3,30}$/.test(username)) { say(msg,"Enter a valid username."); return; }
    const { data: target, error: targetError } = await db.from("social_profiles").select("id,display_name,username").eq("username",username).maybeSingle();
    if (targetError || !target) { say(msg,targetError ? errText(targetError) : "Profile not found or not visible to your account."); return; }
    if (target.id === user.id) { say(msg,"You cannot start a chat with yourself."); return; }
    const {data:blocked}=await db.from("social_blocks").select("blocked_id").eq("blocker_id",user.id).eq("blocked_id",target.id).maybeSingle();
    if(blocked){say(msg,"You have blocked this user. Unblock them before starting a chat.");return;}
    const { data: follow, error: followError } = await db.from("social_follows").select("status").eq("follower_id",user.id).eq("following_id",target.id).maybeSingle();
    if (followError) { say(msg,errText(followError)); return; }
    if (follow?.status !== "accepted") { say(msg,"You can start a chat only with a user you already follow (accepted follow)."); return; }
    const [userOne,userTwo] = orderedPair(target.id);
    const { data: existing, error: findError } = await db.from("social_conversations").select("id").eq("user_one",userOne).eq("user_two",userTwo).maybeSingle();
    if (findError) { say(msg,errText(findError)); return; }
    let convo = existing;
    if (!convo) {
      const { data: created, error: createError } = await db.from("social_conversations").insert({user_one:userOne,user_two:userTwo,started_by:user.id}).select("id").single();
      if (createError && createError.code !== "23505") { say(msg,errText(createError)); return; }
      if (created) convo = created;
      else {
        const { data: retry } = await db.from("social_conversations").select("id").eq("user_one",userOne).eq("user_two",userTwo).maybeSingle();
        convo = retry;
      }
    }
    if (!convo) { say(msg,"Could not open chat. Please refresh and try again."); return; }
    say(msg,"Chat opened."); $("sch-username").value = "";
    await loadConversations();
    const btn = document.querySelector(`[data-conversation="${CSS.escape(convo.id)}"]`);
    await openConversation(convo.id,target.id,btn);
  });

  $("sch-send-form").addEventListener("submit", async e => {
    e.preventDefault();
    const field = $("sch-message"), body = field.value.trim(), msg = $("sch-send-msg");
    if (!activeConversation || !activePeer || !body) return;
    const {data:blocked}=await db.from("social_blocks").select("blocked_id").eq("blocker_id",user.id).eq("blocked_id",activePeer).maybeSingle();
    if(blocked){say(msg,"You have blocked this user. Unblock them before sending messages.");return;}
    const { error } = await db.from("social_messages").insert({conversation_id:activeConversation,sender_id:user.id,recipient_id:activePeer,body});
    if (error) { say(msg,errText(error)); return; }
    field.value = ""; say(msg,""); await loadMessages();
  });

  $("sch-refresh").addEventListener("click", async () => { await loadConversations(); await loadMessages(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && user) { loadConversations(); loadMessages(); } });
  start().catch(e => say(status,errText(e)));
})();
