
function populateManualTickControls() { /* no-op stub for compatibility */ }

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
let userListProfileFallback = false;
let logs = [];
let articles = [];
let articleCategories = [];
let articleAuthors = {};
let superAdminUserId = "";
let overview = {};
let settings = {};
let publicLinks = [];
let headerTickerItems = [];
let siteAds = [];
let footerBlocks = [];
let vaultKey = null;
let vaultRawKey = null;
let vaultControl = null;
let vaultSections = [];
let activeVaultSectionId = null;
let activeVaultMediaPreviewUrl = null;
let activeVaultMediaPreviewName = null;
const VAULT_MEDIA_BUCKET = "rk-super-admin-vault-media";
const VAULT_MEDIA_MAX_BYTES = 50 * 1024 * 1024;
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
  "admin",
  "super_admin"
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
  if (!statusBox) {
    console.error("[RK BlogSphere Phase 5]", text);
    return;
  }
  statusBox.hidden = false;
  statusBox.textContent = String(text ?? "");
}

function hideMessage() {
  if (statusBox) statusBox.hidden = true;
}

// Some deployments may still have an older Phase 5 HTML page cached.
// Never let a missing optional element stop the whole Super Admin panel.
function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = String(value ?? "");
  return element;
}

function bind(id, eventName, handler) {
  const element = $(id);
  if (element) element.addEventListener(eventName, handler);
  return element;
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
      if (appBox) appBox.hidden = true;
      message("Please log in first. Return to the homepage and sign in.");
      return;
    }

    superAdminUserId = activeSession.user.id;

    const { data: currentProfile, error: profileError } = await db
      .from("profiles")
      .select("role")
      .eq("id", activeSession.user.id)
      .maybeSingle();

    if (profileError) throw profileError;
    const normalizedRole = String(currentProfile?.role || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    const isSuperAdmin = normalizedRole === "super_admin" || normalizedRole === "superadmin";

    if (!isSuperAdmin) {
      if (appBox) appBox.hidden = true;
      message("Access denied. Super Admin permission is required.");
      return;
    }

    if (appBox) appBox.hidden = false;
    hideMessage();

    // Footer year is optional on older copies of phase5-admin.html.
    setText("p5Year", new Date().getFullYear());

    setupNavigation();
    setupEvents();
    setupThemePicker();
    setVaultUnlocked(false);

    await loadOverview();
    await loadUsers();
    await loadUserActivity();
    await loadLogs();
    await loadSettings();
    const requestedSection = location.hash === "#p5-vault" ? "vault" : (location.hash === "#p5-users" ? "users" : (location.hash === "#p5-security" ? "security" : ""));
    if (requestedSection) document.querySelector(`[data-section="${requestedSection}"]`)?.click();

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
      if (section === "users") { loadUsers(); loadUserActivity(); }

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
      if (section === "articles") loadArticles();
      if (section === "security") { loadAdminMfa(); loadAdminMpin(); loadGlobalSecurityPolicy(); }
      if (section === "ads") { loadSettings(); }
      if (section === "vault" && vaultKey) { loadVaultRecords(); loadVaultFiles(); loadVaultSections(); }
    });
  });
}

/* EVENTS */

function setupEvents() {

  document.querySelectorAll("[data-fc-filter]").forEach(btn => {
    btn.addEventListener("click", () => {
      const grp = btn.dataset.fcFilter || "all";
      document.querySelectorAll("[data-fc-filter]").forEach(b => b.classList.toggle("is-active", b === btn));
      document.querySelectorAll("#p5-settings .p5-flash-card").forEach(card => {
        if (grp === "all") card.hidden = false;
        else card.hidden = card.dataset.fcGroup !== grp;
      });
    });
  });

  bind("p5RefreshOverview", "click", loadOverview);

  bind("p5RefreshArticles", "click", loadArticles);
  bind("p5ArticleSearch", "input", renderArticles);
  bind("p5ArticleStatusFilter", "change", renderArticles);
  bind("p5AddArticle", "click", () => openArticleEditor(null));
  bind("p5ArticleForm", "submit", saveArticle);
  bind("p5ArticleCancel", "click", closeArticleEditor);
  bind("p5ArticleCancelBottom", "click", closeArticleEditor);
  bind("p5ArticleTable", "click", handleArticleAction);
  bind("p5ArticleCategoryForm", "submit", createArticleCategory);
  bind("p5ArticleCategoryList", "click", handleArticleCategoryAction);

  bind("p5RefreshLogs", "click", loadLogs);
  bind("p5CheckSystem", "click", checkSystem);
  bind("p5MfaEnable", "click", beginAdminMfaEnrollment);
  bind("p5MfaVerify", "click", verifyAdminMfaEnrollment);
  bind("p5MfaCancel", "click", cancelAdminMfaEnrollment);
  bind("p5MpinForm", "submit", saveAdminMpin);
  bind("p5MpinDisable", "click", disableAdminMpin);
  bind("p5MpinLockNow", "click", lockAdminMpinNow);
  bind("p5ForgotMpinSubmit", "click", changeForgotAdminMpin);
  bind("p5LoadSettings", "click", loadSettings);
  bind("p5UploadLogo", "click", uploadLogo);
  bind("p5SaveTheme", "click", saveTheme);
  bind("p5SaveLoginTheme", "click", saveLoginTheme);
  bind("p5SaveHomePoster", "click", saveHomePoster);
  bind("p5AddFooterBlock", "click", addFooterBlock);
  bind("p5SaveFooterBlocks", "click", saveFooterBlocks);
  bind("p5FooterBlocksList", "click", handleFooterBlockAction);
  bind("p5SaveGlobalSecurityPolicy", "click", saveGlobalSecurityPolicy);
  bind("p5SaveColors", "click", saveColors);
  bind("p5SaveHeaderAppearance", "click", saveHeaderAppearance);
  bind("p5ResetHeaderAppearance", "click", resetHeaderAppearance);
  bind("p5SaveRegistrationStatus", "click", saveRegistrationStatus);
  const headerDesignControls = document.querySelectorAll("#p5-settings [id^='p5UtilityHeader'],#p5-settings [id^='p5BrandHeader'],#p5-settings [id^='p5NavHeader'],#p5-settings [id^='p5HeaderButton'],#p5-settings [id^='p5Logo'],#p5-settings [id^='p5Name'],#p5-settings #p5QrCardStyle");
  headerDesignControls.forEach(control => control.addEventListener("input", previewHeaderAppearance));
  headerDesignControls.forEach(control => control.addEventListener("change", previewHeaderAppearance));
  bind("p5AddPublicLink", "click", addPublicLink);
  bind("p5SavePublicLinks", "click", savePublicLinks);
  bind("p5PublicLinksList", "click", event => {
    const button = event.target.closest("[data-public-link-remove]");
    if (!button) return;
    publicLinks.splice(Number(button.dataset.publicLinkRemove), 1);
    renderPublicLinksEditor();
  });
  bind("p5AddTickerItem", "click", addTickerItem);
  bind("p5SaveTickerItems", "click", saveTickerItems);
  bind("p5AdType", "change", toggleAdTypeFields);
  bind("p5UploadAdImage", "click", () => uploadAdMedia("image"));
  bind("p5UploadAdVideo", "click", () => uploadAdMedia("video"));
  bind("p5AddAd", "click", addSiteAd);
  bind("p5SaveAds", "click", saveSiteAds);
  bind("p5PreviewAdPopupBtn", "click", () => {
    const sample = siteAds.find(a => a.enabled !== false) || siteAds[0] || {
      id: "preview-sample",
      title: "RK BlogSphere Flash Card Offer",
      type: "image",
      placement: "all",
      card_style: $("p5AdCardStyle")?.value || "glass-card",
      auto_close_sec: Number($("p5AdTimerSec")?.value ?? 8) || 8,
      enabled: true,
      image_url: "rk-blogspheere-logo.png",
      target_url: "https://rkblogsphere.netlify.app"
    };
    try { sessionStorage.removeItem("rkb_popup_ad_closed_" + sample.id); } catch (_) {}
    if (window.RK_ADS?.preview) window.RK_ADS.preview(sample);
  });
  bind("p5RefreshAdsBtn", "click", async () => { await loadSettings(); const st = $("p5AdsStatusMsg"); if (st) { st.style.color = "#15803d"; st.textContent = "Advertisements reloaded."; } });
  bind("p5AdsList", "click", handleSiteAdListAction);
  bind("p5TickerItemsList", "click", event => {
    const button = event.target.closest("[data-ticker-remove]");
    if (!button) return;
    headerTickerItems.splice(Number(button.dataset.tickerRemove), 1);
    renderTickerItemsEditor();
  });

  setupVaultPinInputs();
  bind("p5VaultLegacyToggle", "click", () => {
    const wrap = $("p5VaultLegacyWrap");
    if (!wrap) return;
    const open = wrap.hidden;
    wrap.hidden = !open;
    const toggle = $("p5VaultLegacyToggle");
    toggle?.setAttribute("aria-expanded", String(open));
    if (open) $("p5VaultLegacyPassphrase")?.focus();
  });
  bind("p5VaultUnlock", "click", unlockVault);
  bind("p5VaultForgotToggle", "click", () => {
    const panel = $("p5VaultRecoveryResetPanel");
    if (!panel) return;
    panel.hidden = !panel.hidden;
    if (!panel.hidden) $("p5VaultRecoveryInput")?.focus();
  });
  bind("p5VaultRecoveryReset", "click", resetVaultPinWithRecovery);
  bind("p5VaultChangePin", "click", changeVaultPin);
  bind("p5VaultRegenerateRecovery", "click", regenerateVaultRecoveryCode);
  bind("p5VaultRecoveryCopy", "click", copyVaultRecoveryCode);
  bind("p5VaultRecoveryDownload", "click", downloadVaultRecoveryCode);
  bind("p5VaultRecoveryDismiss", "click", dismissVaultRecoveryCode);
  bind("p5VaultMediaSelectAll", "change", toggleAllVaultMediaSelection);
  bind("p5VaultMediaDownloadSelected", "click", downloadSelectedVaultMediaOneByOne);
  bind("p5VaultMediaList", "change", handleVaultMediaSelectionChange);
  bind("p5VaultLock", "click", lockVault);
  bind("p5VaultDownloadAll", "click", downloadAllVaultContent);
  bind("p5VaultAdd", "click", addVaultRecord);
  bind("p5VaultUploadZip", "click", uploadVaultZip);
  bind("p5VaultRefresh", "click", () => { loadVaultRecords(); loadVaultFiles(); loadVaultSections(); });
  bind("p5VaultRecords", "click", handleVaultRecordAction);
  bind("p5VaultFiles", "click", handleVaultFileAction);
  bind("p5VaultCreateSection", "click", createVaultSection);
  bind("p5VaultSectionCards", "click", handleVaultSectionAction);
  bind("p5VaultSectionBack", "click", closeVaultSection);
  bind("p5VaultUploadMedia", "click", uploadVaultMedia);
  bind("p5VaultMediaList", "click", handleVaultMediaAction);
  bind("p5VaultMediaViewerClose", "click", closeVaultMediaViewer);
  bind("p5VaultMediaViewerDownload", "click", downloadOpenedVaultMedia);
  bind("p5VaultMediaViewer", "click", event => { if (event.target?.id === "p5VaultMediaViewer") closeVaultMediaViewer(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !$("p5VaultMediaViewer")?.hidden) closeVaultMediaViewer(); });

  bind("p5OpenUsers", "click", () => {
    window.location.href = "phase5-users.html";
  });
  bind("p5UserSearch", "input", renderUsers);
  bind("p5UserRoleFilter", "change", renderUsers);
  bind("p5UserStatusFilter", "change", renderUsers);
  bind("p5RefreshUsers", "click", refreshUserManagement);
  bind("p5ExportUsers", "click", exportUsersCSV);
  bind("p5UserTable", "click", handleUserTableAction);
  bind("p5UserTable", "change", handleUserTableChange);
  bind("p5UsersSelectAll", "change", toggleAllVisibleUsers);
  bind("p5BulkSuspend", "click", () => bulkSetUserStatus("suspended"));
  bind("p5BulkActivate", "click", () => bulkSetUserStatus("active"));
  bind("p5InviteUserForm", "submit", inviteUser);
  bind("p5UserDetail", "submit", event => { if (event.target?.id === "p5UserEditForm") saveUserProfile(event); });
  bind("p5UserDetail", "click", event => {
    if (event.target.closest("[data-user-detail-close]")) { const detail = $("p5UserDetail"); if (detail) detail.hidden = true; }
  });
  bind("p5UserActivityRefresh", "click", loadUserActivity);

  document.querySelectorAll("[data-setting]").forEach(button => {
    button.addEventListener("click", () => saveSetting(button.dataset.setting));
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

/* COMPLETE USER MANAGEMENT — all privileged operations use a protected Edge Function */

async function callUserAdmin(action, payload = {}) {
  let res = await db.functions.invoke("rk-user-admin", {
    body: { action, ...payload }
  });
  if (res.error && /failed to send a request|not found|404/i.test(String(res.error.message || ""))) {
    res = await db.functions.invoke("swift-endpoint", {
      body: { action, ...payload }
    });
  }
  const { data, error } = res;
  if (error) {
    let details = "";
    try {
      const response = error.context;
      if (response && typeof response.json === "function") {
        const body = await response.json();
        details = body?.error || body?.message || "";
      }
    } catch (_) {}
    throw new Error(details || error.message || "User management service failed.");
  }
  if (data?.error) throw new Error(data.error);
  return data || {};
}

function userRole(user) {
  const role = String(user.role || "user").trim().toLowerCase();
  return role === "user" ? "reader" : (roles.includes(role) ? role : "reader");
}

function userIsSuspended(user) {
  if (typeof user?.is_suspended === "boolean") return user.is_suspended;
  if (!user.banned_until) return false;
  const date = new Date(user.banned_until);
  return !Number.isNaN(date.getTime()) && date.getTime() > Date.now();
}

function userStatus(user) {
  if (user?.is_active === false) return "disabled";
  return userIsSuspended(user) ? "suspended" : "active";
}

async function refreshUserManagement() {
  await loadUsers();
  await loadUserActivity();
}

async function loadUsers() {
  const table = $("p5UserTable");
  if (table) table.innerHTML = '<tr><td colspan="9">Loading user accounts from Supabase Auth…</td></tr>';
  setText("p5UserInfo", "Connecting to the secure user service…");
  try {
    try {
      const result = await callUserAdmin("list_users");
      userListProfileFallback = false;
      users = Array.isArray(result.users) ? result.users : [];
      setText("p5UserInfo", `Loaded ${users.length} user account(s). Profile and Auth account information are combined from the protected server service.`);
    } catch (edgeError) {
      // Safe fallback: the profiles RLS policy allows directory reads only for Super Admin.
      // Auth-only metadata is left explicitly unavailable rather than guessed.
      const { data, error } = await db.from("profiles")
        .select("id,email,username,full_name,bio,avatar_url,role,phone,is_active,is_suspended,created_at,updated_at")
        .order("created_at", { ascending: false });
      if (error) throw new Error(`Secure user service: ${edgeError.message}. Profiles fallback also failed: ${error.message}`);
      userListProfileFallback = true;
      users = (Array.isArray(data) ? data : []).map(profile => ({
        ...profile, email_confirmed_at: null, last_sign_in_at: null,
        banned_until: null, is_suspended: false, is_active: profile.is_active !== false, auth_metadata_unavailable: true
      }));
      setText("p5UserInfo", `Loaded ${users.length} profile(s). Secure actions are unavailable. Edge Function response: ${edgeError.message || "unknown deployment error"}`);
    }
    renderUserStats();
    renderUsers();
    renderAdmins();
  } catch (error) {
    users = [];
    renderUserStats();
    if (table) table.innerHTML = `<tr><td colspan="9">Could not load users: ${escapeHTML(error.message)}</td></tr>`;
    setText("p5UserInfo", `Could not read the protected profiles directory: ${error.message}. Confirm the User Management SQL/RLS policy and Super Admin role.`);
    message("User loading error: " + error.message);
  }
}

function renderUserStats() {
  const count = role => users.filter(user => userRole(user) === role).length;
  setText("p5UserTotal", users.length);
  setText("p5UserActive", userListProfileFallback ? "—" : users.filter(user => user.is_active !== false && !userIsSuspended(user)).length);
  setText("p5UserDisabled", userListProfileFallback ? "—" : users.filter(user => user.is_active === false).length);
  setText("p5UserSuspended", userListProfileFallback ? "—" : users.filter(userIsSuspended).length);
  setText("p5UserUnverified", userListProfileFallback ? "—" : users.filter(user => !user.email_confirmed_at).length);
  setText("p5UserReaders", count("reader"));
  setText("p5UserContributors", count("contributor"));
  setText("p5UserAuthors", count("author"));
  setText("p5UserEditors", count("editor"));
  setText("p5UserAdmins", count("admin") + count("super_admin"));
}

function visibleFilteredUsers() {
  const search = ($("p5UserSearch")?.value || "").toLowerCase().trim();
  const roleFilter = $("p5UserRoleFilter")?.value || "";
  const statusFilter = $("p5UserStatusFilter")?.value || "";
  return users.filter(user => {
    const haystack = [user.id, user.full_name, user.username, user.email, user.phone, user.bio]
      .map(value => String(value || "").toLowerCase()).join(" ");
    const role = userRole(user);
    const status = userStatus(user);
    const verified = !!user.email_confirmed_at;
    const statusMatch = !statusFilter
      || (statusFilter === "unverified" ? !verified
        : statusFilter === "disabled" ? user.is_active === false
        : statusFilter === "suspended" ? userIsSuspended(user)
        : (user.is_active !== false && !userIsSuspended(user)));
    return (!search || haystack.includes(search))
      && (!roleFilter || role === roleFilter)
      && (userListProfileFallback ? !statusFilter : statusMatch);
  });
}

function renderUsers() {
  const tbody = $("p5UserTable");
  if (!tbody) return;
  const filtered = visibleFilteredUsers();
  const selectAll = $("p5UsersSelectAll");
  if (selectAll) selectAll.checked = false;
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="9">No matching user accounts found.</td></tr>';
    updateSelectedCount();
    return;
  }
  tbody.innerHTML = filtered.map(user => {
    const role = userRole(user);
    const roleOptions = ["reader", "contributor", "author", "editor", "admin", "super_admin"]
      .map(item => `<option value="${item}" ${item === role ? "selected" : ""}>${escapeHTML(item.replaceAll("_", " "))}</option>`).join("");
    const avatar = user.avatar_url
      ? `<img class="p5-user-avatar" src="${escapeHTML(user.avatar_url)}" alt="" loading="lazy">`
      : `<span class="p5-user-avatar p5-user-avatar-fallback">${escapeHTML((user.full_name || user.username || "U").trim().slice(0,1).toUpperCase())}</span>`;
    const suspended = userIsSuspended(user);
    const disabled = user.is_active === false;
    const verified = !!user.email_confirmed_at;
    const authKnown = !userListProfileFallback;
    const isSelf = String(user.id) === String(superAdminUserId);
    return `<tr data-user-row="${escapeHTML(user.id)}">
      <td data-label="Select"><input class="p5-user-select" type="checkbox" data-user-select="${escapeHTML(user.id)}" aria-label="Select ${escapeHTML(user.full_name || user.email || 'user')}"></td>
      <td data-label="Member"><div class="p5-user-identity">${avatar}<span><strong>${escapeHTML(user.full_name || user.username || "Unnamed")}${window.RK_VERIFIED_TICK ? window.RK_VERIFIED_TICK.getBadgeHtml(role, user) : (role === "super_admin" ? " <span title=\"Permanent Super Admin Verified\">🏅</span>" : "")}</strong><small>${escapeHTML(user.username || user.id || "")}</small></span></div></td>
      <td data-label="Email">${escapeHTML(user.email || "—")}<small class="p5-user-email-state ${authKnown ? (verified ? "is-verified" : "is-unverified") : ""}">${authKnown ? (verified ? "Email verified" : "Email not verified") : "Auth status unavailable"}</small></td>
      <td data-label="Phone">${escapeHTML(user.phone || "—")}</td>
      <td data-label="Role"><select class="p5-user-role-select" data-role-select="${escapeHTML(user.id)}" aria-label="Role for ${escapeHTML(user.full_name || user.email || 'member')}" ${isSelf || userListProfileFallback ? "disabled" : ""}>${roleOptions}</select></td>
      <td data-label="Status"><span class="p5-user-status ${authKnown ? (disabled ? "is-disabled" : (suspended ? "is-suspended" : "is-active")) : ""}">${authKnown ? (disabled ? `Disabled${suspended ? " · Suspended" : ""}` : (suspended ? "Suspended" : "Active")) : "Profile listed"}</span></td>
      <td data-label="Last sign-in">${authKnown ? escapeHTML(formatDate(user.last_sign_in_at)) : "Not available"}</td>
      <td data-label="Joined">${escapeHTML(formatDate(user.created_at))}</td>
      <td data-label="Actions"><div class="p5-user-actions">
        <button class="btn secondary" type="button" data-user-view="${escapeHTML(user.id)}">View / Edit</button>
        <button class="btn" type="button" data-role-save="${escapeHTML(user.id)}" ${isSelf ? "disabled" : ""}>Save Role</button>
        <button class="btn ${suspended ? "" : "secondary"}" type="button" data-user-action="${suspended ? "activate" : "suspend"}" data-user-id="${escapeHTML(user.id)}" ${isSelf || userRole(user) === "super_admin" || userListProfileFallback ? "disabled" : ""}>${suspended ? "Unsuspend" : "Suspend"}</button>
        <button class="btn secondary" type="button" data-user-action="${disabled ? "enable" : "disable"}" data-user-id="${escapeHTML(user.id)}" ${isSelf || userRole(user) === "super_admin" || userListProfileFallback ? "disabled" : ""}>${disabled ? "Enable" : "Disable"}</button>
        ${verified ? "" : `<button class="btn secondary" type="button" data-user-action="verify" data-user-id="${escapeHTML(user.id)}">Verify Email</button>`}
        <button class="btn secondary" type="button" data-user-action="reset" data-user-id="${escapeHTML(user.id)}" ${user.email ? "" : "disabled"}>Reset Password</button>
        <button class="btn secondary p5-user-delete" type="button" data-user-action="delete" data-user-id="${escapeHTML(user.id)}" ${isSelf || userListProfileFallback ? "disabled" : ""}>Delete Account</button>
      </div></td>
    </tr>`;
  }).join("");
  updateSelectedCount();
}

function handleUserTableAction(event) {
  const view = event.target.closest("[data-user-view]");
  if (view) { showUserDetails(view.dataset.userView); return; }
  const roleSave = event.target.closest("[data-role-save]");
  if (roleSave) { updateRole(roleSave.dataset.roleSave); return; }
  const action = event.target.closest("[data-user-action]");
  if (!action) return;
  const id = action.dataset.userId;
  const actionName = action.dataset.userAction;
  if (actionName === "suspend") setUserStatus(id, "suspended");
  if (actionName === "activate") setUserStatus(id, "active");
  if (actionName === "disable") setUserEnabled(id, false);
  if (actionName === "enable") setUserEnabled(id, true);
  if (actionName === "delete") deleteManagedUser(id);
  if (actionName === "verify") verifyUserEmail(id);
  if (actionName === "reset") sendUserPasswordReset(id);
}

function handleUserTableChange(event) {
  if (event.target.matches("[data-user-select]")) updateSelectedCount();
}

function selectedUserIds() {
  return Array.from(document.querySelectorAll("[data-user-select]:checked"))
    .map(input => input.dataset.userSelect).filter(Boolean);
}

function updateSelectedCount() {
  const count = selectedUserIds().length;
  setText("p5UsersSelectedCount", `${count} selected`);
}

function toggleAllVisibleUsers(event) {
  const checked = !!event.target.checked;
  const ids = new Set(visibleFilteredUsers().map(user => String(user.id)));
  document.querySelectorAll("[data-user-select]").forEach(input => {
    if (ids.has(String(input.dataset.userSelect))) input.checked = checked;
  });
  updateSelectedCount();
}

async function bulkSetUserStatus(status) {
  if (userListProfileFallback) { message("Bulk account controls require deployment of the rk-user-admin Supabase Edge Function."); return; }
  const ids = selectedUserIds().filter(id => id !== String(superAdminUserId));
  if (!ids.length) { message("Select at least one other user first."); return; }
  const label = status === "suspended" ? "suspend" : "activate";
  if (!confirm(`${label[0].toUpperCase() + label.slice(1)} ${ids.length} selected account(s)? Super Admin accounts are protected.`)) return;
  try {
    message(`Updating ${ids.length} account(s)…`);
    const result = await callUserAdmin("bulk_status", { user_ids: ids, status });
    message(`Bulk update finished. Updated: ${result.updated_count ?? 0}; skipped/failed: ${result.failed_count ?? 0}.`);
    await refreshUserManagement();
  } catch (error) { message("Bulk update failed: " + error.message); }
}

function showUserDetails(userId) {
  const user = users.find(item => String(item.id) === String(userId));
  const detail = $("p5UserDetail");
  if (!user || !detail) return;
  const fields = [
    ["User ID", user.id], ["Email", user.email], ["Role", userRole(user).replaceAll("_", " ")],
    ["Email verified", userListProfileFallback ? "Not available until Edge Function deployment" : (user.email_confirmed_at ? formatDate(user.email_confirmed_at) : "No")],
    ["Account status", userListProfileFallback ? "Not available until Edge Function deployment" : (user.is_active === false ? `Disabled${userIsSuspended(user) ? " · Suspended" : ""}` : (userIsSuspended(user) ? "Suspended" : "Active"))],
    ["Last sign-in", userListProfileFallback ? "Not available" : formatDate(user.last_sign_in_at)], ["Joined", formatDate(user.created_at)],
    ["Last updated", formatDate(user.updated_at)]
  ];
  detail.innerHTML = `<div class="p5-user-detail-head"><div><span class="p5-eyebrow">MEMBER PROFILE</span><h3>${escapeHTML(user.full_name || user.username || "Member")}</h3></div><button type="button" class="btn secondary" data-user-detail-close>Close</button></div>
    <dl>${fields.map(([label,value]) => `<div><dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value)}</dd></div>`).join("")}</dl>
    <form id="p5UserEditForm" class="p5-user-edit-form" data-edit-user-id="${escapeHTML(user.id)}">
      <h4>Edit Profile Details</h4>
      <label>Full name<input id="p5EditFullName" maxlength="80" value="${escapeHTML(user.full_name || "")}" required></label>
      <label>Permanent Username (Non-Changeable)<input id="p5EditUsername" maxlength="30" value="${escapeHTML(user.username || "")}" readonly style="background:#eef2f7;color:#475569;cursor:not-allowed;" title="Auto-assigned from full name and cannot be changed"></label>
      <label>Phone<input id="p5EditPhone" maxlength="30" value="${escapeHTML(user.phone || "")}" inputmode="tel"></label>
      <label class="p5-user-edit-bio">Bio<textarea id="p5EditBio" maxlength="500" rows="3">${escapeHTML(user.bio || "")}</textarea></label>
      <div class="p5-user-edit-actions"><button class="btn" type="submit" ${userListProfileFallback ? "disabled" : ""}>Save Profile</button><button class="btn secondary" type="button" data-user-detail-close>Close</button></div>
    </form>`;
  detail.hidden = false;
  detail.scrollIntoView?.({behavior:"smooth", block:"nearest"});
}

async function saveUserProfile(event) {
  event.preventDefault();
  if (userListProfileFallback) { message("Profile editing requires deployment of the rk-user-admin Supabase Edge Function."); return; }
  const form = event.currentTarget;
  const userId = form.dataset.editUserId;
  const patch = {
    user_id: userId,
    full_name: $("p5EditFullName")?.value.trim() || "",
    username: $("p5EditUsername")?.value.trim() || "",
    phone: $("p5EditPhone")?.value.trim() || "",
    bio: $("p5EditBio")?.value.trim() || ""
  };
  if (!patch.full_name) { message("Full name is required."); return; }
  if (patch.username && !/^[A-Za-z0-9_]{3,30}$/.test(patch.username)) { message("Username must be 3–30 letters, numbers or underscores."); return; }
  try {
    message("Saving user profile…");
    await callUserAdmin("update_profile", patch);
    message("User profile updated successfully.");
    await loadUsers();
    showUserDetails(userId);
    await loadUserActivity();
  } catch (error) { message("Profile update failed: " + error.message); }
}


async function verifyMpinBeforeSensitiveAction(actionLabel) {
  if (window.RK_MPIN && typeof window.RK_MPIN.confirmAction === "function") {
    return await window.RK_MPIN.confirmAction(actionLabel);
  }
  return true;
}

async function updateRole(userId) {
  if (userListProfileFallback) { message("Role changes require deployment of the rk-user-admin Supabase Edge Function."); return; }
  const select = document.querySelector(`[data-role-select="${CSS.escape(userId)}"]`);
  const target = users.find(user => String(user.id) === String(userId));
  if (!select || !target) return;
  const newRole = select.value;
  if (!roles.includes(newRole) || newRole === "user") { message("Choose one of the six supported roles."); return; }
  if (String(userId) === String(superAdminUserId)) { message("You cannot change your own Super Admin role here."); return; }
  if (!confirm(`Change ${target.full_name || target.email || "this user"} to ${newRole.replaceAll("_", " ")}?`)) return;
  try {
    message("Updating user role securely…");
    await callUserAdmin("update_role", { user_id: userId, role: newRole });
    message("User role updated successfully.");
    await loadUsers(); await loadOverview(); await loadUserActivity(); await loadLogs();
  } catch (error) { message("Role update failed: " + error.message); console.error(error); }
}

async function setUserStatus(userId, status) {
  if (userListProfileFallback) { message("Account status changes require deployment of the rk-user-admin Supabase Edge Function."); return; }
  const target = users.find(user => String(user.id) === String(userId));
  if (!target) return;
  if (String(userId) === String(superAdminUserId)) { message("Your own account cannot be suspended from this panel."); return; }
  const actionLabel = status === "suspended" ? "suspend" : "reactivate";
  if (!confirm(`${actionLabel[0].toUpperCase() + actionLabel.slice(1)} ${target.full_name || target.email || "this account"}?`)) return;
  try {
    message(status === "suspended" ? "Suspending account…" : "Reactivating account…");
    await callUserAdmin("set_status", { user_id: userId, status });
    message(status === "suspended" ? "Account suspended. New sign-ins and token refreshes will be blocked; an already-issued access token can remain valid until its expiry." : "Account reactivated.");
    await loadUsers(); await loadUserActivity();
  } catch (error) { message("Account status update failed: " + error.message); }
}

async function setUserEnabled(userId, enabled) {
  if (userListProfileFallback) { message("Enable/Disable requires deployment of the rk-user-admin Edge Function."); return; }
  const target = users.find(user => String(user.id) === String(userId));
  if (!target) return;
  if (String(userId) === String(superAdminUserId)) { message("Your own account cannot be disabled."); return; }
  const prompt = enabled
    ? `Enable ${target.email || "this account"}? It will remain suspended if Suspend is still active.`
    : `Disable ${target.email || "this account"}? Website access and sign-in will be blocked.`;
  if (!confirm(prompt)) return;
  try {
    message(enabled ? "Enabling account…" : "Disabling account…");
    await callUserAdmin("set_enabled", { user_id:userId, enabled });
    message(enabled ? "Account enabled." : "Account disabled.");
    await loadUsers(); await loadUserActivity();
  } catch (error) { message("Enable/Disable failed: " + error.message); }
}

async function deleteManagedUser(userId) {
  if (!(await verifyMpinBeforeSensitiveAction("permanently deleting this user account"))) return;
  if (userListProfileFallback) { message("Account deletion requires deployment of the rk-user-admin Edge Function."); return; }
  const target = users.find(user => String(user.id) === String(userId));
  if (!target) return;
  if (String(userId) === String(superAdminUserId)) { message("You cannot delete your own account from User Management."); return; }
  const expected = `DELETE ${target.email || target.id}`;
  const typed = prompt(`Permanently delete ${target.email || target.id}? This removes the Auth account and owned uploads. Linked articles/comments follow existing database cascade rules. This cannot be undone.\n\nType exactly: ${expected}`);
  if (typed === null) return;
  if (typed.trim() !== expected) { message("Deletion cancelled: confirmation text did not match."); return; }
  try {
    message("Deleting account and owned files securely…");
    const result = await callUserAdmin("delete_user", { user_id:userId, confirmation:expected });
    message(`Account permanently deleted. Removed ${result.removed_storage_files || 0} owned storage file(s).`);
    await loadUsers(); await loadUserActivity(); await loadOverview(); await loadLogs();
  } catch (error) { message("Account deletion failed: " + error.message); }
}

async function verifyUserEmail(userId) {
  if (userListProfileFallback) { message("Email verification control requires deployment of the rk-user-admin Supabase Edge Function."); return; }
  const target = users.find(user => String(user.id) === String(userId));
  if (!target) return;
  if (target.email_confirmed_at) { message("This email is already verified."); return; }
  if (!confirm(`Mark ${target.email || "this user's email"} as verified? Only do this after checking the user's identity.`)) return;
  try {
    message("Verifying email address…");
    await callUserAdmin("verify_email", { user_id: userId });
    message("Email verification updated.");
    await loadUsers(); await loadUserActivity();
  } catch (error) { message("Email verification failed: " + error.message); }
}

async function sendUserPasswordReset(userId) {
  const target = users.find(user => String(user.id) === String(userId));
  if (!target?.email) { message("This account does not have an email address."); return; }
  if (!confirm(`Send a password reset email to ${target.email}?`)) return;
  try {
    message("Requesting password reset email…");
    const { error } = await db.auth.resetPasswordForEmail(target.email, {
      redirectTo: `${location.origin}/reset-password.html`
    });
    if (error) throw error;
    message("Password reset request submitted. The email provider may take a short time to deliver it.");
    await recordClientAudit("password_reset_requested", userId, {email:target.email});
  } catch (error) { message("Password reset request failed: " + error.message); }
}

async function recordClientAudit(action, targetUserId, details = {}) {
  try { await callUserAdmin("record_activity", { activity_action: action, target_user_id: targetUserId, details }); }
  catch (error) { console.warn("Could not save user activity:", error); }
}

async function inviteUser(event) {
  event.preventDefault();
  if (userListProfileFallback) { message("Invitations require deployment of the rk-user-admin Supabase Edge Function."); return; }
  const fullName = $("p5InviteName")?.value.trim() || "";
  const email = $("p5InviteEmail")?.value.trim().toLowerCase() || "";
  if (!fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { message("Enter a full name and valid email address."); return; }
  try {
    message("Sending invitation…");
    await callUserAdmin("invite_user", { email, full_name: fullName, redirect_to: `${location.origin}/index.html` });
    $("p5InviteUserForm")?.reset();
    message(`Invitation sent to ${email}. New members start as Reader.`);
    await loadUsers(); await loadUserActivity();
  } catch (error) { message("Invitation failed: " + error.message); }
}

async function loadUserActivity() {
  const tbody = $("p5UserActivityTable");
  if (tbody) tbody.innerHTML = '<tr><td colspan="4">Loading activity…</td></tr>';
  try {
    const result = await callUserAdmin("list_activity");
    const items = Array.isArray(result.activities) ? result.activities : [];
    if (!tbody) return;
    tbody.innerHTML = items.length ? items.map(item => `<tr>
      <td>${escapeHTML(String(item.action || "").replaceAll("_", " "))}</td>
      <td>${escapeHTML(item.target_user_id || "—")}</td>
      <td><code>${escapeHTML(JSON.stringify(item.details || {}))}</code></td>
      <td>${escapeHTML(formatDate(item.created_at))}</td>
    </tr>`).join("") : '<tr><td colspan="4">No user-management activity recorded yet.</td></tr>';
  } catch (error) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="4">Activity could not be loaded: ${escapeHTML(error.message)}</td></tr>`;
  }
}

function exportUsersCSV() {
  const columns = ["id", "full_name", "username", "email", "phone", "role", "email_confirmed_at", "last_sign_in_at", "created_at", "banned_until", "is_active", "is_suspended"];
  const quote = value => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const csv = [columns.join(","), ...users.map(user => columns.map(key => quote(key === "role" ? userRole(user) : user[key])).join(","))].join("\r\n");
  const blob = new Blob(["\ufeff" + csv], {type:"text/csv;charset=utf-8;"});
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = `rk-blogsphere-users-${new Date().toISOString().slice(0,10)}.csv`;
  document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
}

/* ADMIN LIST */
function renderAdmins() {
  const adminUsers = users.filter(user => ["admin", "super_admin"].includes(userRole(user)));
  const adminList = $("p5AdminList");
  if (!adminList) return;
  adminList.innerHTML = adminUsers.length ? adminUsers.map(user => `
    <div class="p5-system-item"><strong>${escapeHTML(user.full_name || user.username || "User")}</strong><br>${escapeHTML(user.email || "")}<br>Role: ${escapeHTML(userRole(user))}<br>Status: ${userIsSuspended(user) ? "Suspended" : "Active"}</div>
  `).join("") : "<p>No admins found.</p>";
}

/* ARTICLE MANAGEMENT — Super Admin only */

function articleMessage(text, isError = false) {
  const box = $("p5ArticleMessage");
  if (!box) return;
  box.hidden = !text;
  box.textContent = text || "";
  box.classList.toggle("is-error", Boolean(isError));
}

function articleSlug(value) {
  return String(value || "")
    .normalize("NFKD")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "article";
}

function categoryLabel(categoryId) {
  return articleCategories.find(item => item.id === categoryId)?.name || "Uncategorised";
}

function authorLabel(authorId) {
  const author = articleAuthors[authorId];
  if (author) return author.full_name || author.username || "Member";
  return authorId ? `User ${String(authorId).slice(0, 8)}…` : "Unknown";
}

async function loadArticles() {
  articleMessage("Loading articles…");
  $("p5ArticleTable").innerHTML = '<tr><td colspan="7">Loading articles…</td></tr>';

  try {
    const [postResult, categoryResult] = await Promise.all([
      db.from("posts")
        .select("id,title,slug,excerpt,content,cover_image,category_id,status,featured,views,created_at,updated_at,published_at,author_id")
        .order("created_at", { ascending: false })
        .range(0, 999),
      db.from("categories")
        .select("id,name,slug")
        .order("name", { ascending: true })
    ]);

    if (postResult.error) throw postResult.error;
    if (categoryResult.error) throw categoryResult.error;

    articles = postResult.data || [];
    articleCategories = categoryResult.data || [];

    const authorIds = [...new Set(articles.map(post => post.author_id).filter(Boolean))];
    articleAuthors = {};
    if (authorIds.length) {
      const { data: authorRows, error: authorError } = await db
        .from("profiles")
        .select("id,full_name,username")
        .in("id", authorIds);
      if (!authorError) {
        for (const author of authorRows || []) articleAuthors[author.id] = author;
      } else {
        console.warn("Article author labels could not be loaded:", authorError.message);
      }
    }

    renderArticles();
    renderArticleCategories();
    articleMessage(`${articles.length} article(s) loaded.`, false);
  } catch (error) {
    articles = [];
    articleCategories = [];
    articleAuthors = {};
    renderArticles();
    renderArticleCategories();
    articleMessage(`Could not load articles: ${error.message}. Check the posts/categories SELECT policies for the Super Admin role.`, true);
    console.error("Super Admin article loading failed:", error);
  }
}

function renderArticles() {
  const search = ($("p5ArticleSearch")?.value || "").trim().toLowerCase();
  const statusFilter = $("p5ArticleStatusFilter")?.value || "";
  const filtered = articles.filter(post => {
    const text = `${post.title || ""} ${post.slug || ""} ${post.excerpt || ""}`.toLowerCase();
    return (!search || text.includes(search)) && (!statusFilter || post.status === statusFilter);
  });

  const count = status => articles.filter(post => post.status === status).length;
  setText("p5ArticleTotalCount", articles.length);
  setText("p5ArticlePublishedCount", count("published"));
  setText("p5ArticlePendingCount", count("pending"));
  setText("p5ArticleDraftCount", count("draft"));
  setText("p5ArticleFeaturedCount", articles.filter(post => post.featured).length);

  const tbody = $("p5ArticleTable");
  if (!tbody) return;
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7">${articles.length ? "No articles match this search/filter." : "No articles found."}</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(post => {
    const id = escapeHTML(post.id);
    const status = String(post.status || "draft");
    const safeStatus = escapeHTML(status);
    const statusClass = ["published", "pending", "draft", "rejected", "archived"].includes(status) ? status : "other";
    const knownStatuses = ["draft", "pending", "published", "rejected", "archived"];
    const statusValues = knownStatuses.includes(status) ? knownStatuses : [status, ...knownStatuses];
    const statusOptions = statusValues.map(value =>
      `<option value="${escapeHTML(value)}" ${value === status ? "selected" : ""}>${knownStatuses.includes(value) ? value[0].toUpperCase() + value.slice(1) : `Legacy: ${escapeHTML(value)}`}</option>`
    ).join("");
    return `
      <tr>
        <td class="p5-article-title-cell"><strong>${escapeHTML(post.title || "Untitled article")}</strong><small>/${escapeHTML(post.slug || "")}</small><small>Created ${escapeHTML(formatDate(post.created_at))}</small></td>
        <td>${escapeHTML(authorLabel(post.author_id))}</td>
        <td>${escapeHTML(categoryLabel(post.category_id))}</td>
        <td><span class="p5-article-status ${statusClass}">${safeStatus}</span></td>
        <td>${Number(post.views || 0).toLocaleString()}</td>
        <td>${post.featured ? "★ Yes" : "—"}</td>
        <td class="p5-article-actions">
          <button type="button" class="btn secondary" data-article-edit="${id}">Edit</button>
          <button type="button" class="btn secondary" data-article-feature="${id}">${post.featured ? "Unfeature" : "Feature"}</button>
          <div class="p5-article-status-action"><select aria-label="Status for ${escapeHTML(post.title || "article")}" data-article-status="${id}">${statusOptions}</select><button type="button" class="btn secondary" data-article-status-save="${id}">Apply</button></div>
          <button type="button" class="btn danger" data-article-delete="${id}">Delete</button>
        </td>
      </tr>
    `;
  }).join("");
}

function renderArticleCategories() {
  const host = $("p5ArticleCategoryList");
  const select = $("p5ArticleCategory");
  if (!host || !select) return;

  select.innerHTML = '<option value="">Uncategorised</option>' + articleCategories.map(category =>
    `<option value="${escapeHTML(category.id)}">${escapeHTML(category.name)}</option>`
  ).join("");

  host.innerHTML = articleCategories.length ? articleCategories.map(category => `
    <div class="p5-category-row">
      <strong>${escapeHTML(category.name)}</strong>
      <span>${escapeHTML(category.slug || "")}</span>
      <div><button class="btn secondary" type="button" data-category-rename="${escapeHTML(category.id)}">Rename</button><button class="btn danger" type="button" data-category-delete="${escapeHTML(category.id)}">Delete</button></div>
    </div>
  `).join("") : '<p class="p5-muted">No categories yet. Add the first category above.</p>';
}

function openArticleEditor(post = null) {
  const editor = $("p5ArticleEditor");
  $("p5ArticleForm").reset();
  $("p5ArticleId").value = post?.id || "";
  setText("p5ArticleEditorTitle", post ? "Edit article" : "Create new article");
  $("p5ArticleTitle").value = post?.title || "";
  $("p5ArticleSlug").value = post?.slug || "";
  $("p5ArticleExcerpt").value = post?.excerpt || "";
  $("p5ArticleCover").value = post?.cover_image || "";
  $("p5ArticleContent").value = post?.content || "";
  const statusSelect = $("p5ArticleStatus");
  const savedStatus = post?.status || "draft";
  if (![...statusSelect.options].some(option => option.value === savedStatus)) {
    const legacyOption = document.createElement("option");
    legacyOption.value = savedStatus;
    legacyOption.textContent = `Legacy: ${savedStatus}`;
    statusSelect.add(legacyOption, 0);
  }
  statusSelect.value = savedStatus;
  $("p5ArticleFeatured").checked = Boolean(post?.featured);
  renderArticleCategories();
  $("p5ArticleCategory").value = post?.category_id || "";
  editor.hidden = false;
  editor.scrollIntoView({ behavior: "smooth", block: "start" });
  $("p5ArticleTitle").focus();
}

function closeArticleEditor() {
  $("p5ArticleEditor").hidden = true;
  $("p5ArticleForm").reset();
  $("p5ArticleId").value = "";
}

async function saveArticle(event) {
  event.preventDefault();
  const id = $("p5ArticleId").value;
  const existing = id ? articles.find(item => item.id === id) : null;
  const title = $("p5ArticleTitle").value.trim();
  const content = $("p5ArticleContent").value.trim();
  const status = $("p5ArticleStatus").value;
  let slug = articleSlug($("p5ArticleSlug").value || title);
  if (!id && !$("p5ArticleSlug").value.trim()) slug += `-${Date.now().toString(36)}`;

  if (!title || !content) {
    articleMessage("Article title and content are required.", true);
    return;
  }

  const now = new Date().toISOString();
  const patch = {
    title,
    slug,
    excerpt: $("p5ArticleExcerpt").value.trim(),
    content,
    cover_image: $("p5ArticleCover").value.trim() || null,
    category_id: $("p5ArticleCategory").value || null,
    status,
    featured: $("p5ArticleFeatured").checked,
    published_at: status === "published" ? (existing?.published_at || now) : null,
    updated_at: now
  };

  try {
    articleMessage(id ? "Saving article changes…" : "Creating article…");
    let result;
    if (id) {
      result = await db.from("posts").update(patch).eq("id", id);
    } else {
      if (!superAdminUserId) throw new Error("Your Super Admin session could not be identified. Sign in again.");
      result = await db.from("posts").insert({ ...patch, author_id: superAdminUserId });
    }
    if (result.error) throw result.error;
    closeArticleEditor();
    await loadArticles();
    await loadOverview();
    await loadLogs();
    articleMessage(id ? "Article updated successfully." : "Article created successfully.");
  } catch (error) {
    articleMessage(`Article save failed: ${error.message}. Supabase posts INSERT/UPDATE policy may need to allow Super Admin.`, true);
    console.error("Article save failed:", error);
  }
}

async function setArticleStatus(postId, status) {
  if (!["draft", "pending", "published", "rejected", "archived"].includes(status)) {
    articleMessage("Invalid article status.", true);
    return;
  }
  const post = articles.find(item => item.id === postId);
  const patch = {
    status,
    published_at: status === "published" ? (post?.published_at || new Date().toISOString()) : null,
    updated_at: new Date().toISOString()
  };
  try {
    articleMessage("Updating article status…");
    const { error } = await db.from("posts").update(patch).eq("id", postId);
    if (error) throw error;
    await loadArticles();
    await loadOverview();
    await loadLogs();
    articleMessage(`Article status changed to ${status}.`);
  } catch (error) {
    articleMessage(`Status update failed: ${error.message}. Check the existing posts UPDATE policy for Super Admin.`, true);
    console.error(error);
  }
}

async function handleArticleAction(event) {
  const button = event.target.closest("button");
  if (!button) return;
  const editId = button.dataset.articleEdit;
  const featureId = button.dataset.articleFeature;
  const statusId = button.dataset.articleStatusSave;
  const deleteId = button.dataset.articleDelete;

  if (editId) {
    const post = articles.find(item => item.id === editId);
    if (post) openArticleEditor(post);
    return;
  }
  if (featureId) {
    const post = articles.find(item => item.id === featureId);
    if (!post) return;
    try {
      articleMessage("Updating featured setting…");
      const { error } = await db.from("posts").update({ featured: !post.featured, updated_at: new Date().toISOString() }).eq("id", featureId);
      if (error) throw error;
      await loadArticles();
      articleMessage(`Article ${!post.featured ? "marked as featured" : "removed from featured"}.`);
    } catch (error) {
      articleMessage(`Feature update failed: ${error.message}. Check the existing posts UPDATE policy.`, true);
    }
    return;
  }
  if (statusId) {
    const select = document.querySelector(`[data-article-status="${CSS.escape(statusId)}"]`);
    if (select) await setArticleStatus(statusId, select.value);
    return;
  }
  if (deleteId) {
    const post = articles.find(item => item.id === deleteId);
    if (!confirm(`Permanently delete “${post?.title || "this article"}”? This action cannot be undone.`)) return;
    try {
      articleMessage("Deleting article…");
      const { error } = await db.from("posts").delete().eq("id", deleteId);
      if (error) throw error;
      await loadArticles();
      await loadOverview();
      await loadLogs();
      articleMessage("Article deleted.");
    } catch (error) {
      articleMessage(`Delete failed: ${error.message}. Check the existing posts DELETE policy for Super Admin.`, true);
      console.error(error);
    }
  }
}

async function createArticleCategory(event) {
  event.preventDefault();
  const input = $("p5ArticleCategoryName");
  const name = input.value.trim();
  if (!name) return;
  try {
    const slugBase = articleSlug(name);
    const slug = `${slugBase}-${Date.now().toString(36)}`;
    articleMessage("Creating category…");
    const { error } = await db.from("categories").insert({ name, slug });
    if (error) throw error;
    input.value = "";
    await loadArticles();
    articleMessage("Category added.");
  } catch (error) {
    articleMessage(`Category creation failed: ${error.message}. Check the existing categories INSERT policy.`, true);
  }
}

async function handleArticleCategoryAction(event) {
  const button = event.target.closest("button");
  if (!button) return;
  const renameId = button.dataset.categoryRename;
  const deleteId = button.dataset.categoryDelete;

  if (renameId) {
    const category = articleCategories.find(item => item.id === renameId);
    if (!category) return;
    const nextName = prompt("Enter the new category name:", category.name);
    if (nextName === null) return;
    const name = nextName.trim();
    if (!name) {
      articleMessage("Category name cannot be empty.", true);
      return;
    }
    try {
      const { error } = await db.from("categories").update({ name, slug: articleSlug(name) }).eq("id", renameId);
      if (error) throw error;
      await loadArticles();
      articleMessage("Category renamed.");
    } catch (error) {
      articleMessage(`Category rename failed: ${error.message}. The category name/slug may already exist.`, true);
    }
    return;
  }

  if (deleteId) {
    const category = articleCategories.find(item => item.id === deleteId);
    if (!confirm(`Delete category “${category?.name || "this category"}”? Articles will remain; their category will be cleared when the database foreign key uses ON DELETE SET NULL.`)) return;
    try {
      const { error } = await db.from("categories").delete().eq("id", deleteId);
      if (error) throw error;
      await loadArticles();
      articleMessage("Category deleted.");
    } catch (error) {
      articleMessage(`Category delete failed: ${error.message}. Check the existing categories DELETE policy.`, true);
    }
  }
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
  { id: "classic", name: "Royal Classic", desc: "Clean daylight white & royal blue", bg: "#f7f8fc", surface: "#ffffff", primary: "#1d4ed8", text: "#172033" },
  { id: "dark", name: "Midnight Obsidian", desc: "Sleek dark slate & luminous blue", bg: "#0f172a", surface: "#1e293b", primary: "#38bdf8", text: "#f1f5f9" },
  { id: "ocean", name: "Ocean Breeze", desc: "Coastal aqua tint & deep teal", bg: "#e6f6fa", surface: "#ffffff", primary: "#0891b2", text: "#133447" },
  { id: "forest", name: "Emerald Forest", desc: "Botanical mint & rich green", bg: "#ecf7ee", surface: "#ffffff", primary: "#15803d", text: "#143322" },
  { id: "sunset", name: "Sunset Coral", desc: "Warm peach glow & coral orange", bg: "#fff3eb", surface: "#ffffff", primary: "#ea580c", text: "#431d12" },
  { id: "royal", name: "Imperial Purple", desc: "Luxury lavender & deep violet", bg: "#f3efff", surface: "#ffffff", primary: "#6d28d9", text: "#271a45" },
  { id: "rose", name: "Rose Velvet", desc: "Soft blush surface & crimson rose", bg: "#fff1f5", surface: "#ffffff", primary: "#be185d", text: "#48182e" },
  { id: "minimal", name: "Nordic Minimal", desc: "Studio monochrome & crisp ink", bg: "#f4f4f5", surface: "#ffffff", primary: "#27272a", text: "#18181b" },
  { id: "gold", name: "Champagne Gold", desc: "Warm ivory & metallic bronze", bg: "#fbf7ea", surface: "#ffffff", primary: "#a16207", text: "#3b2f14" },
  { id: "neon", name: "Cyber Neon", desc: "Ultra-dark cyber & electric purple", bg: "#0d0e1a", surface: "#1a1c30", primary: "#a855f7", text: "#f8fafc" }
];

async function saveSiteSetting(key,value){
  const {error}=await db.from("site_settings").upsert({key,value},{onConflict:"key"});
  if(error)throw error;
}

async function saveRegistrationStatus() {
  const enabled = Boolean($("p5RegistrationEnabled")?.checked);
  const status = $("p5RegistrationStatus");
  try {
    if (status) status.textContent = "Saving registration setting…";
    await saveSiteSetting("registration_enabled", enabled);
    const { data, error } = await db.rpc("get_public_registration_status");
    if (error) throw new Error("The setting was saved, but the public registration status could not be verified. Run RK_BlogSphere_Vault_Registration_Setup.sql in Supabase.");
    if (Boolean(data) !== enabled) throw new Error("Supabase returned a different registration status. Refresh and check the site_settings table.");
    settings.registration_enabled = enabled;
    if (status) status.textContent = enabled ? "Registration is ON. New visitors can create accounts." : "Registration is OFF. Existing members can still sign in; new public signups are blocked.";
    message(enabled ? "Public registration enabled and verified." : "Public registration disabled and verified.");
    window.RK_HEADER?.refresh?.();
  } catch (error) {
    if (status) status.textContent = "Could not verify registration setting: " + error.message;
    message("Registration setting error: " + error.message);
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
    settings.public_links = publicLinks;
    try { localStorage.setItem("rkb_cached_public_links", JSON.stringify(publicLinks)); } catch (_) {}
    if ($("rkFcFbLinks")) $("rkFcFbLinks").textContent = "Useful links saved & published to footer ✓";
    if (window.RK_HEADER?.refresh) { try { await window.RK_HEADER.refresh(); } catch (_) {} }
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
    // Persist the complete list first, then immediately render it in the current
    // Super Admin session. This avoids waiting for a second public-RPC request.
    await saveSiteSetting("header_ticker_items", headerTickerItems);
    window.RK_HEADER?.setRunningMessages?.(headerTickerItems);

    // Verify the public read path separately. Never replace the freshly saved
    // list with an empty RPC response: that would make the new message disappear.
    const { data, error } = await db.rpc("get_public_header_ticker");
    if (error) {
      message("Messages saved in site settings and shown on this page, but the public ticker service returned an error. Check that get_public_header_ticker() exists and is granted to anon/authenticated.");
      return;
    }

    let publicRows = data;
    if (typeof publicRows === "string") {
      try { publicRows = JSON.parse(publicRows || "[]"); }
      catch { publicRows = []; }
    }
    publicRows = normalizeTickerItems(publicRows);

    const expectedTexts = headerTickerItems.map(item => item.text.trim());
    const returnedTexts = publicRows.map(item => item.text.trim());
    const publicMatches = expectedTexts.length === returnedTexts.length &&
      expectedTexts.every((text, index) => text === returnedTexts[index]);

    if (!publicMatches && headerTickerItems.length) {
      message("Messages saved and shown in this Super Admin session, but the public RPC returned an empty or different list. Run the ticker verification SQL and send its result so public pages can be fixed safely.");
      return;
    }

    window.RK_HEADER?.setRunningMessages?.(publicRows);
    message("Running announcements saved and verified for public display.");
  } catch (error) {
    message("Announcement save failed: " + error.message);
  }
}

function normalizeSiteAds(value) {
  let rows = value;
  if (typeof rows === "string") { try { rows = JSON.parse(rows || "[]"); } catch { rows = []; } }
  if (!Array.isArray(rows)) return [];
  const validCards = ["glass-card", "royal-card", "neon-flash", "gold-flash", "minimal-card"];
  const validPlaces = ["all", "header", "home", "article", "footer"];
  return rows.filter(item => item && typeof item === "object" && typeof item.title === "string")
    .slice(0, 20)
    .map(item => {
      const rawSec = Number(item.auto_close_sec ?? 8);
      return {
        id: String(item.id || `ad-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`).slice(0, 80),
        title: item.title.trim().slice(0, 100),
        type: ["image", "video", "adsense"].includes(item.type) ? item.type : "image",
        placement: validPlaces.includes(item.placement) ? item.placement : "all",
        card_style: validCards.includes(item.card_style) ? item.card_style : "glass-card",
        auto_close_sec: Number.isFinite(rawSec) ? Math.max(0, Math.min(120, Math.floor(rawSec))) : 8,
        enabled: item.enabled !== false,
        image_url: String(item.image_url || "").slice(0, 2000),
        media_url: String(item.media_url || "").slice(0, 2000),
        target_url: String(item.target_url || "").slice(0, 2000),
        alt: String(item.alt || "").slice(0, 140),
        adsense_client: String(item.adsense_client || "").slice(0, 50),
        adsense_slot: String(item.adsense_slot || "").slice(0, 30)
      };
    });
}

function toggleAdTypeFields() {
  const type = $("p5AdType")?.value || "image";
  if ($("p5ImageAdFields")) $("p5ImageAdFields").hidden = type !== "image";
  if ($("p5VideoAdFields")) $("p5VideoAdFields").hidden = type !== "video";
  if ($("p5AdSenseFields")) $("p5AdSenseFields").hidden = type !== "adsense";
  if ($("p5AdTargetFields")) $("p5AdTargetFields").hidden = type === "adsense";
}

function validateAdUrl(raw, required) {
  const clean = String(raw || "").trim();
  if (!clean) {
    if (required) throw new Error("Provide a valid HTTPS media URL or upload a file first.");
    return "";
  }
  let parsed;
  try { parsed = new URL(clean); } catch { throw new Error("Enter a valid URL starting with https://."); }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only HTTP and HTTPS URLs are allowed.");
  }
  return parsed.href;
}

async function uploadAdMedia(kind) {
  const isImage = kind === "image";
  const fileInput = $(isImage ? "p5AdImageFile" : "p5AdVideoFile");
  const urlInput = $(isImage ? "p5AdImageUrl" : "p5AdVideoUrl");
  const file = fileInput?.files?.[0];
  if (!file) {
    message(`Select a ${isImage ? "banner image" : "promo video"} file first.`);
    return;
  }
  const maxBytes = isImage ? 10 * 1024 * 1024 : 50 * 1024 * 1024;
  if (file.size <= 0 || file.size > maxBytes) {
    message(`File size exceeds limit (${isImage ? "10 MB" : "50 MB"}).`);
    return;
  }
  const ext = (file.name.split(".").pop() || (isImage ? "png" : "mp4")).toLowerCase().replace(/[^a-z0-9]/g, "") || (isImage ? "png" : "mp4");
  const path = `ads/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  try {
    message(`Uploading ${isImage ? "image" : "video"} advertisement...`);
    const { error } = await db.storage.from("rk-ad-media").upload(path, file, { upsert: false, contentType: file.type });
    if (error) throw error;
    const pubUrl = db.storage.from("rk-ad-media").getPublicUrl(path).data?.publicUrl;
    if (!pubUrl) throw new Error("Public URL could not be resolved.");
    if (urlInput) urlInput.value = pubUrl;
    message(`${isImage ? "Image" : "Video"} uploaded successfully! Click Add to Flash Card Queue.`);
  } catch (err) {
    message("Ad media upload failed: " + (err.message || err));
  }
}

function buildAdFromForm() {
  if (siteAds.length >= 20) throw new Error("Maximum 20 advertisements allowed.");
  const title = ($("p5AdTitle")?.value || "").trim();
  const type = $("p5AdType")?.value || "image";
  const placement = $("p5AdPlacement")?.value || "all";
  const cardStyle = $("p5AdCardStyle")?.value || "glass-card";
  const rawTimer = Number($("p5AdTimerSec")?.value ?? 8);
  const timerSec = Number.isFinite(rawTimer) ? Math.max(0, Math.min(120, Math.floor(rawTimer))) : 8;
  const enabled = Boolean($("p5AdEnabled")?.checked ?? true);

  if (!title) throw new Error("Enter an advertisement title.");
  const ad = {
    id: `ad-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    type,
    placement,
    card_style: cardStyle,
    auto_close_sec: timerSec,
    enabled
  };
  if (type === "image") {
    ad.image_url = validateAdUrl($("p5AdImageUrl")?.value, true);
    ad.target_url = validateAdUrl($("p5AdTargetUrl")?.value, false);
    ad.alt = ($("p5AdAlt")?.value || "").trim().slice(0, 140) || title;
  } else if (type === "video") {
    ad.media_url = validateAdUrl($("p5AdVideoUrl")?.value, true);
    ad.target_url = validateAdUrl($("p5AdTargetUrl")?.value, false);
    ad.alt = ($("p5AdVideoAlt")?.value || "").trim().slice(0, 140) || title;
  } else if (type === "adsense") {
    ad.adsense_client = ($("p5AdsenseClient")?.value || "").trim();
    ad.adsense_slot = ($("p5AdsenseSlot")?.value || "").trim();
    if (!/^ca-pub-\d{10,30}$/.test(ad.adsense_client)) throw new Error("Enter a valid AdSense Publisher ID (ca-pub-...).");
    if (!/^\d{5,20}$/.test(ad.adsense_slot)) throw new Error("Enter a valid numeric AdSense Slot ID.");
  }
  return ad;
}

function addSiteAd() {
  try {
    const ad = buildAdFromForm();
    siteAds.push(ad);
    if ($("p5AdTitle")) $("p5AdTitle").value = "";
    if ($("p5AdImageFile")) $("p5AdImageFile").value = "";
    if ($("p5AdVideoFile")) $("p5AdVideoFile").value = "";
    if ($("p5AdImageUrl")) $("p5AdImageUrl").value = "";
    if ($("p5AdVideoUrl")) $("p5AdVideoUrl").value = "";
    if ($("p5AdTargetUrl")) $("p5AdTargetUrl").value = "";
    if ($("p5AdAlt")) $("p5AdAlt").value = "";
    if ($("p5AdVideoAlt")) $("p5AdVideoAlt").value = "";
    if ($("p5AdsenseClient")) $("p5AdsenseClient").value = "";
    if ($("p5AdsenseSlot")) $("p5AdsenseSlot").value = "";
    renderSiteAdsEditor();
    const st = $("p5AdsStatusMsg");
    if (st) { st.style.color = "#1d4ed8"; st.textContent = "Flash card ad added to queue. Click Save & Publish Advertisements."; }
  } catch (err) {
    message("Ad validation: " + err.message);
  }
}

async function handleSiteAdListAction(event) {
  const toggleBtn = event.target.closest("[data-ad-toggle]");
  const removeBtn = event.target.closest("[data-ad-remove]");
  const previewBtn = event.target.closest("[data-ad-preview]");
  if (previewBtn) {
    const idx = Number(previewBtn.dataset.adPreview);
    const targetAd = siteAds[idx];
    if (targetAd && window.RK_ADS?.preview) {
      try { sessionStorage.removeItem("rkb_popup_ad_closed_" + targetAd.id); } catch (_) {}
      window.RK_ADS.preview(targetAd);
    }
    return;
  }
  if (toggleBtn) {
    const idx = Number(toggleBtn.dataset.adToggle);
    if (siteAds[idx]) {
      siteAds[idx].enabled = !siteAds[idx].enabled;
      renderSiteAdsEditor();
      await saveSiteAds();
    }
  } else if (removeBtn) {
    const idx = Number(removeBtn.dataset.adRemove);
    siteAds.splice(idx, 1);
    renderSiteAdsEditor();
    await saveSiteAds();
  }
}

async function saveSiteAds() {
  const st = $("p5AdsStatusMsg");
  try {
    const pendingTitle = ($("p5AdTitle")?.value || "").trim();
    if (pendingTitle) {
      try {
        const autoAd = buildAdFromForm();
        siteAds.push(autoAd);
        if ($("p5AdTitle")) $("p5AdTitle").value = "";
      } catch (_) {}
    }
    if (st) { st.style.color = "#1d4ed8"; st.textContent = "Saving popup flash card advertisements..."; }
    await saveSiteSetting("site_ads", siteAds);
    settings.site_ads = siteAds;
    try { localStorage.setItem("rkb_cached_site_ads", JSON.stringify(siteAds)); } catch (_) {}
    renderSiteAdsEditor();
    if (window.RK_HEADER?.refresh) { try { await window.RK_HEADER.refresh(); } catch (_) {} }
    if (st) { st.style.color = "#15803d"; st.textContent = `Saved ${siteAds.length} popup flash card ad(s) successfully!`; }
    message("Advertisements saved and published.");
  } catch (err) {
    if (st) { st.style.color = "#dc2626"; st.textContent = "Save failed: " + err.message; }
    message("Ad save error: " + err.message);
  }
}

function renderSiteAdsEditor() {
  const host = $("p5AdsList");
  setText("p5AdsTotalCount", siteAds.length);
  setText("p5AdsActiveCount", siteAds.filter(a => a.enabled).length);
  setText("p5AdsPausedCount", siteAds.filter(a => !a.enabled).length);
  if (!host) return;
  if (!siteAds.length) {
    host.innerHTML = '<p class="p5-muted">No advertisements configured yet. Add a popup flash card ad above.</p>';
    return;
  }
  const cardLabels = {
    "glass-card": "Glass Frost",
    "royal-card": "Royal Blue",
    "neon-flash": "Cyber Neon",
    "gold-flash": "Champagne Gold",
    "minimal-card": "Clean Light"
  };
  const placeLabels = { all: "All Pages", header: "Header", home: "Homepage", article: "Articles", footer: "Footer" };
  host.innerHTML = siteAds.map((ad, index) => `
    <article class="p5-ad-row">
      <div class="p5-ad-row-main">
        <strong>${escapeHTML(ad.title)}</strong>
        <span>${escapeHTML(ad.type.toUpperCase())} · ${escapeHTML(placeLabels[ad.placement] || ad.placement)} · Card: ${escapeHTML(cardLabels[ad.card_style] || ad.card_style)} · Timer: ${Number(ad.auto_close_sec) > 0 ? `${Number(ad.auto_close_sec)}s auto-close` : "Manual close"}</span>
      </div>
      <span class="p5-ad-status ${ad.enabled ? "is-enabled" : "is-disabled"}">${ad.enabled ? "Active" : "Paused"}</span>
      <div class="p5-ad-row-actions">
        <button type="button" class="btn secondary" data-ad-preview="${index}">Preview</button>
        <button type="button" class="btn secondary" data-ad-toggle="${index}">${ad.enabled ? "Pause" : "Enable"}</button>
        <button type="button" class="p5-remove-link" data-ad-remove="${index}">Remove</button>
      </div>
    </article>`).join("");
}

async function saveHomePoster() {
  const chosen = document.querySelector('input[name="rkHomePoster"]:checked');
  if (!chosen) { message("Choose a homepage poster design first."); return; }
  try {
    message("Saving homepage poster design...");
    await saveSiteSetting("home_poster_design", chosen.value);
    settings.home_poster_design = chosen.value;
    message("Homepage poster design saved! Open index.html to see the poster and flipping logo.");
  } catch (e) {
    message("Poster save failed: " + e.message);
  }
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

function normalizeFooterBlocks(raw) {
  let list = raw;
  if (typeof list === "string") { try { list = JSON.parse(list || "[]"); } catch { list = []; } }
  if (!Array.isArray(list)) return [];
  return list.filter(b => b && (b.title || b.content)).slice(0, 12);
}

function renderFooterBlocksEditor() {
  const host = $("p5FooterBlocksList");
  if (!host) return;
  if (!footerBlocks.length) {
    host.innerHTML = '<p class="p5-muted">No custom footer blocks added yet.</p>';
    return;
  }
  const names = { glass: "Glass Frost", gradient: "Royal Gradient", neon: "Cyber Neon", gold: "Champagne Gold", minimal: "Clean Accent" };
  host.innerHTML = footerBlocks.map((b, i) => `
    <article class="p5-ad-row">
      <div class="p5-ad-row-main">
        <strong>${escapeHTML(b.title || "Footer Card")}</strong>
        <span>Style: ${escapeHTML(names[b.style] || b.style)} · ${escapeHTML(String(b.content || "").slice(0, 70))}</span>
      </div>
      <button type="button" class="p5-remove-link" data-fblock-remove="${i}">Remove</button>
    </article>
  `).join("");
}

function addFooterBlock() {
  if (footerBlocks.length >= 12) { message("Maximum 12 footer blocks allowed."); return; }
  const title = $("p5FooterBlockTitle")?.value.trim() || "";
  const content = $("p5FooterBlockContent")?.value.trim() || "";
  const style = $("p5FooterBlockStyle")?.value || "glass";
  const link_text = $("p5FooterBlockLinkText")?.value.trim() || "";
  const link_url = $("p5FooterBlockLinkUrl")?.value.trim() || "";
  if (!title && !content) { message("Enter a title or content for the footer block."); return; }
  footerBlocks.push({ title, content, style, link_text, link_url });
  $("p5FooterBlockTitle").value = "";
  $("p5FooterBlockContent").value = "";
  $("p5FooterBlockLinkText").value = "";
  $("p5FooterBlockLinkUrl").value = "";
  renderFooterBlocksEditor();
  message("Footer card added. Click Save Footer Content to publish.");
}

function handleFooterBlockAction(e) {
  const btn = e.target.closest("[data-fblock-remove]");
  if (!btn) return;
  footerBlocks.splice(Number(btn.dataset.fblockRemove), 1);
  renderFooterBlocksEditor();
}

async function saveFooterBlocks() {
  try {
    message("Saving footer content...");
    await saveSiteSetting("footer_blocks", footerBlocks);
    settings.footer_blocks = footerBlocks;
    if (window.RK_HEADER?.refresh) await window.RK_HEADER.refresh();
    message("Footer content cards saved and published across the website!");
  } catch (e) {
    message("Footer save failed: " + e.message);
  }
}

async function loadGlobalSecurityPolicy() {
  try {
    const { data, error } = await db.from("site_settings").select("key,value").in("key", ["global_2fa_enabled", "global_mpin_enabled"]);
    if (error) throw error;
    const map = Object.fromEntries((data || []).map(r => [r.key, r.value]));
    const twoFaBox = $("p5Global2faEnabled");
    const mpinBox = $("p5GlobalMpinEnabled");
    if (twoFaBox) twoFaBox.checked = !(map.global_2fa_enabled === false || String(map.global_2fa_enabled).toLowerCase() === "false");
    if (mpinBox) mpinBox.checked = !(map.global_mpin_enabled === false || String(map.global_mpin_enabled).toLowerCase() === "false");
    const st = $("p5GlobalSecurityStatus");
    if (st) st.textContent = `Website 2FA: ${twoFaBox?.checked ? "ON" : "OFF"} · Website 4-Digit MPIN: ${mpinBox?.checked ? "ON" : "OFF"}`;
  } catch (e) {
    const st = $("p5GlobalSecurityStatus");
    if (st) st.textContent = "Could not load global security policy: " + e.message;
  }
}

async function saveGlobalSecurityPolicy() {
  const twoFa = Boolean($("p5Global2faEnabled")?.checked);
  const mpin = Boolean($("p5GlobalMpinEnabled")?.checked);
  const st = $("p5GlobalSecurityStatus");
  try {
    if (st) st.textContent = "Saving website security policy...";
    await saveSiteSetting("global_2fa_enabled", twoFa);
    await saveSiteSetting("global_mpin_enabled", mpin);
    settings.global_2fa_enabled = twoFa;
    settings.global_mpin_enabled = mpin;
    if (st) {
      st.style.color = "#15803d";
      st.textContent = `Saved! Website 2FA is ${twoFa ? "ON" : "OFF"} and Website MPIN Lock is ${mpin ? "ON" : "OFF"}.`;
    }
    message("Website-wide 2FA & MPIN security policy updated.");
  } catch (e) {
    if (st) { st.style.color = "#dc2626"; st.textContent = "Save failed: " + e.message; }
  }
}

async function saveTheme() {
  const chosen = document.querySelector('input[name="rkTheme"]:checked');
  if (!chosen) { message("Choose a website page design first."); return; }
  try {
    message("Saving website page design...");
    await saveSiteSetting("ui_theme", chosen.value);
    settings.ui_theme = chosen.value;
    if (window.RK_HEADER?.refresh) await window.RK_HEADER.refresh();
    message("Website page face design saved and applied across all pages!");
  } catch (e) {
    message("Theme save failed: " + e.message);
  }
}

async function saveLoginTheme() {
  const chosen = document.querySelector('input[name="rkLoginTheme"]:checked');
  if (!chosen) { message("Choose a login page design first."); return; }
  try {
    message("Saving login page design...");
    await saveSiteSetting("login_ui_theme", chosen.value);
    settings.login_ui_theme = chosen.value;
    message("Login page face design saved! Open login.html to see the updated look.");
  } catch (e) {
    message("Login theme save failed: " + e.message);
  }
}
async function uploadLogo(){
  const input = $("p5LogoFile");
  const file = input?.files?.[0];
  if (!file) { message("Choose a logo file first."); return; }

  const allowed = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
  if (!allowed.includes(file.type)) {
    message("Logo format not supported. Choose PNG, JPG, WEBP or SVG.");
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    message("Logo must be 2 MB or smaller.");
    return;
  }

  let uploadedPath = "";
  try {
    message("Checking Super Admin session and uploading logo...");
    const { data: authData, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    const user = authData?.user;
    if (!user) throw new Error("Your login session is missing. Sign in again.");

    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (String(profile?.role || "").toLowerCase() !== "super_admin") {
      throw new Error("Only Super Admin can update the website logo.");
    }

    const extension = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!extension) throw new Error("Could not determine logo file extension.");
    uploadedPath = `site-branding/logo-${Date.now()}-${crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)}.${extension}`;

    const { error: uploadError } = await db.storage
      .from("rk-website-assets")
      .upload(uploadedPath, file, {
        upsert: false,
        contentType: file.type,
        cacheControl: "3600"
      });
    if (uploadError) {
      if (/bucket.*not found|not found/i.test(uploadError.message || "")) {
        throw new Error("Storage bucket rk-website-assets is missing. Run RK_BlogSphere_Logo_Setup.sql in Supabase SQL Editor, then retry.");
      }
      throw uploadError;
    }

    const baseURL = db.storage.from("rk-website-assets").getPublicUrl(uploadedPath).data?.publicUrl;
    if (!baseURL) throw new Error("Could not create a public logo URL. Check the rk-website-assets bucket.");
    const logoURL = `${baseURL}${baseURL.includes("?") ? "&" : "?"}v=${Date.now()}`;

    try {
      await saveSiteSetting("site_logo_url", logoURL);
    } catch (settingError) {
      await db.storage.from("rk-website-assets").remove([uploadedPath]).catch(() => {});
      uploadedPath = "";
      throw new Error("Logo file uploaded, but saving site_logo_url failed: " + settingError.message);
    }

    settings.site_logo_url = logoURL;
    const preview = $("p5LogoPreview");
    if (preview) preview.innerHTML = `<img src="${escapeHTML(logoURL)}" alt="Current website logo" style="max-width:240px;max-height:130px;object-fit:contain;background:#fff;padding:6px;border:1px solid #ddd;border-radius:8px">`;

    // Immediately update current page; public pages use the same safe RPC after refresh.
    if (window.RK_HEADER?.applySiteLogo) window.RK_HEADER.applySiteLogo(logoURL);
    else document.querySelectorAll(".rk-header-logo-img,.rk-footer-logo,.rkb-logo-image,.brand img,.mobile-brand img").forEach(img => { img.src = logoURL; });

    if (input) input.value = "";
    message("Logo uploaded and saved. Refresh the site to see the same logo on every page.");
  } catch (error) {
    console.error("RK BlogSphere logo upload failed:", error);
    message("Logo upload failed: " + (error?.message || String(error)));
  }
}

function parseHeaderDesign(value) {
  if (typeof value === "string") { try { value = JSON.parse(value); } catch (_) { value = {}; } }
  return value && typeof value === "object" ? value : {};
}

function collectHeaderAppearance() {
  return {
    utility: { color: $("p5UtilityHeaderColor")?.value || "#071f45", style: $("p5UtilityHeaderStyle")?.value || "solid" },
    brand: { color: $("p5BrandHeaderColor")?.value || "#0b2e62", style: $("p5BrandHeaderStyle")?.value || "gradient" },
    nav: { color: $("p5NavHeaderColor")?.value || "#123d73", style: $("p5NavHeaderStyle")?.value || "solid" },
    buttons: { color: $("p5HeaderButtonColor")?.value || "#164276", pressedColor: $("p5HeaderButtonPressedColor")?.value || "#0b2d58", textColor: $("p5HeaderButtonTextColor")?.value || "#ffffff" },
    logo: { animation: $("p5LogoAnimation")?.value || "glow", outlineColor: $("p5LogoOutlineColor")?.value || "#75d5ff", background: $("p5LogoBackgroundTransparent")?.checked ? "transparent" : ($("p5LogoBackground")?.value || "#ffffff") },
    name: { animation: $("p5NameAnimation")?.value || "glow", outlineColor: $("p5NameOutlineColor")?.value || "#ffd166", background: $("p5NameBackgroundTransparent")?.checked ? "transparent" : ($("p5NameBackground")?.value || "#ffffff") },
    qrCardStyle: $("p5QrCardStyle")?.value || "royal"
  };
}

function populateHeaderAppearance(raw) {
  const value = parseHeaderDesign(raw);
  const assign = (id, v) => { const el = $(id); if (el && v != null) el.value = v; };
  assign("p5UtilityHeaderColor", value.utility?.color || "#071f45"); assign("p5UtilityHeaderStyle", value.utility?.style || "solid");
  assign("p5BrandHeaderColor", value.brand?.color || "#0b2e62"); assign("p5BrandHeaderStyle", value.brand?.style || "gradient");
  assign("p5NavHeaderColor", value.nav?.color || "#123d73"); assign("p5NavHeaderStyle", value.nav?.style || "solid");
  assign("p5HeaderButtonColor", value.buttons?.color || "#164276"); assign("p5HeaderButtonPressedColor", value.buttons?.pressedColor || "#0b2d58"); assign("p5HeaderButtonTextColor", value.buttons?.textColor || "#ffffff");
  assign("p5LogoAnimation", value.logo?.animation || "glow"); assign("p5LogoOutlineColor", value.logo?.outlineColor || "#75d5ff");
  assign("p5NameAnimation", value.name?.animation || "glow"); assign("p5NameOutlineColor", value.name?.outlineColor || "#ffd166");
  assign("p5QrCardStyle", value.qrCardStyle || "royal");
  const logoTransparent = value.logo?.background == null || value.logo?.background === "transparent";
  const nameTransparent = value.name?.background == null || value.name?.background === "transparent";
  if ($("p5LogoBackgroundTransparent")) $("p5LogoBackgroundTransparent").checked = logoTransparent;
  if ($("p5NameBackgroundTransparent")) $("p5NameBackgroundTransparent").checked = nameTransparent;
  assign("p5LogoBackground", logoTransparent ? "#ffffff" : value.logo.background);
  assign("p5NameBackground", nameTransparent ? "#ffffff" : value.name.background);
  toggleHeaderBackgroundInputs();
}

function toggleHeaderBackgroundInputs() {
  const logo = $("p5LogoBackgroundTransparent"), name = $("p5NameBackgroundTransparent");
  if ($("p5LogoBackground")) $("p5LogoBackground").disabled = !!logo?.checked;
  if ($("p5NameBackground")) $("p5NameBackground").disabled = !!name?.checked;
}

function previewHeaderAppearance() {
  toggleHeaderBackgroundInputs();
  const value = collectHeaderAppearance();
  window.RK_HEADER?.applyHeaderAppearance?.(value);
}

async function saveHeaderAppearance() {
  try {
    const value = collectHeaderAppearance();
    message("Saving the three header designs and 3D branding effects…");
    await saveSiteSetting("header_appearance", value);
    window.RK_HEADER?.applyHeaderAppearance?.(value);
    message("Header design saved. The utility, brand and navigation headers now use the new colours and styles across the website.");
    await loadLogs();
  } catch (error) {
    message("Header design save failed: " + error.message);
  }
}

async function resetHeaderAppearance() {
  const defaults = {
    utility:{color:"#071f45",style:"solid"}, brand:{color:"#0b2e62",style:"gradient"}, nav:{color:"#123d73",style:"solid"},
    buttons:{color:"#164276",pressedColor:"#0b2d58",textColor:"#ffffff"},
    logo:{animation:"glow",outlineColor:"#75d5ff",background:"transparent"},
    name:{animation:"glow",outlineColor:"#ffd166",background:"transparent"}, qrCardStyle:"royal"
  };
  try {
    message("Restoring the default header design…");
    await saveSiteSetting("header_appearance", defaults);
    populateHeaderAppearance(defaults);
    window.RK_HEADER?.applyHeaderAppearance?.(defaults);
    message("Default header design restored.");
    await loadLogs();
  } catch (error) { message("Could not reset header design: " + error.message); }
}

async function loadSettings() {
  try {
    const {data:rows,error}=await db.from("site_settings").select("key,value");
    if(error)throw error;
    settings = Object.fromEntries((rows||[]).map(row=>[row.key,row.value]));
    const registrationToggle = $("p5RegistrationEnabled");
    if (registrationToggle) registrationToggle.checked = settings.registration_enabled === undefined ? true : !(settings.registration_enabled === false || String(settings.registration_enabled).toLowerCase() === "false");
    const registrationStatus = $("p5RegistrationStatus");
    if (registrationStatus) registrationStatus.textContent = registrationToggle?.checked ? "Registration is currently ON." : "Registration is currently OFF.";
    populateHeaderAppearance(settings.header_appearance || {});
    setupThemePicker();

    $("p5SiteName").value = settings.site_name || "";
    $("p5SiteDescription").value = settings.site_description || "";
    $("p5ContactEmail").value = settings.contact_email || "";
    for(const [id,key] of [["p5HeaderColor","header_color"],["p5FooterColor","footer_color"],["p5TextColor","text_color"],["p5BackgroundColor","background_color"],["p5PrimaryColor","primary_color"]])if(settings[key])$(id).value=settings[key];
    publicLinks = normalizePublicLinks(settings.public_links || []);
    renderPublicLinksEditor();
    headerTickerItems = normalizeTickerItems(settings.header_ticker_items || []);
    renderTickerItemsEditor();
    siteAds = normalizeSiteAds(settings.site_ads || []);
    renderSiteAdsEditor();
    footerBlocks = normalizeFooterBlocks(settings.footer_blocks || []);
    renderFooterBlocksEditor();
    toggleAdTypeFields();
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

    const fbMap = { site_name: "rkFcFbName", site_description: "rkFcFbDesc", contact_email: "rkFcFbEmail" };
    if (fbMap[key] && $(fbMap[key])) $(fbMap[key]).textContent = "Saved & live ✓";
    if (window.RK_HEADER?.refresh) { try { await window.RK_HEADER.refresh(); } catch (_) {} }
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
  if (!resultBox) { message("System status area is missing from this page. Refresh with the latest phase5-admin.html."); return; }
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

/* SECURITY & MPIN CONTROL CENTER */
let p5PendingMfaFactorId = null;

function p5SecMsg(id, text, isError = false) {
  const el = $(id);
  if (!el) return;
  el.textContent = text || "";
  el.style.color = isError ? "#dc2626" : "#15803d";
}

async function loadAdminMfa() {
  const statusEl = $("p5MfaStatus");
  const listEl = $("p5MfaFactors");
  const enableBtn = $("p5MfaEnable");
  if (!statusEl || !db?.auth?.mfa) return;

  statusEl.textContent = "Checking two-step verification status...";
  listEl.innerHTML = "";
  try {
    const { data, error } = await db.auth.mfa.listFactors();
    if (error) throw error;
    const allTotp = data?.totp || [];
    const verified = allTotp.filter(f => f.status === "verified");
    const pending = allTotp.filter(f => f.status !== "verified");

    if (verified.length) {
      statusEl.textContent = "Two-Step Verification is ENABLED (AAL2 Ready).";
      if (enableBtn) enableBtn.hidden = true;
    } else if (pending.length) {
      statusEl.textContent = "Incomplete authenticator setup found. Remove it before starting again.";
      if (enableBtn) enableBtn.hidden = true;
    } else {
      statusEl.textContent = "Two-Step Verification is currently OFF.";
      if (enableBtn) enableBtn.hidden = false;
    }

    pending.forEach(factor => {
      const row = document.createElement("div");
      row.className = "p5-system-item";
      row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;";
      row.innerHTML = `<span><strong>${escapeHTML(factor.friendly_name || "Authenticator")}</strong> (Not verified)</span>`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn secondary";
      btn.textContent = "Remove Incomplete Setup";
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          const { error: delErr } = await db.auth.mfa.unenroll({ factorId: factor.id });
          if (delErr) throw delErr;
          p5SecMsg("p5MfaMessage", "Incomplete setup removed.");
          await loadAdminMfa();
        } catch (e) {
          p5SecMsg("p5MfaMessage", e.message || "Failed to remove setup.", true);
          btn.disabled = false;
        }
      };
      row.appendChild(btn);
      listEl.appendChild(row);
    });

    verified.forEach(factor => {
      const row = document.createElement("div");
      row.className = "p5-system-item";
      row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;";
      row.innerHTML = `<span><strong>${escapeHTML(factor.friendly_name || "Authenticator App")}</strong> · Active</span>`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn secondary";
      btn.textContent = "Remove Authenticator";
      btn.onclick = async () => {
        const code = prompt("Enter current 6-digit code from your authenticator app to remove:");
        if (!code || !/^\d{6}$/.test(code.trim())) {
          p5SecMsg("p5MfaMessage", "Valid 6-digit code required.", true);
          return;
        }
        btn.disabled = true;
        try {
          const ch = await db.auth.mfa.challenge({ factorId: factor.id });
          if (ch.error) throw ch.error;
          const vf = await db.auth.mfa.verify({ factorId: factor.id, challengeId: ch.data.id, code: code.trim() });
          if (vf.error) throw vf.error;
          const un = await db.auth.mfa.unenroll({ factorId: factor.id });
          if (un.error) throw un.error;
          p5SecMsg("p5MfaMessage", "Authenticator removed.");
          await loadAdminMfa();
        } catch (e) {
          p5SecMsg("p5MfaMessage", e.message || "Could not remove authenticator.", true);
          btn.disabled = false;
        }
      };
      row.appendChild(btn);
      listEl.appendChild(row);
    });
  } catch (err) {
    statusEl.textContent = "Error loading 2FA: " + (err.message || err);
  }
}

async function beginAdminMfaEnrollment() {
  const btn = $("p5MfaEnable");
  if (btn) btn.disabled = true;
  p5SecMsg("p5MfaMessage", "Generating QR code...");
  try {
    const { data, error } = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: "RK Super Admin Authenticator" });
    if (error) throw error;
    p5PendingMfaFactorId = data.id;
    $("p5MfaQr").src = data.totp.qr_code;
    $("p5MfaSecret").textContent = data.totp.secret;
    $("p5MfaCode").value = "";
    $("p5MfaSetup").hidden = false;
    p5SecMsg("p5MfaMessage", "Scan the QR code and enter the 6-digit code.");
  } catch (err) {
    p5SecMsg("p5MfaMessage", err.message || "Enrollment failed.", true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function verifyAdminMfaEnrollment() {
  const code = ($("p5MfaCode")?.value || "").replace(/\s+/g, "");
  if (!p5PendingMfaFactorId || !/^\d{6}$/.test(code)) {
    p5SecMsg("p5MfaMessage", "Enter a valid 6-digit code from your app.", true);
    return;
  }
  const btn = $("p5MfaVerify");
  if (btn) btn.disabled = true;
  try {
    const ch = await db.auth.mfa.challenge({ factorId: p5PendingMfaFactorId });
    if (ch.error) throw ch.error;
    const vf = await db.auth.mfa.verify({ factorId: p5PendingMfaFactorId, challengeId: ch.data.id, code });
    if (vf.error) throw vf.error;
    p5PendingMfaFactorId = null;
    $("p5MfaSetup").hidden = true;
    p5SecMsg("p5MfaMessage", "Two-Step Verification enabled successfully!");
    await loadAdminMfa();
  } catch (err) {
    p5SecMsg("p5MfaMessage", "Verification failed: " + (err.message || err), true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function cancelAdminMfaEnrollment() {
  if (p5PendingMfaFactorId) {
    await db.auth.mfa.unenroll({ factorId: p5PendingMfaFactorId }).catch(() => {});
  }
  p5PendingMfaFactorId = null;
  $("p5MfaSetup").hidden = true;
  p5SecMsg("p5MfaMessage", "Setup cancelled.");
  await loadAdminMfa();
}

async function loadAdminMpin() {
  const statusEl = $("p5MpinStatus");
  const disableBtn = $("p5MpinDisable");
  const lockBtn = $("p5MpinLockNow");
  if (!statusEl || !superAdminUserId) return;
  try {
    const { data, error } = await db
      .from("user_mpin_security")
      .select("is_enabled, updated_at")
      .eq("user_id", superAdminUserId)
      .maybeSingle();
    if (error) throw error;
    if (data?.is_enabled) {
      statusEl.textContent = "4-Digit Security MPIN is ENABLED and protecting your session.";
      if (disableBtn) disableBtn.hidden = false;
      if (lockBtn) lockBtn.hidden = false;
    } else {
      statusEl.textContent = "4-Digit Security MPIN is currently OFF. Set a 4-digit PIN below.";
      if (disableBtn) disableBtn.hidden = true;
      if (lockBtn) lockBtn.hidden = true;
    }
  } catch (err) {
    statusEl.textContent = "MPIN status unavailable: " + (err.message || "Run RK_BlogSphere_MPIN_Setup.sql first.");
  }
}


async function changeForgotAdminMpin() {
  const pw = $("p5ForgotMpinPassword")?.value || "";
  const pin1 = ($("p5ForgotMpinNew")?.value || "").trim();
  const pin2 = ($("p5ForgotMpinConfirm")?.value || "").trim();
  if (!pw) {
    p5SecMsg("p5ForgotMpinMsg", "Please enter your account password.", true);
    return;
  }
  if (!/^\d{4}$/.test(pin1)) {
    p5SecMsg("p5ForgotMpinMsg", "New MPIN must be exactly 4 digits.", true);
    return;
  }
  if (pin1 !== pin2) {
    p5SecMsg("p5ForgotMpinMsg", "New MPIN and Confirm MPIN must match.", true);
    return;
  }
  const btn = $("p5ForgotMpinSubmit");
  if (btn) btn.disabled = true;
  try {
    const { data: sessData, error: sessErr } = await db.auth.getSession();
    if (sessErr) throw sessErr;
    const email = sessData?.session?.user?.email;
    const uid = sessData?.session?.user?.id;
    if (!email || !uid) throw new Error("Signed-in account email not found.");

    const { error: authErr } = await db.auth.signInWithPassword({ email, password: pw });
    if (authErr) throw new Error("Invalid account password.");

    const { error: rpcErr } = await db.rpc("rkb_set_user_mpin", { p_mpin: pin1 });
    if (rpcErr) throw rpcErr;

    if (window.RK_MPIN && typeof window.RK_MPIN.markUnlocked === "function") {
      window.RK_MPIN.markUnlocked(uid);
    }
    if ($("p5ForgotMpinPassword")) $("p5ForgotMpinPassword").value = "";
    if ($("p5ForgotMpinNew")) $("p5ForgotMpinNew").value = "";
    if ($("p5ForgotMpinConfirm")) $("p5ForgotMpinConfirm").value = "";
    p5SecMsg("p5ForgotMpinMsg", "Forgotten 4-Digit MPIN changed and activated!");
    await loadAdminMpin();
  } catch (err) {
    p5SecMsg("p5ForgotMpinMsg", "Could not change MPIN: " + (err.message || err), true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function saveAdminMpin(e) {
  e.preventDefault();
  const pin1 = ($("p5MpinNew")?.value || "").trim();
  const pin2 = ($("p5MpinConfirm")?.value || "").trim();
  if (!/^\d{4}$/.test(pin1)) {
    p5SecMsg("p5MpinMessage", "MPIN must be exactly 4 digits.", true);
    return;
  }
  if (pin1 !== pin2) {
    p5SecMsg("p5MpinMessage", "Both 4-digit MPIN entries must match.", true);
    return;
  }
  if (window.RK_MPIN && typeof window.RK_MPIN.confirmAction === "function") {
    const ok = await window.RK_MPIN.confirmAction("updating your Super Admin 4-digit MPIN");
    if (!ok) return;
  }
  const btn = $("p5MpinSave");
  if (btn) btn.disabled = true;
  try {
    const { error } = await db.rpc("rkb_set_user_mpin", { p_mpin: pin1 });
    if (error) throw error;
    if (window.RK_MPIN && superAdminUserId) window.RK_MPIN.markUnlocked(superAdminUserId);
    $("p5MpinForm")?.reset();
    p5SecMsg("p5MpinMessage", "4-Digit MPIN saved and activated!");
    await loadAdminMpin();
  } catch (err) {
    p5SecMsg("p5MpinMessage", "Failed to save MPIN: " + (err.message || err), true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function disableAdminMpin() {
  if (window.RK_MPIN && typeof window.RK_MPIN.confirmAction === "function") {
    const ok = await window.RK_MPIN.confirmAction("disabling your 4-digit MPIN");
    if (!ok) return;
  }
  if (!confirm("Disable 4-digit MPIN security lock?")) return;
  try {
    const { error } = await db.rpc("rkb_disable_user_mpin");
    if (error) throw error;
    p5SecMsg("p5MpinMessage", "4-Digit MPIN disabled.");
    await loadAdminMpin();
  } catch (err) {
    p5SecMsg("p5MpinMessage", "Failed to disable MPIN: " + (err.message || err), true);
  }
}

function lockAdminMpinNow() {
  try {
    sessionStorage.removeItem("rkb_mpin_unlocked_uid");
    location.reload();
  } catch (_) {}
}

/* START */

window.saveHomePoster = saveHomePoster;
window.setupVaultPinInputs = setupVaultPinInputs;
initialize();

})();
  
