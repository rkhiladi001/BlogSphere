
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

const db = window.supabase.createClient(
  cfg.SUPABASE_URL,
  cfg.SUPABASE_ANON_KEY
);

const $ = (id) => document.getElementById(id);

const statusBox = $("p5Status");
const appBox = $("p5App");

let users = [];
let logs = [];
let overview = {};
let settings = {};
let publicLinksState = [];
let vaultRecordsCache = [];
const WEBSITE_ARCHIVE_BUCKET = "rk-super-admin-website-archives";
const WEBSITE_ARCHIVE_PREFIX = "archives";
const MAX_WEBSITE_ZIP_BYTES = 100 * 1024 * 1024;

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

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = String(value ?? "");
  else console.warn(`[Phase 5] Missing element: #${id}`);
}

function message(text) {
  if (!statusBox) {
    console.error("[Phase 5] #p5Status is missing:", text);
    return;
  }
  statusBox.hidden = false;
  statusBox.textContent = String(text ?? "");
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
      if (appBox) appBox.hidden = true;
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
      if (appBox) appBox.hidden = true;
      message("Access denied. Super Admin permission is required.");
      return;
    }

    if (appBox) appBox.hidden = false;
    hideMessage();

    setText("p5Year", new Date().getFullYear());

    setupNavigation();
    setupEvents();
    setupThemePicker();

    await loadOverview();
    await loadUsers();
    await loadLogs();
    await loadSettings();

  } catch (error) {
    if (appBox) appBox.hidden = true;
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
      if (section === "vault") {
        loadVaultRecords();
        loadWebsiteArchives();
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
  $("p5SaveColors").addEventListener("click", saveColors);
  $("p5AddPublicLink").addEventListener("click", addPublicLink);
  $("p5SavePublicLinks").addEventListener("click", savePublicLinks);
  $("p5VaultAdd").addEventListener("click", addVaultRecord);
  $("p5VaultRefresh").addEventListener("click", loadVaultRecords);
  $("p5BackupUpload").addEventListener("click", uploadWebsiteZip);
  $("p5BackupRefresh").addEventListener("click", loadWebsiteArchives);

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

    setText("p5UsersCount", overview.users ?? 0);
    setText("p5PostsCount", overview.posts ?? 0);
    setText("p5PublishedCount", overview.published_posts ?? 0);
    setText("p5PendingCount", overview.pending_posts ?? 0);
    setText("p5CategoriesCount", overview.categories ?? 0);
    setText("p5CommentsCount", overview.comments ?? 0);
    setText("p5AdminsCount", overview.admins ?? 0);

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
}

async function saveColors(){
  try{
    for(const [id,key] of [["p5HeaderColor","header_color"],["p5FooterColor","footer_color"],["p5TextColor","text_color"],["p5BackgroundColor","background_color"],["p5PrimaryColor","primary_color"]]){
      await saveSiteSetting(key,$(id).value);
    }
    message("Colors saved. Refresh website pages to see the changes.");
  }catch(e){message("Color save error: "+e.message);}
}

function normalizePublicLinks(value) {
  let links = value;
  if (typeof links === "string") {
    try { links = JSON.parse(links); }
    catch {
      const text = links.trim();
      if (/^https?:\/\//i.test(text)) {
        try { links = [{ title: new URL(text).hostname, url: text }]; }
        catch { links = []; }
      } else links = [];
    }
  }
  if (links && !Array.isArray(links) && typeof links === "object") {
    links = [links];
  }
  if (!Array.isArray(links)) return [];
  return links.filter(item => item && typeof item.title === "string" && typeof item.url === "string")
    .map(item => ({ title: item.title.trim(), url: item.url.trim() }))
    .filter(item => item.title && /^https?:\/\//i.test(item.url));
}

function renderPublicLinkEditor() {
  const host = $("p5PublicLinkList");
  if (!host) return;
  if (!publicLinksState.length) {
    host.innerHTML = '<p class="p5-empty-note">No public links added yet.</p>';
    return;
  }
  host.innerHTML = publicLinksState.map((link, index) => `
    <div class="p5-public-link-row">
      <div><strong>${escapeHTML(link.title)}</strong><br><a href="${escapeHTML(link.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(link.url)}</a></div>
      <button type="button" class="btn danger" data-public-link-remove="${index}">Remove</button>
    </div>
  `).join("");
  host.querySelectorAll("[data-public-link-remove]").forEach(button => {
    button.addEventListener("click", () => {
      publicLinksState.splice(Number(button.dataset.publicLinkRemove), 1);
      renderPublicLinkEditor();
    });
  });
}

function addPublicLink() {
  const titleInput = $("p5PublicLinkTitle");
  const urlInput = $("p5PublicLinkUrl");
  const title = titleInput.value.trim();
  const url = urlInput.value.trim();
  if (!title) { message("Enter a title for the public link."); titleInput.focus(); return; }
  let parsed;
  try { parsed = new URL(url); }
  catch { message("Enter a valid complete URL, including https://"); urlInput.focus(); return; }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    message("Only HTTP or HTTPS website links are allowed."); return;
  }
  if (publicLinksState.some(link => link.url.toLowerCase() === parsed.href.toLowerCase())) {
    message("This public link is already in the list."); return;
  }
  publicLinksState.push({ title, url: parsed.href });
  titleInput.value = "";
  urlInput.value = "";
  renderPublicLinkEditor();
  message("Link added to the list. Press Save Public Links to publish it.");
}

async function savePublicLinks() {
  try {
    if (publicLinksState.some(link => !link.title || !/^https?:\/\//i.test(link.url))) {
      throw new Error("A link has an invalid title or URL.");
    }
    await saveSiteSetting("public_links", publicLinksState);
    settings.public_links = publicLinksState;
    if (window.RK_HEADER?.refresh) await window.RK_HEADER.refresh();
    message("Public links saved and published to the website footer.");
  } catch (error) {
    message("Public links save failed: " + error.message);
    console.error("Public links save error:", error);
  }
}

async function loadVaultRecords() {
  const host = $("p5VaultRecords");
  if (!host) return;
  host.textContent = "Loading private vault...";
  try {
    const { data, error } = await db.from("super_admin_vault")
      .select("id,title,url,login_id,password_value,notes,created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    vaultRecordsCache = data || [];
    if (!vaultRecordsCache.length) {
      host.innerHTML = '<p class="p5-empty-note">Private vault is ready. No records saved yet.</p>';
      return;
    }
    host.innerHTML = vaultRecordsCache.map(record => `
      <article class="p5-vault-record">
        <div class="p5-vault-record-head">
          <strong>${escapeHTML(record.title)}</strong>
          <small>${escapeHTML(formatDate(record.created_at))}</small>
        </div>
        <p><a href="${escapeHTML(record.url || "#")}" target="_blank" rel="noopener noreferrer">${escapeHTML(record.url || "No URL")}</a></p>
        <p><b>Login:</b> <span>${escapeHTML(record.login_id || "Not set")}</span>
          <button type="button" class="btn small secondary" data-vault-copy-login="${escapeHTML(record.id)}">Copy ID</button></p>
        <p><b>Password:</b> <code data-vault-password="${escapeHTML(record.id)}">••••••••</code>
          <button type="button" class="btn small secondary" data-vault-toggle="${escapeHTML(record.id)}">Show</button>
          <button type="button" class="btn small secondary" data-vault-copy-password="${escapeHTML(record.id)}">Copy</button></p>
        ${record.notes ? `<p>${escapeHTML(record.notes)}</p>` : ""}
        <button type="button" class="btn danger" data-vault-delete="${escapeHTML(record.id)}">Delete Record</button>
      </article>
    `).join("");

    host.querySelectorAll("[data-vault-toggle]").forEach(button => {
      button.addEventListener("click", () => {
        const record = vaultRecordsCache.find(item => item.id === button.dataset.vaultToggle);
        const target = host.querySelector(`[data-vault-password="${CSS.escape(button.dataset.vaultToggle)}"]`);
        if (!record || !target) return;
        const visible = button.dataset.visible === "true";
        target.textContent = visible ? "••••••••" : (record.password_value || "Not set");
        button.dataset.visible = visible ? "false" : "true";
        button.textContent = visible ? "Show" : "Hide";
      });
    });
    host.querySelectorAll("[data-vault-copy-login]").forEach(button => {
      button.addEventListener("click", async () => {
        const record = vaultRecordsCache.find(item => item.id === button.dataset.vaultCopyLogin);
        try { await navigator.clipboard.writeText(record?.login_id || ""); message("Login ID copied."); }
        catch { message("Clipboard unavailable on this device."); }
      });
    });
    host.querySelectorAll("[data-vault-copy-password]").forEach(button => {
      button.addEventListener("click", async () => {
        const record = vaultRecordsCache.find(item => item.id === button.dataset.vaultCopyPassword);
        try { await navigator.clipboard.writeText(record?.password_value || ""); message("Password copied."); }
        catch { message("Clipboard unavailable on this device."); }
      });
    });
    host.querySelectorAll("[data-vault-delete]").forEach(button => {
      button.addEventListener("click", async () => {
        if (!confirm("Permanently delete this private vault record?")) return;
        const { error } = await db.from("super_admin_vault").delete().eq("id", button.dataset.vaultDelete);
        if (error) { message("Vault delete failed: " + error.message); return; }
        message("Private vault record deleted.");
        await loadVaultRecords();
      });
    });
  } catch (error) {
    host.innerHTML = `<p class="p5-error-note">Vault unavailable: ${escapeHTML(error.message)}. Run the supplied SQL setup and check the Super Admin RLS policy.</p>`;
    console.error("Private vault loading error:", error);
  }
}

async function addVaultRecord() {
  try {
    const title = $("p5VaultTitle").value.trim();
    const url = $("p5VaultUrl").value.trim();
    const login = $("p5VaultLogin").value.trim();
    const password = $("p5VaultPassword").value;
    const notes = $("p5VaultNotes").value.trim();
    if (!title) throw new Error("Website / Account name is required.");
    let parsedUrl;
    try { parsedUrl = new URL(url); } catch { throw new Error("Enter a valid URL starting with https://"); }
    if (!["https:", "http:"].includes(parsedUrl.protocol)) throw new Error("Only HTTP or HTTPS URLs are allowed.");
    const { error } = await db.from("super_admin_vault").insert({
      title, url: parsedUrl.href, login_id: login || null,
      password_value: password || null, notes: notes || null
    });
    if (error) throw error;
    ["p5VaultTitle", "p5VaultUrl", "p5VaultLogin", "p5VaultPassword", "p5VaultNotes"].forEach(id => { $(id).value = ""; });
    message("Private vault record saved.");
    await loadVaultRecords();
  } catch (error) {
    message("Vault save failed: " + error.message + ". Run the private vault SQL migration if the table/policies are missing.");
    console.error("Private vault save error:", error);
  }
}

function formatFileSize(bytes) {
  if (!Number.isFinite(Number(bytes))) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let size = Number(bytes), index = 0;
  while (size >= 1024 && index < units.length - 1) { size /= 1024; index++; }
  return `${size.toFixed(index ? 1 : 0)} ${units[index]}`;
}

async function loadWebsiteArchives() {
  const host = $("p5BackupList");
  if (!host) return;
  const status = $("p5BackupStatus");
  if (status) status.textContent = "Loading private ZIP backups...";
  try {
    const { data, error } = await db.storage.from(WEBSITE_ARCHIVE_BUCKET)
      .list(WEBSITE_ARCHIVE_PREFIX, {
        limit: 100,
        sortBy: { column: "created_at", order: "desc" }
      });
    if (error) throw error;
    const files = (data || []).filter(item => item.name && item.id !== null);
    if (!files.length) {
      host.innerHTML = '<p class="p5-empty-note">No website ZIP backups uploaded yet.</p>';
      if (status) status.textContent = "Private ZIP storage connected.";
      return;
    }
    host.innerHTML = files.map(file => `
      <div class="p5-backup-row">
        <div><strong>${escapeHTML(file.name)}</strong><small>${escapeHTML(formatFileSize(file.metadata?.size))} · ${escapeHTML(formatDate(file.created_at))}</small></div>
        <div class="p5-backup-actions">
          <button type="button" class="btn secondary" data-backup-download="${escapeHTML(file.name)}">Download</button>
          <button type="button" class="btn danger" data-backup-delete="${escapeHTML(file.name)}">Delete</button>
        </div>
      </div>
    `).join("");
    host.querySelectorAll("[data-backup-download]").forEach(button => {
      button.addEventListener("click", async () => {
        try {
          const path = `${WEBSITE_ARCHIVE_PREFIX}/${button.dataset.backupDownload}`;
          const { data: signed, error: signedError } = await db.storage.from(WEBSITE_ARCHIVE_BUCKET).createSignedUrl(path, 60, { download: true });
          if (signedError) throw signedError;
          const anchor = document.createElement("a");
          anchor.href = signed.signedUrl;
          anchor.target = "_blank";
          anchor.rel = "noopener noreferrer";
          document.body.appendChild(anchor); anchor.click(); anchor.remove();
        } catch (error) { message("ZIP download failed: " + error.message); }
      });
    });
    host.querySelectorAll("[data-backup-delete]").forEach(button => {
      button.addEventListener("click", async () => {
        if (!confirm(`Permanently delete ${button.dataset.backupDelete}?`)) return;
        try {
          const path = `${WEBSITE_ARCHIVE_PREFIX}/${button.dataset.backupDelete}`;
          const { error: removeError } = await db.storage.from(WEBSITE_ARCHIVE_BUCKET).remove([path]);
          if (removeError) throw removeError;
          if (status) status.textContent = "ZIP backup deleted.";
          await loadWebsiteArchives();
        } catch (error) { message("ZIP delete failed: " + error.message); }
      });
    });
    if (status) status.textContent = `${files.length} private ZIP backup(s) found.`;
  } catch (error) {
    host.innerHTML = `<p class="p5-error-note">ZIP storage unavailable: ${escapeHTML(error.message)}. Run the supplied ZIP Vault SQL migration and check Storage policies.</p>`;
    if (status) status.textContent = "Private ZIP storage is not ready.";
    console.error("Website ZIP listing error:", error);
  }
}

async function uploadWebsiteZip() {
  const input = $("p5BackupZip");
  const file = input.files?.[0];
  const status = $("p5BackupStatus");
  try {
    if (!file) throw new Error("Choose a .zip file first.");
    if (!/\.zip$/i.test(file.name)) throw new Error("Only .zip files are allowed.");
    if (file.size > MAX_WEBSITE_ZIP_BYTES) throw new Error("ZIP file must be 100 MB or smaller.");
    if (file.size === 0) throw new Error("Selected ZIP file is empty.");
    if (status) status.textContent = "Uploading ZIP to private storage...";
    const safeName = file.name.normalize("NFKC").replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^\.+/, "").slice(-120);
    const path = `${WEBSITE_ARCHIVE_PREFIX}/${Date.now()}_${safeName || "website-backup.zip"}`;
    const { error } = await db.storage.from(WEBSITE_ARCHIVE_BUCKET).upload(path, file, {
      upsert: false,
      contentType: "application/zip",
      cacheControl: "0"
    });
    if (error) throw error;
    input.value = "";
    if (status) status.textContent = "Website ZIP uploaded privately.";
    message("Website ZIP backup uploaded. Only Super Admin can access it.");
    await loadWebsiteArchives();
  } catch (error) {
    if (status) status.textContent = "ZIP upload failed: " + error.message;
    message("ZIP upload failed: " + error.message);
    console.error("Website ZIP upload error:", error);
  }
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
    publicLinksState = normalizePublicLinks(settings.public_links || []);
    renderPublicLinkEditor();
    if(settings.site_logo_url)$("p5LogoPreview").innerHTML=`<img src="${escapeHTML(settings.site_logo_url)}" alt="Current logo" style="max-width:240px;max-height:120px;object-fit:contain">`;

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
    if (appBox) appBox.hidden = true;
    message("You are signed out. Please log in again.");
  }

});

/* START */

initialize();

})();
  
