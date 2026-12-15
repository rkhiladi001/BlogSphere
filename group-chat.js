(() => {
"use strict";
const $=id=>document.getElementById(id), db=window.getRKSupabaseClient?.();
let user=null, activeGroup=null, activeGroupName="", activeRole="member";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const say=(id,t)=>{const n=$(id);if(n)n.textContent=t;};
const err=e=>e?.message||"Something went wrong.";
async function start(){
 if(!db){say("sg-status","Supabase configured nahi hai. config.js check karein.");return;}
 const {data,error}=await db.auth.getSession();if(error)throw error;user=data.session?.user;
 if(!user){say("sg-status","Group Chats use karne ke liye login karein.");return;}
 const {error:check}=await db.from("social_groups").select("id").limit(1);
 if(check){say("sg-status","Phase 3 Group Chat database setup verify karein: "+err(check));return;}
 $("sg-status").hidden=true;$("sg-app").hidden=false;
 await Promise.all([loadGroups(),loadInvitations()]);
}
async function loadGroups(){
 const box=$("sg-groups");box.innerHTML='<p class="sg-empty">Loading groups...</p>';
 const {data:members,error}=await db.from("social_group_members").select("group_id,role,status").eq("user_id",user.id).eq("status","accepted");
 if(error){box.innerHTML=`<p class="sg-empty">${esc(err(error))}</p>`;return;}
 const ids=(members||[]).map(x=>x.group_id);if(!ids.length){box.innerHTML='<p class="sg-empty">You have not joined any groups yet.</p>';return;}
 const {data:groups,error:ge}=await db.from("social_groups").select("id,name,description,created_by,created_at").in("id",ids).order("created_at",{ascending:false});
 if(ge){box.innerHTML=`<p class="sg-empty">${esc(err(ge))}</p>`;return;}
 const roleMap=new Map(members.map(x=>[x.group_id,x.role]));
 box.innerHTML=(groups||[]).map(g=>`<button type="button" class="sg-group" data-group="${esc(g.id)}"><strong>${esc(g.name)}</strong><small>${esc(g.description||"Group chat")} · ${esc(roleMap.get(g.id)||"member")}</small></button>`).join("")||'<p class="sg-empty">No groups found.</p>';
 box.querySelectorAll("[data-group]").forEach(b=>b.addEventListener("click",()=>openGroup(b.dataset.group,b)));
 if(activeGroup){const b=box.querySelector(`[data-group="${CSS.escape(activeGroup)}"]`);if(b)await openGroup(activeGroup,b);else resetChat();}
}
async function loadInvitations(){
 const box=$("sg-invitations");const {data,error}=await db.from("social_group_members").select("group_id,invited_by,created_at").eq("user_id",user.id).eq("status","invited");
 if(error){box.innerHTML=`<p class="sg-empty">${esc(err(error))}</p>`;return;}if(!data?.length){box.innerHTML='<p class="sg-empty">No pending invitations.</p>';return;}
 const ids=data.map(x=>x.group_id);const {data:groups}=await db.from("social_groups").select("id,name,description").in("id",ids);const gm=new Map((groups||[]).map(g=>[g.id,g]));
 box.innerHTML=data.map(i=>{const g=gm.get(i.group_id);if(!g)return "";return `<div class="sg-invite"><div><strong>${esc(g.name)}</strong><small>${esc(g.description||"Group invitation")}</small></div><div class="sg-actions"><button class="sg-btn" data-accept="${esc(i.group_id)}">Accept</button><button class="sg-btn sg-muted" data-decline="${esc(i.group_id)}">Decline</button></div></div>`;}).join("");
 box.querySelectorAll("[data-accept]").forEach(b=>b.addEventListener("click",()=>respondInvite(b.dataset.accept,"accepted")));
 box.querySelectorAll("[data-decline]").forEach(b=>b.addEventListener("click",()=>respondInvite(b.dataset.decline,"declined")));
}
async function respondInvite(groupId,status){const {error}=await db.from("social_group_members").update({status,joined_at:status==="accepted"?new Date().toISOString():null}).eq("group_id",groupId).eq("user_id",user.id);if(error){alert(err(error));return;}await loadInvitations();await loadGroups();}
async function openGroup(id,button){
 activeGroup=id;document.querySelectorAll(".sg-group").forEach(b=>b.removeAttribute("aria-current"));button?.setAttribute("aria-current","true");
 const [{data:g,error:ge},{data:m,error:me}]=await Promise.all([db.from("social_groups").select("id,name,description,created_by").eq("id",id).single(),db.from("social_group_members").select("role,status").eq("group_id",id).eq("user_id",user.id).eq("status","accepted").maybeSingle()]);
 if(ge||me||!m){say("sg-send-msg",err(ge||me)||"You are not an active group member.");return;}
 activeGroupName=g.name;activeRole=m.role;$("sg-chat-head").innerHTML=`<div><h2>${esc(g.name)}</h2><p>${esc(g.description||"Group conversation")} · ${esc(m.role)}</p></div>`;
 $("sg-chat-tools").hidden=false;$("sg-send-form").hidden=false;await loadMessages();
}
async function loadMessages(){if(!activeGroup)return;const box=$("sg-messages");const {data,error}=await db.from("social_group_messages").select("id,group_id,sender_id,body,created_at").eq("group_id",activeGroup).order("created_at",{ascending:true}).limit(300);
 if(error){box.innerHTML=`<p class="sg-empty">${esc(err(error))}</p>`;return;}if(!data?.length){box.innerHTML='<p class="sg-empty">This group is ready. Send the first message.</p>';return;}
 const ids=[...new Set(data.map(x=>x.sender_id))];const {data:profiles}=await db.from("social_profiles").select("id,display_name,username").in("id",ids);const pm=new Map((profiles||[]).map(p=>[p.id,p]));
 box.innerHTML=data.map(m=>{const p=pm.get(m.sender_id);const name=p?.display_name||p?.username||"Member";return `<div class="sg-bubble ${m.sender_id===user.id?"mine":""}">${m.sender_id!==user.id?`<strong>${esc(name)}</strong><br>`:""}${esc(m.body)}<time>${new Date(m.created_at).toLocaleString()}</time></div>`;}).join("");box.scrollTop=box.scrollHeight;
}
async function showMembers(){if(!activeGroup)return;const box=$("sg-members");box.hidden=!box.hidden;if(box.hidden)return;box.innerHTML='<p class="sg-empty">Loading members...</p>';
 const {data,error}=await db.from("social_group_members").select("user_id,role,status").eq("group_id",activeGroup).eq("status","accepted");if(error){box.textContent=err(error);return;}const ids=(data||[]).map(x=>x.user_id);const {data:ps}=await db.from("social_profiles").select("id,display_name,username").in("id",ids);const pm=new Map((ps||[]).map(p=>[p.id,p]));
 box.innerHTML=(data||[]).map(m=>{const p=pm.get(m.user_id);return `<div class="sg-member"><span>${esc(p?.display_name||p?.username||"Member")} · ${esc(m.role)}</span>${activeRole==="admin"&&m.user_id!==user.id?`<button class="sg-btn sg-muted" data-remove="${esc(m.user_id)}">Remove</button>`:""}</div>`;}).join("");box.querySelectorAll("[data-remove]").forEach(b=>b.addEventListener("click",()=>removeMember(b.dataset.remove)));
}
async function removeMember(id){if(!confirm("Is member ko group se remove karein?"))return;const {error}=await db.from("social_group_members").delete().eq("group_id",activeGroup).eq("user_id",id);if(error){alert(err(error));return;}await showMembers();}
$("sg-create-form").addEventListener("submit",async e=>{e.preventDefault();say("sg-create-msg","Creating group...");const name=$("sg-name").value.trim(),description=$("sg-description").value.trim();if(!name){say("sg-create-msg","Group name required.");return;}const {data,error}=await db.from("social_groups").insert({name,description,created_by:user.id}).select("id").single();if(error){say("sg-create-msg",err(error));return;}say("sg-create-msg","Group created.");$("sg-create-form").reset();await loadGroups();const b=document.querySelector(`[data-group="${CSS.escape(data.id)}"]`);if(b)await openGroup(data.id,b);});
$("sg-send-form").addEventListener("submit",async e=>{e.preventDefault();const field=$("sg-message"),body=field.value.trim();if(!activeGroup||!body)return;say("sg-send-msg","Sending...");const {error}=await db.from("social_group_messages").insert({group_id:activeGroup,sender_id:user.id,body});if(error){say("sg-send-msg",err(error));return;}field.value="";say("sg-send-msg","");await loadMessages();});
$("sg-invite-btn").addEventListener("click",async()=>{if(!activeGroup)return;const username=prompt("Jise invite karna hai uska BlogSphere username likhein:");if(!username)return;const clean=username.trim().replace(/^@/,"").toLowerCase();const {data:p,error:pe}=await db.from("social_profiles").select("id,display_name,username").eq("username",clean).maybeSingle();if(pe||!p){alert(pe?err(pe):"User profile nahi mila.");return;}if(p.id===user.id){alert("Aap khud ko invite nahi kar sakte.");return;}const {data:f}=await db.from("social_follows").select("status").eq("follower_id",user.id).eq("following_id",p.id).maybeSingle();if(f?.status!=="accepted"){alert("Sirf accepted followers/connections ko invite kar sakte hain.");return;}const {error}=await db.from("social_group_members").insert({group_id:activeGroup,user_id:p.id,role:"member",status:"invited",invited_by:user.id});alert(error?err(error):"Group invitation sent.");});
$("sg-members-btn").addEventListener("click",showMembers);$("sg-refresh").addEventListener("click",async()=>{await loadGroups();await loadInvitations();await loadMessages();});document.addEventListener("visibilitychange",()=>{if(!document.hidden&&user){loadGroups();loadInvitations();loadMessages();}});
function resetChat(){activeGroup=null;$("sg-chat-head").innerHTML="<div><h2>Select a group</h2><p>Choose a group to view its conversation.</p></div>";$("sg-chat-tools").hidden=true;$("sg-send-form").hidden=true;$("sg-messages").innerHTML='<p class="sg-empty">Select a group or create one.</p>';}
start().catch(e=>say("sg-status",err(e)));
})();