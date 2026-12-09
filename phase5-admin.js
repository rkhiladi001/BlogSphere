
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

const db = typeof window.getRKSupabaseClient === 'function'
  ? window.getRKSupabaseClient()
  : (window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY));

const $ = (id) => document.getElementById(id);

const statusBox = $("p5Status");
const appBox = $("p5App");

let users = [];
let logs = [];
let overview = {};
let settings = {};
let publicLinks = [];
let headerTickerItems = [];
let vaultKey = null;
let vaultControl = null;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const VAULT_CHECK_TEXT = "RK_BLOGSPHERE_PRIVATE_VAULT_UNLOCK_V1";
const VAULT_PIN_LENGTH = 8;
const VAULT_KDF_ITERATIONS = 1000000;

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
  statusBox.hidden = false;
  statusBox.textContent = text;
}

function hideMessage() {
  statusBox.hidden = true;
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

async function readSuperAdminSession() {
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const result = await db.auth.getSession();
      if (result.error) throw result.error;
      if (result.data?.session?.user) return result.data.session;
    } catch (error) {
      lastError = error;
      console.warn(`Super Admin session check attempt ${attempt + 1} failed:`, error);
    }
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (lastError) throw lastError;
  return null;
}

async function initialize() {
  try {
    message("Checking login and Super Admin permissions...");

    const activeSession = await readSuperAdminSession();

    if (!activeSession) {
      appBox.hidden = true;
      message("Please log in first. Return to the homepage and sign in.");
      return;
    }

    const { data: currentProfile, error: profileError } = await db
      .from("profiles")
      .select("role")
      .eq("id", activeSession.user.id)
      .maybeSingle();

    if (profileError) throw profileError;
    const normalizedRole = String(currentProfile?.role || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    const isSuperAdmin = normalizedRole === "super_admin" || normalizedRole === "superadmin";

    if (!isSuperAdmin) {
      appBox.hidden = true;
      message("Access denied. Super Admin permission is required.");
      return;
    }

    appBox.hidden = false;
    hideMessage();

    $("p5Year").textContent = new Date().getFullYear();

    setupNavigation();
    setupEvents();
    setupThemePicker();
    setVaultUnlocked(false);

    await loadOverview();
    await loadUsers();
    await loadLogs();
    await loadSettings();
    const requestedSection = location.hash === "#p5-vault" ? "vault" : "";
    if (requestedSection) document.querySelector('[data-section="vault"]')?.click();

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

      if (section === "admins") renderAdmins();
      if (section === "vault" && vaultKey) { loadVaultRecords(); loadVaultFiles(); }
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
  $("p5PublicLinksList").addEventListener("click", event => {
    const button = event.target.closest("[data-public-link-remove]");
    if (!button) return;
    publicLinks.splice(Number(button.dataset.publicLinkRemove), 1);
    renderPublicLinksEditor();
  });
  $("p5AddTickerItem").addEventListener("click", addTickerItem);
  $("p5SaveTickerItems").addEventListener("click", saveTickerItems);
  $("p5TickerItemsList").addEventListener("click", event => {
    const button = event.target.closest("[data-ticker-remove]");
    if (!button) return;
    headerTickerItems.splice(Number(button.dataset.tickerRemove), 1);
    renderTickerItemsEditor();
  });
  setupVaultPinInputs();
  $("p5VaultLegacyToggle").addEventListener("click", () => {
    const wrap = $("p5VaultLegacyWrap");
    const open = wrap.hidden;
    wrap.hidden = !open;
    $("p5VaultLegacyToggle").setAttribute("aria-expanded", String(open));
    if (open) $("p5VaultLegacyPassphrase").focus();
  });
  $("p5VaultUnlock").addEventListener("click", unlockVault);
  $("p5VaultLock").addEventListener("click", lockVault);
  $("p5VaultAdd").addEventListener("click", addVaultRecord);
  $("p5VaultUploadZip").addEventListener("click", uploadVaultZip);
  $("p5VaultRefresh").addEventListener("click", () => { loadVaultRecords(); loadVaultFiles(); });
  $("p5VaultRecords").addEventListener("click", handleVaultRecordAction);
  $("p5VaultFiles").addEventListener("click", handleVaultFileAction);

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
  let list = value;
  if (typeof list === "string") { try { list = JSON.parse(list || "[]"); } catch { list = []; } }
  if (!Array.isArray(list)) return [];
  return list.filter(item => item && typeof item.title === "string" && typeof item.url === "string");
}

function renderPublicLinksEditor() {
  const host = $("p5PublicLinksList");
  if (!host) return;
  if (!publicLinks.length) {
    host.innerHTML = '<p class="p5-muted">No public links added yet. Add a title and website URL above.</p>';
    return;
  }
  host.innerHTML = publicLinks.map((item, index) => `
    <article class="p5-public-link-row">
      <div class="p5-public-link-number">${index + 1}</div>
      <div class="p5-public-link-copy"><strong>${escapeHTML(item.title)}</strong><span>${escapeHTML(item.url)}</span></div>
      <button class="p5-remove-link" type="button" data-public-link-remove="${index}" aria-label="Remove ${escapeHTML(item.title)}">Remove</button>
    </article>`).join("");
}

function addPublicLink() {
  const title = $("p5PublicLinkTitle").value.trim();
  const urlText = $("p5PublicLinkUrl").value.trim();
  if (!title || !urlText) { message("Enter both a link title and website URL."); return; }
  let url;
  try { url = new URL(urlText); } catch { message("Enter a valid website URL including https://."); return; }
  if (!["http:", "https:"].includes(url.protocol)) { message("Only HTTP or HTTPS website links are allowed."); return; }
  publicLinks.push({ title, url: url.href });
  $("p5PublicLinkTitle").value = "";
  $("p5PublicLinkUrl").value = "";
  renderPublicLinksEditor();
  message("Link added to the list. Press Save Useful Links to publish it.");
}

async function savePublicLinks() {
  try {
    await saveSiteSetting("public_links", publicLinks);
    message("Useful website links saved. They will appear in the public website footer.");
  } catch (e) { message("Useful links save failed: " + e.message); }
}

function normalizeTickerItems(value) {
  let rows = value;
  if (typeof rows === "string") { try { rows = JSON.parse(rows || "[]"); } catch { rows = []; } }
  if (!Array.isArray(rows)) return [];
  return rows.filter(item => item && typeof item.text === "string" && item.text.trim()).slice(0, 30);
}

function renderTickerItemsEditor() {
  const host = $("p5TickerItemsList");
  if (!host) return;
  if (!headerTickerItems.length) {
    host.innerHTML = '<p class="p5-muted">No announcements added yet. Add a message above.</p>';
    return;
  }
  host.innerHTML = headerTickerItems.map((item, index) => `
    <article class="p5-ticker-item-row">
      <span class="p5-public-link-number">${index + 1}</span>
      <div class="p5-public-link-copy"><strong>${escapeHTML(item.text)}</strong><span>${item.url ? escapeHTML(item.url) : "Text announcement · no link"}</span></div>
      <button class="p5-remove-link" type="button" data-ticker-remove="${index}" aria-label="Remove announcement ${index + 1}">Remove</button>
    </article>`).join("");
}

function addTickerItem() {
  const text = $("p5TickerText").value.trim();
  const urlText = $("p5TickerUrl").value.trim();
  if (!text) { message("Enter an announcement message first."); return; }
  let url = "";
  if (urlText) {
    try { const parsed = new URL(urlText); if (!["http:", "https:"].includes(parsed.protocol)) throw new Error(); url = parsed.href; }
    catch { message("Enter a valid HTTP or HTTPS link, or leave the URL empty."); return; }
  }
  if (headerTickerItems.length >= 30) { message("You can add up to 30 running announcements."); return; }
  headerTickerItems.push({ text, url });
  $("p5TickerText").value = "";
  $("p5TickerUrl").value = "";
  renderTickerItemsEditor();
  message("Announcement added. Press Save Announcement Bar to publish it.");
}

async function saveTickerItems() {
  try {
    await saveSiteSetting("header_ticker_items", headerTickerItems);
    if (window.RK_HEADER?.refresh) await window.RK_HEADER.refresh();
    message("Running announcements saved. They are now shown below the header for all visitors.");
  } catch (error) { message("Announcement save failed: " + error.message); }
}

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

function bytesToBase64(value) {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveVaultKey(secret, salt, iterations = VAULT_KDF_ITERATIONS) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: Math.max(310000, Number(iterations) || VAULT_KDF_ITERATIONS), hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function encryptVaultBytes(bytes, key) {
  const iv = randomBytes(12);
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes);
  return { iv: bytesToBase64(iv), ciphertext: encrypted };
}

async function decryptVaultBytes(ciphertext, ivValue, key) {
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(ivValue) }, key, ciphertext);
}

function vaultStatus(text, isError = false) {
  [$("p5VaultStatus"), $("p5VaultWorkspaceStatus")].filter(Boolean).forEach(node => {
    node.textContent = text;
    node.classList.toggle("is-error", isError);
  });
}

function setVaultUnlocked(unlocked) {
  $("p5VaultUnlockCard").hidden = unlocked;
  $("p5VaultWorkspace").hidden = !unlocked;
  if (!unlocked) {
    $("p5VaultRecords").innerHTML = '<p class="p5-muted">Vault locked. Unlock it to view private records.</p>';
    $("p5VaultFiles").innerHTML = '<p class="p5-muted">Vault locked. Unlock it to view private source files.</p>';
  }
}

function getVaultPin() {
  return Array.from(document.querySelectorAll(".p5-vault-pin-digit")).map(input => input.value).join("");
}

function clearVaultPin() {
  document.querySelectorAll(".p5-vault-pin-digit").forEach(input => { input.value = ""; });
}

function setupVaultPinInputs() {
  const inputs = Array.from(document.querySelectorAll(".p5-vault-pin-digit"));
  inputs.forEach((input, index) => {
    input.addEventListener("input", () => {
      input.value = input.value.replace(/\D/g, "").slice(-1);
      if (input.value && inputs[index + 1]) inputs[index + 1].focus();
    });
    input.addEventListener("keydown", event => {
      if (event.key === "Backspace" && !input.value && inputs[index - 1]) inputs[index - 1].focus();
      if (event.key === "ArrowLeft" && inputs[index - 1]) { event.preventDefault(); inputs[index - 1].focus(); }
      if (event.key === "ArrowRight" && inputs[index + 1]) { event.preventDefault(); inputs[index + 1].focus(); }
    });
    input.addEventListener("paste", event => {
      const pasted = (event.clipboardData || window.clipboardData)?.getData("text") || "";
      const digits = pasted.replace(/\D/g, "").slice(0, VAULT_PIN_LENGTH);
      if (!digits) return;
      event.preventDefault();
      inputs.forEach((field, i) => { field.value = digits[i] || ""; });
      inputs[Math.min(digits.length, VAULT_PIN_LENGTH) - 1]?.focus();
    });
  });
}

function isMissingVaultSchema(error) {
  const detail = String(error?.message || "") + " " + String(error?.code || "");
  return /super_admin_vault_control|PGRST205|schema cache|does not exist/i.test(detail);
}

async function unlockVault() {
  const legacyMode = !$("p5VaultLegacyWrap").hidden;
  const secret = legacyMode ? $("p5VaultLegacyPassphrase").value : getVaultPin();
  if (legacyMode) {
    if (!secret || secret.length < 12) { vaultStatus("Enter the previous vault passphrase (at least 12 characters).", true); return; }
  } else if (!/^\d{8}$/.test(secret)) {
    vaultStatus("Enter all 8 digits of your numeric Vault PIN.", true);
    document.querySelector(".p5-vault-pin-digit")?.focus();
    return;
  }
  if (!window.crypto?.subtle) { vaultStatus("This browser does not support secure Web Crypto. Open the HTTPS website in an updated browser.", true); return; }
  try {
    vaultStatus("Verifying Vault PIN…");
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    const user = sessionData?.session?.user;
    if (!user) throw new Error("Your Supabase session has expired. Sign in again.");
    const { data: profile, error: profileError } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profileError) throw profileError;
    let roleValue = profile?.role || null;
    if (!roleValue && typeof db.rpc === "function") {
      const { data: rpcRole, error: rpcError } = await db.rpc("current_user_role");
      if (!rpcError) roleValue = typeof rpcRole === "string" ? rpcRole : (rpcRole?.role || rpcRole?.current_user_role || rpcRole?.[0]?.role || null);
    }
    const role = String(roleValue || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (!( ["super_admin", "superadmin"].includes(role))) throw new Error("Super Admin role is required to unlock this vault.");
    let controlResult;
    try {
      controlResult = await db.from("super_admin_vault_control")
        .select("owner_id,salt,check_iv,check_ciphertext,kdf_iterations")
        .eq("owner_id", user.id).maybeSingle();
    } catch (queryError) { throw queryError; }
    if (controlResult.error) {
      if (isMissingVaultSchema(controlResult.error)) {
        throw new Error("Vault database tables are missing or Supabase schema cache is outdated. Open PRIVATE_VAULT_SETUP.sql from this ZIP in Supabase SQL Editor, run the ENTIRE script, then refresh this page. If you already ran it, execute: NOTIFY pgrst, 'reload schema';");
      }
      throw controlResult.error;
    }
    const control = controlResult.data;
    if (!control) {
      if (legacyMode) throw new Error("No legacy vault exists yet. Create a new vault with the 8 digit PIN boxes first.");
      const salt = randomBytes(16);
      const key = await deriveVaultKey(secret, salt, VAULT_KDF_ITERATIONS);
      const { iv, ciphertext } = await encryptVaultBytes(encoder.encode(VAULT_CHECK_TEXT), key);
      const { error: insertError } = await db.from("super_admin_vault_control").insert({
        owner_id: user.id,
        salt: bytesToBase64(salt),
        check_iv: iv,
        check_ciphertext: bytesToBase64(ciphertext),
        kdf_iterations: VAULT_KDF_ITERATIONS
      });
      if (insertError) {
        if (isMissingVaultSchema(insertError)) throw new Error("Vault table setup is incomplete. Run the entire PRIVATE_VAULT_SETUP.sql script in Supabase, then refresh this page.");
        throw insertError;
      }
      vaultControl = { owner_id: user.id, salt: bytesToBase64(salt), check_iv: iv, check_ciphertext: bytesToBase64(ciphertext), kdf_iterations: VAULT_KDF_ITERATIONS };
      vaultKey = key;
      vaultStatus("Private vault created and unlocked with your 8 digit PIN. Keep the PIN safe; it cannot be recovered.");
    } else {
      const storedIterations = Number(control.kdf_iterations) || 310000;
      const key = await deriveVaultKey(secret, base64ToBytes(control.salt), storedIterations);
      const plain = await decryptVaultBytes(base64ToBytes(control.check_ciphertext), control.check_iv, key);
      if (decoder.decode(plain) !== VAULT_CHECK_TEXT) throw new Error(legacyMode ? "The previous passphrase did not match this vault." : "Incorrect Vault PIN. For a vault created with the older 12+ character password, choose the legacy passphrase option below.");
      vaultControl = control;
      vaultKey = key;
      vaultStatus("Vault unlocked successfully.");
    }
    clearVaultPin();
    $("p5VaultLegacyPassphrase").value = "";
    setVaultUnlocked(true);
    await Promise.all([loadVaultRecords(), loadVaultFiles()]);
  } catch (e) {
    vaultKey = null;
    vaultControl = null;
    setVaultUnlocked(false);
    vaultStatus("Vault unlock failed: " + e.message, true);
  }
}

function lockVault() {
  vaultKey = null;
  vaultControl = null;
  clearVaultPin();
  ["p5VaultLegacyPassphrase", "p5VaultTitle", "p5VaultUrl", "p5VaultLogin", "p5VaultPassword", "p5VaultNotes", "p5VaultZip"].forEach(id => {
    const field = $(id);
    if (field) field.value = "";
  });
  setVaultUnlocked(false);
  vaultStatus("Vault locked. Encrypted records remain stored safely.");
}

function requireUnlockedVault() {
  if (!vaultKey || !vaultControl) throw new Error("Unlock the Private Vault first.");
}

function validWebsiteUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("Enter a valid website URL starting with https://."); }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only HTTP or HTTPS URLs are allowed.");
  return url.href;
}

async function addVaultRecord() {
  try {
    requireUnlockedVault();
    const title = $("p5VaultTitle").value.trim();
    const url = validWebsiteUrl($("p5VaultUrl").value.trim());
    const loginId = $("p5VaultLogin").value.trim();
    const password = $("p5VaultPassword").value;
    const notes = $("p5VaultNotes").value.trim();
    if (!title || !loginId || !password) throw new Error("Website name, login ID and password are required.");
    const payload = { loginId, password, notes };
    const { iv, ciphertext } = await encryptVaultBytes(encoder.encode(JSON.stringify(payload)), vaultKey);
    const { data: sessionData } = await db.auth.getSession();
    const { error } = await db.from("super_admin_vault_records").insert({
      owner_id: sessionData.session.user.id,
      title,
      url,
      iv,
      encrypted_payload: bytesToBase64(ciphertext)
    });
    if (error) throw error;
    ["p5VaultTitle", "p5VaultUrl", "p5VaultLogin", "p5VaultPassword", "p5VaultNotes"].forEach(id => { $(id).value = ""; });
    vaultStatus("Credentials encrypted and saved.");
    await loadVaultRecords();
  } catch (e) { vaultStatus("Could not save credentials: " + e.message, true); }
}

async function loadVaultRecords() {
  if (!vaultKey) return;
  try {
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    const ownerId = sessionData?.session?.user?.id;
    if (!ownerId) throw new Error("Please sign in again.");
    const { data, error } = await db.from("super_admin_vault_records")
      .select("id,owner_id,title,url,iv,encrypted_payload,created_at")
      .eq("owner_id", ownerId).order("created_at", { ascending: false });
    if (error) throw error;
    const host = $("p5VaultRecords");
    host.innerHTML = data?.length ? data.map(record => `
      <article class="p5-vault-record" data-vault-record="${escapeHTML(record.id)}">
        <div class="p5-vault-record-top"><div><strong>${escapeHTML(record.title)}</strong><a href="${escapeHTML(record.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(record.url)} ↗</a></div><span class="p5-private-tag">ENCRYPTED</span></div>
        <div class="p5-vault-record-actions"><button class="btn secondary" type="button" data-vault-reveal="${escapeHTML(record.id)}">Unlock Details</button><button class="p5-remove-link" type="button" data-vault-delete="${escapeHTML(record.id)}">Delete</button></div>
        <div class="p5-vault-reveal" data-vault-details="${escapeHTML(record.id)}" hidden></div>
      </article>`).join("") : '<p class="p5-muted">No saved credentials yet. Add your first website account above.</p>';
  } catch (e) {
    $("p5VaultRecords").textContent = "Could not load private records: " + e.message + ". Run the included PRIVATE_VAULT_SETUP.sql in Supabase.";
  }
}

async function handleVaultRecordAction(event) {
  const reveal = event.target.closest("[data-vault-reveal]");
  if (reveal) {
    const id = reveal.dataset.vaultReveal;
    const detail = document.querySelector(`[data-vault-details="${CSS.escape(id)}"]`);
    if (!detail) return;
    if (!detail.hidden) { detail.hidden = true; detail.innerHTML = ""; reveal.textContent = "Unlock Details"; return; }
    try {
      requireUnlockedVault();
      const { data, error } = await db.from("super_admin_vault_records").select("iv,encrypted_payload").eq("id", id).single();
      if (error) throw error;
      const plain = await decryptVaultBytes(base64ToBytes(data.encrypted_payload), data.iv, vaultKey);
      const payload = JSON.parse(decoder.decode(plain));
      detail.innerHTML = `<div class="p5-vault-detail-row"><span>Login ID</span><strong>${escapeHTML(payload.loginId)}</strong><button type="button" data-vault-copy="${escapeHTML(payload.loginId)}">Copy</button></div><div class="p5-vault-detail-row"><span>Password</span><strong class="p5-vault-password">${escapeHTML(payload.password)}</strong><button type="button" data-vault-copy="${escapeHTML(payload.password)}">Copy</button></div>${payload.notes ? `<p class="p5-vault-notes">${escapeHTML(payload.notes)}</p>` : ""}`;
      detail.hidden = false;
      reveal.textContent = "Hide Details";
    } catch (e) { vaultStatus("Could not decrypt this record: " + e.message, true); }
    return;
  }
  const copy = event.target.closest("[data-vault-copy]");
  if (copy) {
    try { await navigator.clipboard.writeText(copy.dataset.vaultCopy || ""); vaultStatus("Copied to clipboard. Clear it after use."); }
    catch { vaultStatus("Clipboard copy was blocked by your browser. Select and copy the text manually.", true); }
    return;
  }
  const remove = event.target.closest("[data-vault-delete]");
  if (remove) {
    const id = remove.dataset.vaultDelete;
    if (!confirm("Delete this encrypted credential record permanently?")) return;
    const { error } = await db.from("super_admin_vault_records").delete().eq("id", id);
    if (error) vaultStatus("Delete failed: " + error.message, true);
    else { vaultStatus("Credential record deleted."); await loadVaultRecords(); }
  }
}

async function uploadVaultZip() {
  try {
    requireUnlockedVault();
    const file = $("p5VaultZip").files?.[0];
    if (!file) throw new Error("Choose a ZIP file first.");
    if (!file.name.toLowerCase().endsWith(".zip")) throw new Error("Only .zip source archives are accepted.");
    if (file.size > 100 * 1024 * 1024) throw new Error("ZIP file must be 100 MB or smaller.");
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    const ownerId = sessionData?.session?.user?.id;
    if (!ownerId) throw new Error("Please sign in again.");
    vaultStatus("Encrypting source ZIP in this browser…");
    const { iv, ciphertext } = await encryptVaultBytes(await file.arrayBuffer(), vaultKey);
    const path = `${ownerId}/${crypto.randomUUID()}.rkvault`;
    const encryptedBlob = new Blob([ciphertext], { type: "application/octet-stream" });
    const { error: uploadError } = await db.storage.from("rk-super-admin-vault").upload(path, encryptedBlob, {
      contentType: "application/octet-stream", upsert: false
    });
    if (uploadError) throw uploadError;
    const { error: insertError } = await db.from("super_admin_vault_files").insert({
      owner_id: ownerId, storage_path: path, file_name: file.name, file_size: file.size, iv
    });
    if (insertError) {
      await db.storage.from("rk-super-admin-vault").remove([path]);
      throw insertError;
    }
    $("p5VaultZip").value = "";
    vaultStatus("Source ZIP encrypted and uploaded to private storage.");
    await loadVaultFiles();
  } catch (e) { vaultStatus("ZIP upload failed: " + e.message + ". Confirm the SQL migration and private bucket policies are installed.", true); }
}

function readableFileSize(bytes) {
  const size = Number(bytes || 0);
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

async function loadVaultFiles() {
  if (!vaultKey) return;
  try {
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    const ownerId = sessionData?.session?.user?.id;
    const { data, error } = await db.from("super_admin_vault_files")
      .select("id,owner_id,storage_path,file_name,file_size,iv,created_at")
      .eq("owner_id", ownerId).order("created_at", { ascending: false });
    if (error) throw error;
    $("p5VaultFiles").innerHTML = data?.length ? data.map(file => `
      <article class="p5-vault-file"><div><strong>${escapeHTML(file.file_name)}</strong><span>${readableFileSize(file.file_size)} · ${escapeHTML(formatDate(file.created_at))}</span></div><div class="p5-vault-record-actions"><button class="btn secondary" type="button" data-vault-file-download="${escapeHTML(file.id)}">Decrypt &amp; Download</button><button class="p5-remove-link" type="button" data-vault-file-delete="${escapeHTML(file.id)}">Delete</button></div></article>`).join("") : '<p class="p5-muted">No source ZIP files uploaded yet.</p>';
  } catch (e) { $("p5VaultFiles").textContent = "Could not load source ZIP list: " + e.message; }
}

async function handleVaultFileAction(event) {
  const download = event.target.closest("[data-vault-file-download]");
  if (download) {
    try {
      requireUnlockedVault();
      download.disabled = true;
      const { data: meta, error } = await db.from("super_admin_vault_files").select("storage_path,file_name,iv").eq("id", download.dataset.vaultFileDownload).single();
      if (error) throw error;
      const { data: encryptedBlob, error: fileError } = await db.storage.from("rk-super-admin-vault").download(meta.storage_path);
      if (fileError) throw fileError;
      const plain = await decryptVaultBytes(await encryptedBlob.arrayBuffer(), meta.iv, vaultKey);
      const url = URL.createObjectURL(new Blob([plain], { type: "application/zip" }));
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = meta.file_name; document.body.appendChild(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      vaultStatus("ZIP decrypted and downloaded. Store it in a safe location.");
    } catch (e) { vaultStatus("Download/decryption failed: " + e.message, true); }
    finally { download.disabled = false; }
    return;
  }
  const remove = event.target.closest("[data-vault-file-delete]");
  if (remove) {
    if (!confirm("Delete this encrypted source ZIP permanently?")) return;
    const { data: meta, error } = await db.from("super_admin_vault_files").select("storage_path").eq("id", remove.dataset.vaultFileDelete).single();
    if (error) { vaultStatus(error.message, true); return; }
    const { error: storageError } = await db.storage.from("rk-super-admin-vault").remove([meta.storage_path]);
    if (storageError) { vaultStatus("Storage delete failed: " + storageError.message, true); return; }
    const { error: rowError } = await db.from("super_admin_vault_files").delete().eq("id", remove.dataset.vaultFileDelete);
    if (rowError) vaultStatus("File metadata delete failed: " + rowError.message, true);
    else { vaultStatus("Source ZIP deleted."); await loadVaultFiles(); }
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
    publicLinks = normalizePublicLinks(settings.public_links || []);
    renderPublicLinksEditor();
    headerTickerItems = normalizeTickerItems(settings.header_ticker_items || []);
    renderTickerItemsEditor();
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
    appBox.hidden = true;
    message("You are signed out. Please log in again.");
  }

});

/* START */

initialize();

})();
  
