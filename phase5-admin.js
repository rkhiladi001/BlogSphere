
/* =====================================================
   RK BlogSphere Phase 5
   Super Admin Dashboard
===================================================== */

(() => {
"use strict";

const cfg = window.BLOGSPHERE_CONFIG || {};

if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
  const status = document.getElementById("p5Status");
  if (status) status.textContent = "Supabase configuration missing.";
  return;
}

const db = typeof window.getRKSupabaseClient === "function"
  ? window.getRKSupabaseClient()
  : (window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY));

const $ = (id) => document.getElementById(id);

const statusBox = $("p5Status");
const appBox = $("p5App");

let users = [];
let logs = [];
let overview = {};
let settings = {};

const roles = [
  "user",
  "reader",
  "contributor",
  "author",
  "editor",
  "admin"
];

function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function message(text) {
  if (!statusBox) { console.info("RK BlogSphere Admin:", text); return; }
  statusBox.hidden = false;
  statusBox.textContent = text;
}

function hideMessage() {
  if (statusBox) statusBox.hidden = true;
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString();
}

async function rpc(name, args = {}) {
  const { data, error } = await db.rpc(name, args);

  if (error) {
    throw error;
  }

  return data;
}

/* AUTH AND SUPER ADMIN CHECK */

async function initialize() {
  try {
    message("Checking login and Super Admin permissions...");

    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError) throw sessionError;

    if (!sessionData.session) {
      appBox.hidden = true;
      message("Please log in first. Return to the homepage and sign in.");
      return;
    }

    const { data: currentProfile, error: profileError } = await db
      .from("profiles")
      .select("role")
      .eq("id", sessionData.session.user.id)
      .maybeSingle();

    if (profileError) throw profileError;
    const isSuperAdmin = currentProfile?.role === "super_admin";

    if (!isSuperAdmin) {
      appBox.hidden = true;
      message("Access denied. Super Admin permission is required.");
      return;
    }

    appBox.hidden = false;
    hideMessage();

    if ($("p5Year")) $("p5Year").textContent = new Date().getFullYear();

    setupNavigation();
    setupEvents();
    setupThemePicker();

    await loadOverview();
    await loadUsers();
    await loadLogs();
    await loadSettings();
    $("p5UploadSourceZip")?.addEventListener("click", uploadSourceBackup);
    await loadSourceBackups();

  } catch (error) {
    appBox.hidden = true;
    message("Phase 5 error: " + error.message);
    console.error(error);
  }
}

/* NAVIGATION */

function setupNavigation() {
  document.querySelectorAll(".p5-nav").forEach(button => {
    button.addEventListener("click", () => {
      const section = button.dataset.section;

      document.querySelectorAll(".p5-nav").forEach(nav => {
        nav.classList.remove("active");
      });

      button.classList.add("active");

      document.querySelectorAll(".p5-section").forEach(panel => {
        panel.hidden = true;
      });

      const target = $("p5-" + section);

      if (target) target.hidden = false;

      if (section === "admins") {
        renderAdmins();
      }
    });
  });
}

/* EVENTS */

function setupEvents() {

  $("p5RefreshOverview").addEventListener("click", loadOverview);

  $("p5RefreshLogs").addEventListener("click", loadLogs);

  $("p5CheckSystem").addEventListener("click", checkSystem);

  $("p5LoadSettings").addEventListener("click", loadSettings);
  $("p5UploadLogo").addEventListener("click", uploadLogo);
  $("p5SaveTheme").addEventListener("click", saveTheme);
  $("p5SaveColors")?.addEventListener("click", saveColors);
  $("p5SavePublicLinks")?.addEventListener("click", savePublicLinks);
  $("p5VaultAdd")?.addEventListener("click", addVaultRecord);
  $("p5SaveSiteUpdates")?.addEventListener("click", saveSiteUpdates);
  $("p5SaveRunningMessage")?.addEventListener("click", saveRunningMessage);
  $("p5SavePopupAd")?.addEventListener("click", savePopupAd);

  $("p5OpenUsers").addEventListener("click", () => {
    document.querySelector('[data-section="users"]').click();
  });

  $("p5UserSearch").addEventListener("input", renderUsers);

  document.querySelectorAll("[data-setting]").forEach(button => {
    button.addEventListener("click", () => {
      saveSetting(button.dataset.setting);
    });
  });
}

/* OVERVIEW */

async function loadOverview() {
  try {
    const data = await rpc("p5_get_overview");

    overview = data || {};

    $("p5UsersCount").textContent = overview.users ?? 0;
    $("p5PostsCount").textContent = overview.posts ?? 0;
    $("p5PublishedCount").textContent = overview.published_posts ?? 0;
    $("p5PendingCount").textContent = overview.pending_posts ?? 0;
    $("p5CategoriesCount").textContent = overview.categories ?? 0;
    $("p5CommentsCount").textContent = overview.comments ?? 0;
    $("p5AdminsCount").textContent = overview.admins ?? 0;

  } catch (error) {
    message("Overview error: " + error.message);
  }
}

/* USERS */

async function loadUsers() {
  try {
    users = await rpc("p5_get_users") || [];
    renderUsers();
    renderAdmins();
  } catch (error) {
    message("User loading error: " + error.message);
  }
}

function renderUsers() {
  const search = $("p5UserSearch").value.toLowerCase().trim();

  const filtered = users.filter(user => {
    const name = user.full_name || "";
    const email = user.email || "";
    const username = user.username || "";

    return (
      name.toLowerCase().includes(search) ||
      email.toLowerCase().includes(search) ||
      username.toLowerCase().includes(search)
    );
  });

  const tbody = $("p5UserTable");

  tbody.innerHTML = filtered.map(user => {

    const role = roles.includes(user.role) ? user.role : "user";

    const roleOptions = roles.map(r => `
      <option value="${escapeHTML(r)}"
        ${r === role ? "selected" : ""}>
        ${escapeHTML(r)}
      </option>
    `).join("");

    return `
      <tr>
        <td>
          ${escapeHTML(user.full_name || user.username || "Unnamed")}
        </td>

        <td>
          ${escapeHTML(user.email || "")}
        </td>

        <td>
          <select data-role-select="${escapeHTML(user.id)}">
            ${roleOptions}
          </select>
        </td>

        <td>
          ${escapeHTML(formatDate(user.created_at))}
        </td>

        <td>
          <button
            class="btn secondary"
            data-role-save="${escapeHTML(user.id)}">
            Save Role
          </button>
        </td>
      </tr>
    `;
  }).join("");

  tbody.querySelectorAll("[data-role-save]").forEach(button => {
    button.addEventListener("click", () => {
      updateRole(button.dataset.roleSave);
    });
  });
}

/* UPDATE ROLE */

async function updateRole(userId) {

  const select = document.querySelector(
    `[data-role-select="${CSS.escape(userId)}"]`
  );

  if (!select) return;

  const newRole = select.value;

  if (!roles.includes(newRole)) {
    message("Invalid role selected.");
    return;
  }

  if (!confirm("Change this user's role to " + newRole + "?")) {
    return;
  }

  try {
    message("Updating user role...");

    await rpc("p5_update_user_role", {
      p_user_id: userId,
      p_role: newRole
    });

    message("Role updated successfully.");

    await loadUsers();
    await loadOverview();
    await loadLogs();

  } catch (error) {
    message("Role update failed: " + error.message);
    console.error(error);
  }
}

/* ADMIN LIST */

function renderAdmins() {

  const adminUsers = users.filter(user =>
    ["admin", "super_admin"].includes(user.role)
  );

  $("p5AdminList").innerHTML = adminUsers.length
    ? adminUsers.map(user => `
        <div class="p5-system-item">
          <strong>
            ${escapeHTML(user.full_name || user.username || "User")}
          </strong>
          <br>
          ${escapeHTML(user.email || "")}
          <br>
          Role: ${escapeHTML(user.role)}
        </div>
      `).join("")
    : "<p>No admins found.</p>";
}

/* AUDIT LOGS */

async function loadLogs() {
  try {
    logs = await rpc("p5_get_audit_logs") || [];
    renderLogs();
  } catch (error) {
    message("Audit log error: " + error.message);
  }
}

function renderLogs() {

  const tbody = $("p5LogTable");

  tbody.innerHTML = logs.map(log => `
    <tr>
      <td>${escapeHTML(log.action)}</td>
      <td>${escapeHTML(log.target_id || "")}</td>
      <td>
        <pre>${escapeHTML(JSON.stringify(log.details || {}, null, 2))}</pre>
      </td>
      <td>${escapeHTML(formatDate(log.created_at))}</td>
    </tr>
  `).join("");
}

/* SETTINGS */

const uiThemes = [
 {id:"classic",name:"Classic",vars:{"--rk-bg":"#f7f8fc","--rk-primary":"#1d4ed8","--rk-surface":"#ffffff","--rk-text":"#172033"}},
 {id:"dark",name:"Dark",vars:{"--rk-bg":"#101827","--rk-primary":"#60a5fa","--rk-surface":"#1f2937","--rk-text":"#f3f4f6"}},
 {id:"ocean",name:"Ocean",vars:{"--rk-bg":"#eaf7fb","--rk-primary":"#087e8b","--rk-surface":"#ffffff","--rk-text":"#15354a"}},
 {id:"forest",name:"Forest",vars:{"--rk-bg":"#eef6ef","--rk-primary":"#26734d","--rk-surface":"#ffffff","--rk-text":"#183328"}},
 {id:"sunset",name:"Sunset",vars:{"--rk-bg":"#fff4ed","--rk-primary":"#e45b35","--rk-surface":"#ffffff","--rk-text":"#42251f"}},
 {id:"royal",name:"Royal",vars:{"--rk-bg":"#f3efff","--rk-primary":"#6842c2","--rk-surface":"#ffffff","--rk-text":"#2b2145"}},
 {id:"rose",name:"Rose",vars:{"--rk-bg":"#fff1f5","--rk-primary":"#c83e75","--rk-surface":"#ffffff","--rk-text":"#4a2436"}},
 {id:"minimal",name:"Minimal",vars:{"--rk-bg":"#f5f5f5","--rk-primary":"#444444","--rk-surface":"#ffffff","--rk-text":"#222222"}},
 {id:"gold",name:"Gold",vars:{"--rk-bg":"#fbf7eb","--rk-primary":"#987313","--rk-surface":"#ffffff","--rk-text":"#3b321d"}},
 {id:"neon",name:"Neon",vars:{"--rk-bg":"#11121c","--rk-primary":"#a855f7","--rk-surface":"#222337","--rk-text":"#f8fafc"}}
];

async function saveSiteSetting(key,value){
  const {error}=await db.from("site_settings").upsert({key,value},{onConflict:"key"});
  if(error)throw error;
  if (window.RK_HEADER?.refresh) {
    try { await window.RK_HEADER.refresh(); } catch (refreshError) { console.warn("Header settings refresh failed:", refreshError); }
  }
}

async function saveColors(){
  try{
    for(const [id,key] of [["p5HeaderColor","header_color"],["p5FooterColor","footer_color"],["p5TextColor","text_color"],["p5BackgroundColor","background_color"],["p5PrimaryColor","primary_color"]]){
      await saveSiteSetting(key,$(id).value);
    }
    message("Colors saved. Refresh website pages to see the changes.");
  }catch(e){message("Color save error: "+e.message);}
}

async function savePublicLinks(){
  try{
    const raw=$("p5PublicLinks").value;
    const links=JSON.parse(raw);
    if(!Array.isArray(links))throw Error("Links must be a JSON array");
    for(const x of links){
      if(!x.title||!x.url||!/^https?:\/\//i.test(x.url))throw Error("Each link needs title and valid HTTP(S) URL");
    }
    await saveSiteSetting("public_links",links);
    message("Public links saved.");
  }catch(e){message("Public links error: "+e.message);}
}
function parseUpdatesText(raw) {
  return String(raw || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const divider = line.indexOf("|");
    if (divider < 1) throw new Error('Har update ka format "Title | Message" rakhein.');
    return { title: line.slice(0, divider).trim(), message: line.slice(divider + 1).trim(), created_at: new Date().toISOString() };
  }).filter(item => item.title && item.message);
}
async function saveSiteUpdates() {
  try {
    const updates = parseUpdatesText($("p5SiteUpdates")?.value);
    await saveSiteSetting("site_updates", updates);
    message("Website notifications saved.");
  } catch (error) { message("Notifications save failed: " + error.message); }
}
async function saveRunningMessage() {
  try {
    const value = $("p5RunningMessage")?.value.trim() || "";
    await saveSiteSetting("running_message", value);
    message("Running message saved.");
  } catch (error) { message("Running message save failed: " + error.message); }
}
async function savePopupAd() {
  try {
    const enabled = !!$("p5PopupEnabled")?.checked;
    const title = $("p5PopupTitle")?.value.trim() || "";
    const messageText = $("p5PopupMessage")?.value.trim() || "";
    const buttonText = $("p5PopupButtonText")?.value.trim() || "Learn more";
    const buttonURL = $("p5PopupButtonURL")?.value.trim() || "";
    const frequency = Math.max(1, Math.min(168, Number($("p5PopupFrequency")?.value) || 24));
    if (enabled && (!title || !messageText)) throw new Error("Enabled popup needs a title and message.");
    if (buttonURL && !/^https?:\/\//i.test(buttonURL)) throw new Error("Popup link must start with http:// or https://.");
    await saveSiteSetting("popup_ad", { enabled, title, message: messageText, button_text: buttonText, button_url: buttonURL, frequency_hours: frequency });
    message("Popup message ad settings saved.");
  } catch (error) { message("Popup ad save failed: " + error.message); }
}

async function loadVaultRecords(){try{const {data,error}=await db.from("super_admin_vault").select("id,title,url,login_id,password_value,notes,created_at").order("created_at",{ascending:false});if(error)throw error;$("p5VaultRecords").innerHTML=(data||[]).map(r=>`<div class="p5-setting"><b>${escapeHTML(r.title)}</b><p><a href="${escapeHTML(r.url||"#")}" target="_blank" rel="noopener noreferrer">${escapeHTML(r.url||"")}</a></p><p>Login: ${escapeHTML(r.login_id||"")}</p><p>Password: <code>${escapeHTML(r.password_value||"")}</code></p><p>${escapeHTML(r.notes||"")}</p><button type="button" data-vault-delete="${r.id}">Delete</button></div>`).join("");$("p5VaultRecords").querySelectorAll("[data-vault-delete]").forEach(b=>b.onclick=async()=>{if(!confirm("Delete this record?"))return;const {error}=await db.from("super_admin_vault").delete().eq("id",b.dataset.vaultDelete);if(error)message(error.message);else loadVaultRecords();});}catch(e){$("p5VaultRecords").textContent="Vault setup not completed: "+e.message;}}
async function addVaultRecord(){try{const title=$("p5VaultTitle").value.trim(),url=$("p5VaultUrl").value.trim(),login=$("p5VaultLogin").value.trim(),password=$("p5VaultPassword").value,notes=$("p5VaultNotes").value.trim();if(!title||!url)throw Error("Title and URL required");const {error}=await db.from("super_admin_vault").insert({title,url,login_id:login,password_value:password,notes});if(error)throw error;$("p5VaultTitle").value=$("p5VaultUrl").value=$("p5VaultLogin").value=$("p5VaultPassword").value=$("p5VaultNotes").value="";message("Private record saved.");loadVaultRecords();}catch(e){message("Vault save failed: "+e.message+" (SQL migration/RLS required)");}}

const SOURCE_BUCKET = "rk-source-backups";
async function verifySuperAdmin(){
  const {data:{user},error}=await db.auth.getUser(); if(error||!user) throw Error("Please sign in as Super Admin.");
  const {data,error:profileError}=await db.from("profiles").select("role").eq("id",user.id).single();
  if(profileError||data?.role!=="super_admin") throw Error("Only Super Admin can manage source backups.");
  return user;
}
async function loadSourceBackups(){
  const list=$("p5SourceBackupList"); if(!list)return;
  try{await verifySuperAdmin(); const {data,error}=await db.storage.from(SOURCE_BUCKET).list("",{limit:100,sortBy:{column:"created_at",order:"desc"}}); if(error)throw error;
    const files=(data||[]).filter(f=>f.name&&f.name.toLowerCase().endsWith(".zip"));
    list.innerHTML=files.length?files.map(f=>`<div class="p5-setting"><b>${escapeHTML(f.name)}</b><button type="button" data-source-download="${escapeHTML(f.name)}">Download ZIP</button></div>`).join(""):"No source ZIP backups uploaded yet.";
    list.querySelectorAll("[data-source-download]").forEach(btn=>btn.addEventListener("click",async()=>{try{await verifySuperAdmin();const {data,error}=await db.storage.from(SOURCE_BUCKET).createSignedUrl(btn.dataset.sourceDownload,60);if(error)throw error;const a=document.createElement("a");a.href=data.signedUrl;a.download=btn.dataset.sourceDownload;a.click();}catch(e){$("p5SourceBackupStatus").textContent=e.message;}}));
  }catch(e){$("p5SourceBackupStatus").textContent="Backup list unavailable: "+e.message+" (run the supplied SQL setup first).";}
}
async function uploadSourceBackup(){
  const status=$("p5SourceBackupStatus"),file=$("p5SourceZip")?.files?.[0];
  try{await verifySuperAdmin();if(!file)throw Error("Choose a ZIP file first.");if(!file.name.toLowerCase().endsWith(".zip")||file.type&&file.type!=="application/zip"&&file.type!=="application/x-zip-compressed")throw Error("Only ZIP files are allowed.");if(file.size>50*1024*1024)throw Error("ZIP must be 50 MB or smaller.");
    status.textContent="Uploading source backup...";const safe=file.name.replace(/[^a-z0-9._-]/gi,"_");const path=`${Date.now()}-${safe}`;const {error}=await db.storage.from(SOURCE_BUCKET).upload(path,file,{contentType:"application/zip",upsert:false});if(error)throw error;status.textContent="Source ZIP uploaded successfully.";$("p5SourceZip").value="";await loadSourceBackups();
  }catch(e){status.textContent="Upload failed: "+e.message;}
}

function setupThemePicker(){const grid=$("p5ThemeGrid"); if(!grid)return;grid.innerHTML=uiThemes.map(t=>`<label class="p5-theme-choice"><input type="radio" name="rkTheme" value="${t.id}"><span>${t.name}</span></label>`).join("");}
async function saveTheme(){const chosen=document.querySelector('input[name="rkTheme"]:checked');if(!chosen){message("Choose a design first.");return;}try{message("Saving UI theme...");await saveSiteSetting("ui_theme",chosen.value);message("Theme saved. It will be applied on supported pages.");}catch(e){message("Theme save failed: "+e.message);}}
async function uploadLogo(){
  const file=$("p5LogoFile").files?.[0];
  if(!file){message("Choose a logo file.");return;}
  if(file.size>2*1024*1024){message("Logo must be 2 MB or smaller.");return;}
  const allowed=["image/png","image/jpeg","image/webp","image/svg+xml"];
  if(!allowed.includes(file.type)){message("Upload PNG, JPG, WEBP or SVG logo.");return;}
  try{
    message("Uploading logo...");
    const {data:session}=await db.auth.getSession();
    if(!session.session)throw Error("Please log in again.");
    const ext=(file.name.split(".").pop()||"png").replace(/[^a-z0-9]/gi,"");
    const path=`site-logo-${Date.now()}.${ext}`;
    const up=await db.storage.from("rk-website-assets").upload(path,file,{upsert:true,contentType:file.type});
    if(up.error)throw up.error;
    const url=db.storage.from("rk-website-assets").getPublicUrl(path).data.publicUrl;
    await saveSiteSetting("site_logo_url",url);
    $("p5LogoPreview").innerHTML=`<img src="${escapeHTML(url)}" alt="Logo preview" style="max-width:240px;max-height:130px;object-fit:contain">`;
    if(window.RK_HEADER?.refresh)await window.RK_HEADER.refresh();
    message("Logo uploaded and saved. Header logo is updated.");
  }catch(e){message("Logo upload failed: "+e.message+" (rk-website-assets bucket/policies check karein)");}
}

async function loadSettings() {
  try {
    const {data:rows,error}=await db.from("site_settings").select("key,value");
    if(error)throw error;
    settings = Object.fromEntries((rows||[]).map(row=>[row.key,row.value]));

    $("p5SiteName").value = settings.site_name || "";
    $("p5SiteDescription").value = settings.site_description || "";
    $("p5ContactEmail").value = settings.contact_email || "";
    for(const [id,key] of [["p5HeaderColor","header_color"],["p5FooterColor","footer_color"],["p5TextColor","text_color"],["p5BackgroundColor","background_color"],["p5PrimaryColor","primary_color"]])if(settings[key])$(id).value=settings[key];
    let links=settings.public_links||[];
    if(typeof links==="string"){try{links=JSON.parse(links||"[]");}catch{links=[];}}
    $("p5PublicLinks").value=JSON.stringify(links,null,2);
    let updates = settings.site_updates || [];
    if (typeof updates === "string") { try { updates = JSON.parse(updates || "[]"); } catch { updates = []; } }
    $("p5SiteUpdates").value = Array.isArray(updates) ? updates.map(item => `${item.title || ""} | ${item.message || item.body || ""}`).join("\n") : "";
    $("p5RunningMessage").value = typeof settings.running_message === "string" ? settings.running_message : String(settings.running_message || "");
    let popup = settings.popup_ad || {};
    if (typeof popup === "string") { try { popup = JSON.parse(popup || "{}"); } catch { popup = {}; } }
    $("p5PopupEnabled").checked = popup.enabled === true;
    $("p5PopupTitle").value = popup.title || "";
    $("p5PopupMessage").value = popup.message || "";
    $("p5PopupButtonText").value = popup.button_text || "Learn more";
    $("p5PopupButtonURL").value = popup.button_url || "";
    $("p5PopupFrequency").value = popup.frequency_hours || 24;
    if(settings.site_logo_url)$("p5LogoPreview").innerHTML=`<img src="${escapeHTML(settings.site_logo_url)}" alt="Current logo" style="max-width:240px;max-height:120px;object-fit:contain">`;
    loadVaultRecords();

  } catch (error) {
    message("Settings error: " + error.message);
  }
}

async function saveSetting(key) {

  let value = "";

  if (key === "site_name") {
    value = $("p5SiteName").value.trim();
  }

  if (key === "site_description") {
    value = $("p5SiteDescription").value.trim();
  }

  if (key === "contact_email") {
    value = $("p5ContactEmail").value.trim();
  }

  if (!value) {
    message("Please enter a value before saving.");
    return;
  }

  if (key === "contact_email") {
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

    if (!validEmail) {
      message("Enter a valid contact email.");
      return;
    }
  }

  try {

    message("Saving setting...");

    await saveSiteSetting(key,value);

    message("Setting saved successfully.");

    await loadSettings();
    await loadLogs();

  } catch (error) {
    message("Setting save failed: " + error.message);
  }
}

/* SYSTEM STATUS */

async function checkSystem() {

  const resultBox = $("p5SystemResults");

  resultBox.innerHTML = "Checking system...";

  try {

    const data = await rpc("p5_system_check");

    resultBox.innerHTML = Object.entries(data).map(([key, value]) => {

      const ok = value === true || value === "connected";

      return `
        <div class="p5-system-item">
          <strong>${escapeHTML(key)}</strong>:

          <span class="${ok ? "p5-system-ok" : "p5-system-fail"}">
            ${escapeHTML(value)}
          </span>
        </div>
      `;
    }).join("");

  } catch (error) {

    resultBox.textContent = "System check failed: " + error.message;

  }
}

/* AUTH CHANGES */

db.auth.onAuthStateChange((event, session) => {

  if (event === "SIGNED_OUT" || !session) {
    appBox.hidden = true;
    message("You are signed out. Please log in again.");
  }

});

/* START */

initialize();

})();
  
