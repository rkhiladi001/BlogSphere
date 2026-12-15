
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
let editingPublicLinkIndex = -1;
let socialLinks = [];
let editingSocialLinkIndex = -1;
let headerTickerItems = [];
let siteAds = [];
let footerBlocks = [];
let websitePages = [];
let homepageSections = [];
let websiteVersions = [];
let selectedWebsitePageId = null;
let selectedHomepageSectionId = null;
let websiteBuilderLoaded = false;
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
    const requestedSection = location.hash === "#p5-vault" ? "vault" : (location.hash === "#p5-users" ? "users" : (location.hash === "#p5-security" ? "security" : (location.hash === "#p5-maintenance" ? "maintenance" : "")));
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
      if (section === "website-builder") loadWebsiteBuilder();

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
  bind("p5LoadSettings", "click", loadSettings);
  bind("p5SaveMaintenance", "click", saveMaintenanceSettings);
  bind("p5MaintenanceHealth", "click", checkMaintenanceHealth);
  bind("p5ExportSettingsBackup", "click", exportSettingsBackup);
  bind("p5ImportSettingsBackup", "change", importSettingsBackup);
  bind("wmRefreshAll", "click", loadWebsiteBuilder);
  bind("wmRefreshHistory", "click", loadWebsiteBuilderHistory);
  bind("wmSavePageDraft", "click", saveWebsitePageDraft);
  bind("wmPreviewPage", "click", previewWebsitePageDraft);
  bind("wmNewPage", "click", resetWebsitePageEditor);
  bind("wmPagesList", "click", handleWebsitePageAction);
  bind("wmPageSearch", "input", renderWebsitePagesList);
  bind("wmPageTitle", "input", () => { if (!$("wmPageId")?.value) $("wmPageSlug").value = slugifyWebsitePage($("wmPageTitle").value); });
  bind("wmSaveHomeDraft", "click", saveHomepageSectionDraft);
  bind("wmPreviewHome", "click", previewHomepageSection);
  bind("wmNewHomeSection", "click", resetHomepageSectionEditor);
  bind("wmHomeSectionsList", "click", handleHomepageSectionAction);
  bind("wmVersionsList", "click", handleWebsiteVersionAction);
  document.querySelectorAll("[data-wm-tab]").forEach(btn => btn.addEventListener("click", () => activateWebsiteBuilderTab(btn.dataset.wmTab)));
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
  bind("p5CancelPublicLinkEdit", "click", resetPublicLinkEditor);
  bind("p5UploadPublicLinkLogo", "click", uploadPublicLinkLogo);
  bind("p5SavePublicLinks", "click", savePublicLinks);
  bind("p5PublicLinksList", "click", event => {
    const editButton = event.target.closest("[data-public-link-edit]");
    if (editButton) {
      startPublicLinkEdit(Number(editButton.dataset.publicLinkEdit));
      return;
    }
    const removeButton = event.target.closest("[data-public-link-remove]");
    if (!removeButton) return;
    const index = Number(removeButton.dataset.publicLinkRemove);
    if (!Number.isInteger(index) || index < 0 || index >= publicLinks.length) return;
    publicLinks.splice(index, 1);
    if (editingPublicLinkIndex === index) resetPublicLinkEditor();
    else if (editingPublicLinkIndex > index) editingPublicLinkIndex -= 1;
    renderPublicLinksEditor();
  });
  $("p5PublicLinkLogo")?.addEventListener("input", renderPublicLinkLogoPreview);
  bind("p5AddSocialLink", "click", addOrUpdateSocialLink);
  bind("p5CancelSocialEdit", "click", resetSocialLinkEditor);
  bind("p5SaveSocialLinks", "click", saveSocialLinks);
  bind("p5SocialLinksList", "click", handleSocialLinkAction);
  bind("p5AddTickerItem", "click", addTickerItem);
  bind("p5SaveTickerItems", "click", saveTickerItems);
  bind("p5AdType", "change", toggleAdTypeFields);
  bind("p5UploadAdImage", "click", () => uploadAdMedia("image"));
  bind("p5UploadAdVideo", "click", () => uploadAdMedia("video"));
  bind("p5AddAd", "click", addSiteAd);
  bind("p5SaveAds", "click", saveSiteAds);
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

/* WEBSITE MANAGEMENT BUILDER */

function wmFeedback(id, text, isError = false) {
  const node = $(id);
  if (!node) return;
  node.textContent = text || "";
  node.classList.toggle("is-error", Boolean(isError));
}

function activateWebsiteBuilderTab(name) {
  const allowed = ["pages", "home", "history"];
  if (!allowed.includes(name)) name = "pages";
  document.querySelectorAll("[data-wm-tab]").forEach(button => {
    const active = button.dataset.wmTab === name;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll(".wm-tab-panel").forEach(panel => { panel.hidden = true; });
  const panel = $(name === "pages" ? "wmTabPages" : name === "home" ? "wmTabHome" : "wmTabHistory");
  if (panel) panel.hidden = false;
  if (name === "history") loadWebsiteBuilderHistory();
}

function slugifyWebsitePage(value) {
  return String(value || "")
    .normalize("NFKD").toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
}

function parseBuilderJson(value, fallback = {}) {
  if (typeof value === "string") { try { value = JSON.parse(value); } catch (_) { return fallback; } }
  return value && typeof value === "object" ? value : fallback;
}

function builderPageBody(content) {
  const data = parseBuilderJson(content, {});
  if (typeof data === "string") return data;
  if (typeof data.body === "string") return data.body;
  if (typeof data.text === "string") return data.text;
  if (Array.isArray(data.blocks)) return data.blocks.map(block => String(block?.text || block?.body || "")).filter(Boolean).join("\n\n");
  return "";
}

async function loadWebsiteBuilder() {
  try {
    message("Loading Website Builder…");
    const [pageResult, sectionResult] = await Promise.all([
      db.from("website_pages").select("id,title,slug,content,seo_data,status,created_at,updated_at,published_at,draft_title,draft_slug,draft_content,draft_seo_data,draft_updated_at").order("updated_at", { ascending: false }),
      db.from("homepage_sections").select("id,section_type,section_configuration,display_order,status,created_at,updated_at,draft_section_type,draft_configuration,draft_display_order,draft_updated_at").order("display_order", { ascending: true })
    ]);
    if (pageResult.error) throw new Error("Pages: " + pageResult.error.message);
    if (sectionResult.error) throw new Error("Homepage sections: " + sectionResult.error.message);
    websitePages = pageResult.data || [];
    homepageSections = sectionResult.data || [];
    renderWebsitePagesList();
    renderHomepageSectionsList();
    websiteBuilderLoaded = true;
    hideMessage();
    const targetTab = document.querySelector("[data-wm-tab].is-active")?.dataset.wmTab || "pages";
    if (targetTab === "history") await loadWebsiteBuilderHistory();
  } catch (error) {
    message("Website Builder could not load: " + (error.message || error));
    console.error("Website Builder load:", error);
  }
}

function renderWebsitePagesList() {
  const host = $("wmPagesList");
  if (!host) return;
  const query = String($("wmPageSearch")?.value || "").trim().toLowerCase();
  const rows = websitePages.filter(page => !query || `${page.title || ""} ${page.slug || ""}`.toLowerCase().includes(query));
  setText("wmPagesCount", rows.length);
  if (!rows.length) { host.innerHTML = '<p class="p5-muted">No pages found. Create your first page using the editor.</p>'; return; }
  host.innerHTML = rows.map(page => {
    const hasDraft = Boolean(page.draft_updated_at);
    const state = page.status === "published" ? "Published" : "Draft";
    const statusClass = page.status === "published" ? "is-live" : "is-draft";
    return `<article class="wm-entity-row">
      <div class="wm-entity-main"><strong>${escapeHTML(page.title || page.draft_title || "Untitled page")}</strong><span>/${escapeHTML(page.slug || page.draft_slug || "")} · ${escapeHTML(state)}${hasDraft ? " · Draft changes saved" : ""}</span><small>Updated ${escapeHTML(formatDate(page.updated_at || page.created_at))}</small></div>
      <span class="wm-status ${statusClass}">${escapeHTML(state)}</span>
      <div class="wm-row-actions">
        <button type="button" class="btn secondary" data-wm-page-action="edit" data-id="${escapeHTML(page.id)}">Edit</button>
        ${page.status === "published" ? `<a class="btn secondary" href="custom-page.html?slug=${encodeURIComponent(page.slug || "")}" target="_blank" rel="noopener">View</a><button type="button" class="btn secondary" data-wm-page-action="unpublish" data-id="${escapeHTML(page.id)}">Unpublish</button>` : `<button type="button" class="btn" data-wm-page-action="publish" data-id="${escapeHTML(page.id)}" ${hasDraft ? "" : "disabled"}>Publish</button>`}
        <button type="button" class="wm-danger-btn" data-wm-page-action="delete" data-id="${escapeHTML(page.id)}">Delete</button>
      </div>
    </article>`;
  }).join("");
}

function resetWebsitePageEditor() {
  selectedWebsitePageId = null;
  ["wmPageId", "wmPageTitle", "wmPageSlug", "wmPageSeoTitle", "wmPageSeoDescription", "wmPageContent"].forEach(id => { if ($(id)) $(id).value = ""; });
  setText("wmPageEditorHeading", "Create a Page");
  setText("wmPageDraftState", "New draft");
  if ($("wmPagePreview")) $("wmPagePreview").hidden = true;
  wmFeedback("wmPageFeedback", "New page form ready.");
}

async function editWebsitePage(id) {
  let page = websitePages.find(row => String(row.id) === String(id));
  if (!page) {
    const { data, error } = await db.from("website_pages").select("*").eq("id", id).single();
    if (error) throw error;
    page = data;
  }
  selectedWebsitePageId = page.id;
  $("wmPageId").value = page.id;
  const draft = Boolean(page.draft_updated_at);
  const title = draft ? page.draft_title : page.title;
  const slug = draft ? page.draft_slug : page.slug;
  const seo = parseBuilderJson(draft ? page.draft_seo_data : page.seo_data, {});
  const content = draft ? page.draft_content : page.content;
  $("wmPageTitle").value = title || "";
  $("wmPageSlug").value = slug || "";
  $("wmPageSeoTitle").value = seo.title || seo.meta_title || "";
  $("wmPageSeoDescription").value = seo.description || seo.meta_description || "";
  $("wmPageContent").value = builderPageBody(content);
  setText("wmPageEditorHeading", "Edit Page");
  setText("wmPageDraftState", draft ? "Draft changes" : (page.status === "published" ? "Published page" : "Draft page"));
  wmFeedback("wmPageFeedback", "Page loaded into the editor. Save Draft before publishing new changes.");
  activateWebsiteBuilderTab("pages");
}

function collectWebsitePagePayload() {
  const title = $("wmPageTitle").value.trim();
  const slug = slugifyWebsitePage($("wmPageSlug").value);
  if (!title) throw new Error("Page title is required.");
  if (!slug) throw new Error("Enter a URL slug using English letters and numbers.");
  const body = $("wmPageContent").value;
  if (!body.trim()) throw new Error("Page content is required.");
  return {
    title, slug,
    content: { body },
    seo_data: {
      title: $("wmPageSeoTitle").value.trim() || title,
      description: $("wmPageSeoDescription").value.trim()
    }
  };
}

async function saveBuilderVersion(kind, entityId, payload, status) {
  try {
    // version_number is GENERATED ALWAYS AS IDENTITY in the database.
    // Do not calculate or send it from the browser; PostgreSQL assigns it.
    const { error } = await db.from("website_config_versions").insert({
      configuration_json: { module: "website-builder", kind, entity_id: entityId, payload },
      status,
      created_by: superAdminUserId,
      published_at: status === "published" ? new Date().toISOString() : null
    });
    if (error) throw error;
    return true;
  } catch (error) {
    console.warn("Website version snapshot was not saved:", error);
    wmFeedback("wmPageFeedback", "Content saved, but Version History snapshot failed: " + error.message, true);
    return false;
  }
}

async function saveWebsitePageDraft() {
  try {
    const payload = collectWebsitePagePayload();
    wmFeedback("wmPageFeedback", "Saving draft…");
    const { data, error } = await db.rpc("save_website_page_draft", {
      p_page_id: selectedWebsitePageId,
      p_title: payload.title,
      p_slug: payload.slug,
      p_content: payload.content,
      p_seo_data: payload.seo_data
    });
    if (error) throw error;
    selectedWebsitePageId = data;
    $("wmPageId").value = data;
    await saveBuilderVersion("page", data, payload, "draft");
    await loadWebsiteBuilder();
    setText("wmPageEditorHeading", "Edit Page");
    setText("wmPageDraftState", "Draft saved");
    wmFeedback("wmPageFeedback", "Draft saved successfully. It is not public until you publish it.");
  } catch (error) {
    wmFeedback("wmPageFeedback", error.message || String(error), true);
    message("Page draft save failed: " + (error.message || error));
  }
}

function previewWebsitePageDraft() {
  try {
    const payload = collectWebsitePagePayload();
    setText("wmPreviewTitle", payload.title);
    const body = $("wmPreviewBody");
    body.textContent = payload.content.body;
    if ($("wmPagePreview")) $("wmPagePreview").hidden = false;
  } catch (error) { wmFeedback("wmPageFeedback", error.message, true); }
}

async function handleWebsitePageAction(event) {
  const button = event.target.closest("[data-wm-page-action]");
  if (!button) return;
  const id = button.dataset.id;
  const action = button.dataset.wmPageAction;
  button.disabled = true;
  try {
    if (action === "edit") { await editWebsitePage(id); return; }
    if (action === "delete") {
      if (!confirm("Delete this page permanently? This cannot be undone.")) return;
      const { error } = await db.from("website_pages").delete().eq("id", id);
      if (error) throw error;
      message("Page deleted.");
    } else if (action === "publish") {
      const page = websitePages.find(row => String(row.id) === String(id));
      if (!page?.draft_updated_at) throw new Error("Save a draft before publishing.");
      const { data, error } = await db.rpc("publish_website_page", { p_page_id: id });
      if (error) throw error;
      await saveBuilderVersion("page", id, { title: page.draft_title, slug: page.draft_slug, content: page.draft_content, seo_data: page.draft_seo_data }, "published");
      message(data?.message || "Page published.");
    } else if (action === "unpublish") {
      const { data, error } = await db.rpc("unpublish_website_page", { p_page_id: id });
      if (error) throw error;
      message(data?.message || "Page unpublished.");
    }
    await loadWebsiteBuilder();
  } catch (error) {
    message("Page action failed: " + error.message);
  } finally { button.disabled = false; }
}

function renderHomepageSectionsList() {
  const host = $("wmHomeSectionsList");
  if (!host) return;
  setText("wmHomeCount", homepageSections.length);
  if (!homepageSections.length) { host.innerHTML = '<p class="p5-muted">No homepage sections yet. Create your first section.</p>'; return; }
  host.innerHTML = homepageSections.map(section => {
    const config = parseBuilderJson(section.draft_updated_at ? section.draft_configuration : section.section_configuration, {});
    const isLive = section.status === true;
    const hasDraft = Boolean(section.draft_updated_at);
    return `<article class="wm-entity-row">
      <div class="wm-entity-main"><strong>${escapeHTML(config.title || section.section_type || "Homepage section")}</strong><span>${escapeHTML(section.section_type)} · Order ${Number(section.draft_display_order ?? section.display_order ?? 0)}${hasDraft ? " · Draft changes saved" : ""}</span><small>${isLive ? "Published on homepage" : "Not published"}</small></div>
      <span class="wm-status ${isLive ? "is-live" : "is-draft"}">${isLive ? "Published" : "Draft"}</span>
      <div class="wm-row-actions"><button type="button" class="btn secondary" data-wm-home-action="edit" data-id="${escapeHTML(section.id)}">Edit</button>
      ${isLive ? `<button type="button" class="btn secondary" data-wm-home-action="unpublish" data-id="${escapeHTML(section.id)}">Unpublish</button>` : `<button type="button" class="btn" data-wm-home-action="publish" data-id="${escapeHTML(section.id)}" ${hasDraft ? "" : "disabled"}>Publish</button>`}
      <button type="button" class="wm-danger-btn" data-wm-home-action="delete" data-id="${escapeHTML(section.id)}">Delete</button></div>
    </article>`;
  }).join("");
}

function resetHomepageSectionEditor() {
  selectedHomepageSectionId = null;
  $("wmHomeSectionId").value = "";
  $("wmHomeSectionType").value = "hero";
  ["wmHomeTitle", "wmHomeBody", "wmHomeImage", "wmHomeButtonLabel", "wmHomeButtonUrl"].forEach(id => { $(id).value = ""; });
  $("wmHomeOrder").value = "10";
  setText("wmHomeEditorHeading", "Create a Section");
  setText("wmHomeDraftState", "New draft");
  $("wmHomePreview").hidden = true;
  wmFeedback("wmHomeFeedback", "New homepage section form ready.");
}

function editHomepageSection(id) {
  const section = homepageSections.find(row => String(row.id) === String(id));
  if (!section) throw new Error("Homepage section not found.");
  selectedHomepageSectionId = section.id;
  const draft = Boolean(section.draft_updated_at);
  const config = parseBuilderJson(draft ? section.draft_configuration : section.section_configuration, {});
  $("wmHomeSectionId").value = section.id;
  $("wmHomeSectionType").value = draft ? section.draft_section_type : section.section_type;
  $("wmHomeTitle").value = config.title || "";
  $("wmHomeBody").value = config.body || config.text || "";
  $("wmHomeImage").value = config.image_url || "";
  $("wmHomeButtonLabel").value = config.button_label || "";
  $("wmHomeButtonUrl").value = config.button_url || "";
  $("wmHomeOrder").value = String(draft ? section.draft_display_order : section.display_order);
  setText("wmHomeEditorHeading", "Edit Homepage Section");
  setText("wmHomeDraftState", draft ? "Draft changes" : (section.status ? "Published section" : "Draft section"));
  activateWebsiteBuilderTab("home");
  wmFeedback("wmHomeFeedback", "Section loaded. Save a draft before publishing changes.");
}

function collectHomepageSectionPayload() {
  const type = $("wmHomeSectionType").value;
  const title = $("wmHomeTitle").value.trim();
  const body = $("wmHomeBody").value.trim();
  const imageUrl = $("wmHomeImage").value.trim();
  const buttonLabel = $("wmHomeButtonLabel").value.trim();
  const buttonUrl = $("wmHomeButtonUrl").value.trim();
  const order = Number($("wmHomeOrder").value || 0);
  if (!title) throw new Error("Section title is required.");
  if (!Number.isInteger(order) || order < 0 || order > 9999) throw new Error("Display order must be between 0 and 9999.");
  const validUrl = value => { if (!value) return ""; const parsed = new URL(value, location.origin); if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Only HTTP or HTTPS URLs are allowed."); return parsed.href; };
  return {
    section_type: type,
    display_order: order,
    section_configuration: {
      title, body, image_url: validUrl(imageUrl), button_label: buttonLabel,
      button_url: validUrl(buttonUrl)
    }
  };
}

async function saveHomepageSectionDraft() {
  try {
    const payload = collectHomepageSectionPayload();
    wmFeedback("wmHomeFeedback", "Saving section draft…");
    const { data, error } = await db.rpc("save_homepage_section_draft", {
      p_section_id: selectedHomepageSectionId ? String(selectedHomepageSectionId) : null,
      p_section_type: payload.section_type,
      p_configuration: payload.section_configuration,
      p_display_order: payload.display_order
    });
    if (error) throw error;
    selectedHomepageSectionId = data;
    $("wmHomeSectionId").value = data;
    await saveBuilderVersion("homepage-section", data, payload, "draft");
    await loadWebsiteBuilder();
    setText("wmHomeEditorHeading", "Edit Homepage Section");
    setText("wmHomeDraftState", "Draft saved");
    wmFeedback("wmHomeFeedback", "Section draft saved. It will appear publicly after Publish.");
  } catch (error) {
    wmFeedback("wmHomeFeedback", error.message || String(error), true);
    message("Homepage section draft failed: " + (error.message || error));
  }
}

function previewHomepageSection() {
  try {
    const payload = collectHomepageSectionPayload();
    const host = $("wmHomePreviewContent");
    host.replaceChildren();
    const title = document.createElement("h3"); title.textContent = payload.section_configuration.title; host.appendChild(title);
    if (payload.section_configuration.body) { const p = document.createElement("p"); p.textContent = payload.section_configuration.body; host.appendChild(p); }
    if (payload.section_configuration.image_url) { const img = document.createElement("img"); img.src = payload.section_configuration.image_url; img.alt = payload.section_configuration.title; img.loading = "lazy"; host.appendChild(img); }
    if (payload.section_configuration.button_label && payload.section_configuration.button_url) { const a = document.createElement("a"); a.href = payload.section_configuration.button_url; a.textContent = payload.section_configuration.button_label; a.target = "_blank"; a.rel = "noopener"; a.className = "wm-preview-link"; host.appendChild(a); }
    $("wmHomePreview").hidden = false;
  } catch (error) { wmFeedback("wmHomeFeedback", error.message, true); }
}

async function handleHomepageSectionAction(event) {
  const button = event.target.closest("[data-wm-home-action]");
  if (!button) return;
  const id = button.dataset.id;
  const action = button.dataset.wmHomeAction;
  button.disabled = true;
  try {
    if (action === "edit") { editHomepageSection(id); return; }
    if (action === "delete") {
      if (!confirm("Delete this homepage section permanently?")) return;
      const { error } = await db.from("homepage_sections").delete().eq("id", id);
      if (error) throw error;
      message("Homepage section deleted.");
    } else if (action === "publish") {
      const section = homepageSections.find(row => String(row.id) === String(id));
      if (!section?.draft_updated_at) throw new Error("Save a section draft before publishing.");
      const { data, error } = await db.rpc("publish_homepage_section", { p_section_id: String(id) });
      if (error) throw error;
      await saveBuilderVersion("homepage-section", id, { section_type: section.draft_section_type, section_configuration: section.draft_configuration, display_order: section.draft_display_order }, "published");
      message(data?.message || "Homepage section published.");
    } else if (action === "unpublish") {
      const { data, error } = await db.rpc("unpublish_homepage_section", { p_section_id: String(id) });
      if (error) throw error;
      message(data?.message || "Homepage section unpublished.");
    }
    await loadWebsiteBuilder();
  } catch (error) { message("Homepage section action failed: " + error.message); }
  finally { button.disabled = false; }
}

async function loadWebsiteBuilderHistory() {
  try {
    const versionResult = await db.from("website_config_versions").select("id,version_number,configuration_json,status,created_by,created_at,published_at").order("version_number", { ascending: false }).limit(30);
    if (versionResult.error) throw versionResult.error;
    websiteVersions = versionResult.data || [];
    const host = $("wmVersionsList");
    if (host) host.innerHTML = websiteVersions.length ? websiteVersions.map(version => {
      const data = parseBuilderJson(version.configuration_json, {});
      const label = data.kind === "page" ? `Page: ${data.payload?.title || "Untitled"}` : data.kind === "homepage-section" ? `Homepage: ${data.payload?.section_configuration?.title || data.payload?.section_configuration?.title || "Section"}` : "Website configuration";
      return `<article class="wm-entity-row"><div class="wm-entity-main"><strong>Version ${escapeHTML(version.version_number)} · ${escapeHTML(label)}</strong><span>${escapeHTML(version.status || "saved")}</span><small>${escapeHTML(formatDate(version.created_at))}</small></div><span class="wm-status ${version.status === "published" ? "is-live" : "is-draft"}">${escapeHTML(version.status || "saved")}</span><div class="wm-row-actions"><button type="button" class="btn secondary" data-wm-version-load="${escapeHTML(version.id)}">Load into editor</button></div></article>`;
    }).join("") : '<p class="p5-muted">No saved versions yet. Save or publish a page/section to create a version snapshot.</p>';

    const activityResult = await db.from("website_activity_logs").select("id,admin_id,action,module,old_value,new_value,created_at").in("module", ["website_pages", "homepage_sections"]).order("created_at", { ascending: false }).limit(30);
    if (activityResult.error) throw activityResult.error;
    const activityHost = $("wmActivityList");
    if (activityHost) activityHost.innerHTML = activityResult.data?.length ? activityResult.data.map(item => `<article class="wm-activity-row"><strong>${escapeHTML(item.action)}</strong><span>${escapeHTML(item.module)}</span><small>${escapeHTML(formatDate(item.created_at))}</small></article>`).join("") : '<p class="p5-muted">No Website Builder activity recorded yet.</p>';
  } catch (error) {
    const host = $("wmVersionsList");
    if (host) host.innerHTML = `<p class="wm-error">Version history could not load: ${escapeHTML(error.message)}</p>`;
    message("Website history error: " + error.message);
  }
}

async function handleWebsiteVersionAction(event) {
  const button = event.target.closest("[data-wm-version-load]");
  if (!button) return;
  const version = websiteVersions.find(row => String(row.id) === String(button.dataset.wmVersionLoad));
  if (!version) return;
  const data = parseBuilderJson(version.configuration_json, {});
  try {
    if (data.kind === "page" && data.payload) {
      selectedWebsitePageId = data.entity_id || null;
      $("wmPageId").value = selectedWebsitePageId || "";
      $("wmPageTitle").value = data.payload.title || "";
      $("wmPageSlug").value = data.payload.slug || "";
      const seo = parseBuilderJson(data.payload.seo_data, {});
      $("wmPageSeoTitle").value = seo.title || "";
      $("wmPageSeoDescription").value = seo.description || "";
      $("wmPageContent").value = builderPageBody(data.payload.content);
      setText("wmPageEditorHeading", "Restore Version into Page Draft");
      setText("wmPageDraftState", "Version loaded · not published");
      activateWebsiteBuilderTab("pages");
      wmFeedback("wmPageFeedback", "Version loaded into the editor. Press Save Draft to create a new draft; live content is unchanged.");
    } else if (data.kind === "homepage-section" && data.payload) {
      selectedHomepageSectionId = data.entity_id || null;
      $("wmHomeSectionId").value = selectedHomepageSectionId || "";
      const conf = data.payload.section_configuration || {};
      $("wmHomeSectionType").value = data.payload.section_type || "content";
      $("wmHomeTitle").value = conf.title || "";
      $("wmHomeBody").value = conf.body || "";
      $("wmHomeImage").value = conf.image_url || "";
      $("wmHomeButtonLabel").value = conf.button_label || "";
      $("wmHomeButtonUrl").value = conf.button_url || "";
      $("wmHomeOrder").value = String(data.payload.display_order || 0);
      setText("wmHomeEditorHeading", "Restore Version into Homepage Draft");
      setText("wmHomeDraftState", "Version loaded · not published");
      activateWebsiteBuilderTab("home");
      wmFeedback("wmHomeFeedback", "Version loaded into the editor. Press Save Section Draft; the public homepage is unchanged.");
    } else {
      message("This version does not contain a supported Page or Homepage Section snapshot.");
    }
  } catch (error) { message("Could not load version: " + error.message); }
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
  return list
    .filter(item => item && typeof item.title === "string" && typeof item.url === "string")
    .map(item => ({
      ...item,
      title: item.title.trim(),
      url: item.url.trim(),
      logo: typeof item.logo === "string" ? item.logo.trim() : (typeof item.logo_url === "string" ? item.logo_url.trim() : "")
    }))
    .filter(item => item.title && item.url);
}

function renderPublicLinkLogoPreview() {
  const host = $("p5PublicLinkLogoPreview");
  if (!host) return;
  const value = $("p5PublicLinkLogo")?.value.trim() || "";
  if (!value) {
    host.innerHTML = '<span class="p5-muted">Logo preview</span>';
    return;
  }
  let parsed;
  try { parsed = new URL(value); } catch { host.innerHTML = '<span class="p5-muted">Enter a valid logo URL</span>'; return; }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    host.innerHTML = '<span class="p5-muted">Only HTTP or HTTPS logo URLs are allowed</span>';
    return;
  }
  host.innerHTML = `<img src="${escapeHTML(parsed.href)}" alt="Website logo preview" loading="lazy" referrerpolicy="no-referrer">`;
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
      ${item.logo ? `<img class="p5-public-link-admin-logo" src="${escapeHTML(item.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="p5-public-link-admin-logo p5-public-link-admin-logo-empty" aria-hidden="true">🌐</span>'}
      <div class="p5-public-link-copy"><strong>${escapeHTML(item.title)}</strong><span>${escapeHTML(item.url)}</span></div>
      <div class="p5-public-link-row-actions">
        <button class="p5-edit-link" type="button" data-public-link-edit="${index}" aria-label="Edit ${escapeHTML(item.title)}">Edit</button>
        <button class="p5-remove-link" type="button" data-public-link-remove="${index}" aria-label="Remove ${escapeHTML(item.title)}">Remove</button>
      </div>
    </article>`).join("");
}

function resetPublicLinkEditor() {
  editingPublicLinkIndex = -1;
  if ($("p5PublicLinkTitle")) $("p5PublicLinkTitle").value = "";
  if ($("p5PublicLinkUrl")) $("p5PublicLinkUrl").value = "";
  if ($("p5PublicLinkLogo")) $("p5PublicLinkLogo").value = "";
  if ($("p5PublicLinkLogoFile")) $("p5PublicLinkLogoFile").value = "";
  const addButton = $("p5AddPublicLink");
  if (addButton) addButton.textContent = "＋ Add Link";
  const cancelButton = $("p5CancelPublicLinkEdit");
  if (cancelButton) cancelButton.hidden = true;
  renderPublicLinkLogoPreview();
}

function startPublicLinkEdit(index) {
  const item = publicLinks[index];
  if (!item) return;
  editingPublicLinkIndex = index;
  $("p5PublicLinkTitle").value = item.title;
  $("p5PublicLinkUrl").value = item.url;
  $("p5PublicLinkLogo").value = item.logo || "";
  if ($("p5PublicLinkLogoFile")) $("p5PublicLinkLogoFile").value = "";
  const addButton = $("p5AddPublicLink");
  if (addButton) addButton.textContent = "Save Link Changes";
  const cancelButton = $("p5CancelPublicLinkEdit");
  if (cancelButton) cancelButton.hidden = false;
  renderPublicLinkLogoPreview();
  message(`Editing “${item.title}”. Update the fields and press Save Link Changes.`);
}

function addPublicLink() {
  const title = $("p5PublicLinkTitle")?.value.trim() || "";
  const urlText = $("p5PublicLinkUrl")?.value.trim() || "";
  const logoText = $("p5PublicLinkLogo")?.value.trim() || "";
  if (!title || !urlText) { message("Enter both a link title and website URL."); return; }
  let url;
  try { url = new URL(urlText); } catch { message("Enter a valid website URL including https://."); return; }
  if (!["http:", "https:"].includes(url.protocol)) { message("Only HTTP or HTTPS website links are allowed."); return; }

  let logo = "";
  if (logoText) {
    try {
      const logoURL = new URL(logoText);
      if (!["http:", "https:"].includes(logoURL.protocol)) throw new Error("invalid protocol");
      logo = logoURL.href;
    } catch {
      message("Enter a valid HTTP or HTTPS logo URL, or upload a logo image.");
      return;
    }
  }

  const record = { title, url: url.href, logo };
  if (editingPublicLinkIndex >= 0 && editingPublicLinkIndex < publicLinks.length) {
    publicLinks[editingPublicLinkIndex] = record;
    resetPublicLinkEditor();
    message("Link updated in the list. Press Save Useful Links to publish the changes.");
  } else {
    publicLinks.push(record);
    resetPublicLinkEditor();
    message("Link added to the list. Press Save Useful Links to publish it.");
  }
  renderPublicLinksEditor();
}

async function uploadPublicLinkLogo() {
  const input = $("p5PublicLinkLogoFile");
  const file = input?.files?.[0];
  if (!file) { message("Choose a logo image first."); return; }
  const allowed = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
  if (!allowed.includes(file.type)) { message("Logo format not supported. Choose PNG, JPG, WEBP or SVG."); return; }
  if (file.size > 2 * 1024 * 1024) { message("Logo must be 2 MB or smaller."); return; }

  try {
    message("Uploading website link logo...");
    const { data: authData, error: authError } = await db.auth.getUser();
    if (authError) throw authError;
    const user = authData?.user;
    if (!user) throw new Error("Your login session is missing. Sign in again.");
    const { data: profile, error: profileError } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profileError) throw profileError;
    if (String(profile?.role || "").toLowerCase() !== "super_admin") throw new Error("Only Super Admin can upload website link logos.");

    const extension = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
    const randomPart = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
    const path = `useful-links/link-logo-${Date.now()}-${randomPart}.${extension}`;
    const { error: uploadError } = await db.storage.from("rk-website-assets").upload(path, file, {
      upsert: false, contentType: file.type, cacheControl: "3600"
    });
    if (uploadError) {
      if (/bucket.*not found|not found/i.test(uploadError.message || "")) {
        throw new Error("Storage bucket rk-website-assets is missing. Run RK_BlogSphere_Logo_Setup.sql in Supabase SQL Editor, then retry.");
      }
      throw uploadError;
    }
    const baseURL = db.storage.from("rk-website-assets").getPublicUrl(path).data?.publicUrl;
    if (!baseURL) throw new Error("Could not create a public logo URL. Check the rk-website-assets bucket.");
    const logoURL = `${baseURL}${baseURL.includes("?") ? "&" : "?"}v=${Date.now()}`;
    $("p5PublicLinkLogo").value = logoURL;
    input.value = "";
    renderPublicLinkLogoPreview();
    message("Logo uploaded. Now add or update the link, then press Save Useful Links.");
  } catch (error) {
    console.error("Useful website link logo upload failed:", error);
    message("Logo upload failed: " + (error?.message || String(error)));
  }
}

async function savePublicLinks() {
  try {
    await saveSiteSetting("public_links", publicLinks);
    settings.public_links = publicLinks;
    message("Useful website links saved. They will appear in the public website footer.");
  } catch (e) { message("Useful links save failed: " + e.message); }
}

const SOCIAL_PLATFORM_META = Object.freeze({
  facebook:{name:"Facebook",slug:"facebook",short:"f",color:"0866FF"},
  instagram:{name:"Instagram",slug:"instagram",short:"ig",color:"E4405F"},
  youtube:{name:"YouTube",slug:"youtube",short:"yt",color:"FF0000"},
  x:{name:"X",slug:"x",short:"X",color:"000000"},
  whatsapp:{name:"WhatsApp",slug:"whatsapp",short:"wa",color:"25D366"},
  telegram:{name:"Telegram",slug:"telegram",short:"tg",color:"26A5E4"},
  linkedin:{name:"LinkedIn",slug:"linkedin",short:"in",color:"0A66C2"},
  pinterest:{name:"Pinterest",slug:"pinterest",short:"p",color:"BD081C"},
  tiktok:{name:"TikTok",slug:"tiktok",short:"tk",color:"000000"},
  threads:{name:"Threads",slug:"threads",short:"@",color:"000000"},
  snapchat:{name:"Snapchat",slug:"snapchat",short:"sc",color:"000000"},
  discord:{name:"Discord",slug:"discord",short:"dc",color:"5865F2"},
  reddit:{name:"Reddit",slug:"reddit",short:"r",color:"FF4500"}
});

function normalizeSocialLinks(value) {
  let rows = value;
  if (typeof rows === "string") { try { rows = JSON.parse(rows || "[]"); } catch { rows = []; } }
  if (!Array.isArray(rows)) return [];
  return rows.map(item => {
    const platform = String(item?.platform || "").toLowerCase();
    if (!SOCIAL_PLATFORM_META[platform] || typeof item?.url !== "string") return null;
    try {
      const url = new URL(item.url.trim());
      if (!["http:", "https:"].includes(url.protocol)) return null;
      return { platform, url: url.href };
    } catch { return null; }
  }).filter(Boolean).slice(0, 30);
}

function renderSocialLinksEditor() {
  const host = $("p5SocialLinksList");
  if (!host) return;
  if (!socialLinks.length) {
    host.innerHTML = '<p class="p5-muted">No social media links added yet. Choose a platform and add its page URL.</p>';
    return;
  }
  host.innerHTML = socialLinks.map((item, index) => {
    const meta = SOCIAL_PLATFORM_META[item.platform];
    return `<article class="p5-social-link-row">
      <span class="p5-social-preview-icon"><img src="https://cdn.simpleicons.org/${meta.slug}/${meta.color}" alt="" loading="lazy"><b hidden>${escapeHTML(meta.short)}</b></span>
      <div class="p5-public-link-copy"><strong>${escapeHTML(meta.name)}</strong><span>${escapeHTML(item.url)}</span></div>
      <div class="p5-social-row-actions"><button class="p5-remove-link p5-social-edit" type="button" data-social-edit="${index}">Edit</button><button class="p5-remove-link" type="button" data-social-remove="${index}">Remove</button></div>
    </article>`;
  }).join("");
  host.querySelectorAll(".p5-social-preview-icon img").forEach(img => img.addEventListener("error", () => { img.hidden = true; if (img.nextElementSibling) img.nextElementSibling.hidden = false; }, { once:true }));
}

function resetSocialLinkEditor() {
  editingSocialLinkIndex = -1;
  const addButton = $("p5AddSocialLink");
  if (addButton) addButton.textContent = "＋ Add Social Link";
  const cancelButton = $("p5CancelSocialEdit");
  if (cancelButton) cancelButton.hidden = true;
  const url = $("p5SocialUrl");
  if (url) url.value = "";
  const platform = $("p5SocialPlatform");
  if (platform) platform.disabled = false;
}

function addOrUpdateSocialLink() {
  const platform = $("p5SocialPlatform")?.value || "";
  const urlText = $("p5SocialUrl")?.value.trim() || "";
  if (!SOCIAL_PLATFORM_META[platform]) { message("Choose a supported social media platform."); return; }
  let url;
  try { url = new URL(urlText); } catch { message("Enter a complete social media page URL beginning with https://."); return; }
  if (!["http:", "https:"].includes(url.protocol)) { message("Only HTTP or HTTPS social media URLs are allowed."); return; }
  const entry = { platform, url: url.href };
  if (editingSocialLinkIndex >= 0) socialLinks[editingSocialLinkIndex] = entry;
  else {
    if (socialLinks.length >= 30) { message("Maximum 30 social media links allowed."); return; }
    if (socialLinks.some(item => item.platform === platform)) { message("This platform is already in the list. Use Edit to change its URL."); return; }
    socialLinks.push(entry);
  }
  resetSocialLinkEditor();
  renderSocialLinksEditor();
  message("Social media link added or updated. Press Save Social Media Links to publish it.");
}

function handleSocialLinkAction(event) {
  const edit = event.target.closest("[data-social-edit]");
  const remove = event.target.closest("[data-social-remove]");
  if (edit) {
    const index = Number(edit.dataset.socialEdit);
    const item = socialLinks[index];
    if (!item) return;
    editingSocialLinkIndex = index;
    $("p5SocialPlatform").value = item.platform;
    $("p5SocialPlatform").disabled = true;
    $("p5SocialUrl").value = item.url;
    $("p5AddSocialLink").textContent = "Save Edited Link";
    $("p5CancelSocialEdit").hidden = false;
    $("p5SocialUrl").focus();
    return;
  }
  if (remove) {
    const index = Number(remove.dataset.socialRemove);
    socialLinks.splice(index, 1);
    if (editingSocialLinkIndex === index) resetSocialLinkEditor();
    else if (editingSocialLinkIndex > index) editingSocialLinkIndex -= 1;
    renderSocialLinksEditor();
  }
}

async function saveSocialLinks() {
  try {
    const glassColor = $("p5SocialGlassColor")?.value || "#79bfff";
    if (!/^#[0-9a-f]{6}$/i.test(glassColor)) throw new Error("Choose a valid glass background colour.");
    await Promise.all([
      saveSiteSetting("social_links", socialLinks),
      saveSiteSetting("social_links_glass_color", glassColor)
    ]);
    settings.social_links = socialLinks;
    settings.social_links_glass_color = glassColor;
    message("Social media links saved. Original brand logos with glass backgrounds will show in the website footer.");
  } catch (error) { message("Social media links save failed: " + error.message); }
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
  return rows.filter(item => item && typeof item === "object" && typeof item.title === "string")
    .slice(0, 20)
    .map(item => ({
      id: String(item.id || `ad-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`).slice(0, 80),
      title: item.title.trim().slice(0, 100),
      type: ["image", "video", "adsense"].includes(item.type) ? item.type : "image",
      placement: ["header", "home", "article", "footer"].includes(item.placement) ? item.placement : "header",
      enabled: item.enabled !== false,
      image_url: String(item.image_url || "").slice(0, 2000),
      media_url: String(item.media_url || "").slice(0, 2000),
      target_url: String(item.target_url || "").slice(0, 2000),
      alt: String(item.alt || "").slice(0, 140),
      adsense_client: String(item.adsense_client || "").slice(0, 50),
      adsense_slot: String(item.adsense_slot || "").slice(0, 30)
    }));
}

function toggleAdTypeFields() {
  const type = $("p5AdType")?.value || "image";
  const isImage = type === "image";
  const isVideo = type === "video";
  const isAdsense = type === "adsense";
  if ($("p5ImageAdFields")) $("p5ImageAdFields").hidden = !isImage;
  if ($("p5VideoAdFields")) $("p5VideoAdFields").hidden = !isVideo;
  if ($("p5AdSenseFields")) $("p5AdSenseFields").hidden = !isAdsense;
  if ($("p5AdTargetFields")) $("p5AdTargetFields").hidden = isAdsense;
}

function renderSiteAdsEditor() {
  const host = $("p5AdsList");
  setText("p5AdsTotalCount", siteAds.length);
  setText("p5AdsActiveCount", siteAds.filter(a => a.enabled).length);
  setText("p5AdsPausedCount", siteAds.filter(a => !a.enabled).length);
  if (!host) return;
  if (!siteAds.length) {
    host.innerHTML = '<p class="p5-muted">No advertisements configured yet. Add an image, video or AdSense unit above.</p>';
    return;
  }
  const placementNames = { header: "Below header", home: "Homepage", article: "Articles page", footer: "Above footer" };
  const typeNames = { image: "Image banner", video: "Video advertisement", adsense: "Google AdSense" };
  host.innerHTML = siteAds.map((ad, index) => `
    <article class="p5-ad-row">
      <div class="p5-ad-row-main">
        <strong>${escapeHTML(ad.title)}</strong>
        <span>${escapeHTML(typeNames[ad.type] || "Image banner")} · ${escapeHTML(placementNames[ad.placement] || ad.placement)}</span>
      </div>
      <span class="p5-ad-status ${ad.enabled ? "is-enabled" : "is-disabled"}">${ad.enabled ? "Enabled" : "Paused"}</span>
      <div class="p5-ad-row-actions">
        <button type="button" class="btn secondary" data-ad-toggle="${index}">${ad.enabled ? "Pause" : "Enable"}</button>
        <button type="button" class="p5-remove-link" data-ad-remove="${index}">Remove</button>
      </div>
    </article>`).join("");
}

function validateAdUrl(value, required = false) {
  const raw = String(value || "").trim();
  if (!raw && !required) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") throw new Error();
    return url.href;
  } catch {
    throw new Error("Enter a valid HTTPS URL.");
  }
}

async function uploadAdMedia(kind) {
  const isImage = kind === "image";
  const fileInput = $(isImage ? "p5AdImageFile" : "p5AdVideoFile");
  const urlInput = $(isImage ? "p5AdImageUrl" : "p5AdVideoUrl");
  const file = fileInput?.files?.[0];
  if (!file) { message(`Choose an ${isImage ? "image" : "video"} file first.`); return; }

  const allowed = isImage
    ? { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" }
    : { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };
  const maxBytes = isImage ? 10 * 1024 * 1024 : 50 * 1024 * 1024;
  if (!allowed[file.type]) {
    message(`Unsupported ${isImage ? "image" : "video"} format. Please choose ${isImage ? "PNG, JPG, WEBP, GIF or AVIF" : "MP4, WEBM or MOV"}.`);
    return;
  }
  if (file.size <= 0 || file.size > maxBytes) {
    message(`${isImage ? "Image" : "Video"} file must be smaller than ${isImage ? "10 MB" : "50 MB"}.`);
    return;
  }

  try {
    message(`Uploading ${isImage ? "image" : "video"}...`);
    const { data: userData, error: userError } = await db.auth.getUser();
    if (userError) throw userError;
    const user = userData?.user;
    if (!user) throw new Error("Please sign in again.");

    let role = "";
    const roleResult = await db.rpc("current_user_role");
    if (!roleResult.error) role = String(roleResult.data || "").toLowerCase();
    if (!role) {
      const profileResult = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (profileResult.error) throw profileResult.error;
      role = String(profileResult.data?.role || "").toLowerCase();
    }
    if (role !== "super_admin") throw new Error("Only Super Admin can upload advertisement media.");

    const extension = allowed[file.type];
    const path = `ads/${user.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await db.storage.from("rk-ad-media").upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type
    });
    if (uploadError) throw uploadError;

    const publicUrl = db.storage.from("rk-ad-media").getPublicUrl(path).data?.publicUrl;
    if (!publicUrl) throw new Error("Upload completed but public media URL could not be created.");
    urlInput.value = publicUrl;
    fileInput.value = "";
    message(`${isImage ? "Image" : "Video"} uploaded. Its URL has been added to the advertisement form. Now press Add Advertisement and then Save Advertisements.`);
  } catch (error) {
    message(`${isImage ? "Image" : "Video"} upload failed: ${error.message}. Run the rk-ad-media bucket and policy section in RK_BlogSphere_Notifications_Running_Message_Ads_Setup.sql, then try again.`);
  }
}

function addSiteAd() {
  try {
    if (siteAds.length >= 20) throw new Error("You can configure up to 20 advertisements.");
    const title = $("p5AdTitle").value.trim();
    const type = $("p5AdType").value;
    const placement = $("p5AdPlacement").value;
    if (!title) throw new Error("Enter an advertisement title.");
    if (!["header", "home", "article", "footer"].includes(placement)) throw new Error("Choose a valid ad placement.");
    const ad = {
      id: `ad-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      type,
      placement,
      enabled: $("p5AdEnabled").checked
    };
    if (type === "image") {
      ad.image_url = validateAdUrl($("p5AdImageUrl").value, true);
      ad.target_url = validateAdUrl($("p5AdTargetUrl").value, false);
      ad.alt = $("p5AdAlt").value.trim().slice(0, 140) || title;
    } else if (type === "video") {
      ad.media_url = validateAdUrl($("p5AdVideoUrl").value, true);
      ad.target_url = validateAdUrl($("p5AdTargetUrl").value, false);
      ad.alt = $("p5AdVideoAlt").value.trim().slice(0, 140) || title;
    } else if (type === "adsense") {
      ad.adsense_client = $("p5AdsenseClient").value.trim();
      ad.adsense_slot = $("p5AdsenseSlot").value.trim();
      if (!/^ca-pub-\d{10,30}$/.test(ad.adsense_client)) throw new Error("Enter a valid AdSense Publisher ID, for example ca-pub-1234567890123456.");
      if (!/^\d{5,20}$/.test(ad.adsense_slot)) throw new Error("Enter a valid numeric AdSense Ad Slot ID.");
    } else {
      throw new Error("Choose a supported advertisement type.");
    }
    siteAds.push(ad);
    $("p5AdTitle").value = "";
    $("p5AdImageFile").value = "";
    $("p5AdVideoFile").value = "";
    $("p5AdImageUrl").value = "";
    $("p5AdVideoUrl").value = "";
    $("p5AdTargetUrl").value = "";
    $("p5AdAlt").value = "";
    $("p5AdVideoAlt").value = "";
    $("p5AdsenseClient").value = "";
    $("p5AdsenseSlot").value = "";
    renderSiteAdsEditor();
    message("Advertisement added. Press Save Advertisements to publish it.");
  } catch (error) {
    message("Ad validation: " + error.message);
  }
}

async function handleSiteAdListAction(event) {
  const toggle = event.target.closest("[data-ad-toggle]");
  const remove = event.target.closest("[data-ad-remove]");
  if (toggle) {
    const index = Number(toggle.dataset.adToggle);
    if (siteAds[index]) siteAds[index].enabled = !siteAds[index].enabled;
    renderSiteAdsEditor();
    await saveSiteAds();
  } else if (remove) {
    siteAds.splice(Number(remove.dataset.adRemove), 1);
    renderSiteAdsEditor();
    await saveSiteAds();
  }
}

async function saveSiteAds() {
  const st = $("p5AdsStatusMsg");
  try {
    // If user filled Ad Title & media URL/AdSense but forgot to click "+ Add to Queue", add it automatically!
    const pendingTitle = $("p5AdTitle")?.value.trim();
    if (pendingTitle) {
      addSiteAd();
    }
    if (st) { st.style.color = "#1d4ed8"; st.textContent = "Saving advertisements..."; }
    await saveSiteSetting("site_ads", siteAds);
    settings.site_ads = siteAds;
    try { localStorage.setItem("rkb_cached_site_ads", JSON.stringify(siteAds)); } catch (_) {}
    if (window.RK_HEADER?.refresh) await window.RK_HEADER.refresh();
    if (st) { st.style.color = "#15803d"; st.textContent = `Saved ${siteAds.length} advertisement(s) successfully! Active ads are now live on the website.`; }
    message("Advertisements saved and published across the website!");
  } catch (error) {
    if (st) { st.style.color = "#dc2626"; st.textContent = "Save failed: " + error.message; }
    message("Advertisement save failed: " + error.message);
  }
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

async function deriveVaultKeyMaterial(secret, salt, iterations = VAULT_KDF_ITERATIONS) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(String(secret)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: Math.max(310000, Number(iterations) || VAULT_KDF_ITERATIONS), hash: "SHA-256" },
    material,
    256
  );
  const raw = new Uint8Array(bits);
  const key = await importVaultDataKey(raw);
  return { raw, key };
}

async function importVaultDataKey(rawBytes) {
  const raw = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
  if (raw.byteLength !== 32) throw new Error("Vault key recovery data is invalid. Check the recovery code and try again.");
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

function createVaultRecoveryCode() {
  return Array.from(randomBytes(24), byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
}

function normalizeVaultRecoveryCode(value) {
  return String(value || "").replace(/[^a-f0-9]/gi, "").toUpperCase();
}

async function makeVaultRecoveryEnvelope(rawVaultKey) {
  const code = createVaultRecoveryCode();
  const salt = randomBytes(16);
  const iterations = VAULT_KDF_ITERATIONS;
  const recoveryMaterial = await deriveVaultKeyMaterial(code, salt, iterations);
  const wrapped = await encryptVaultBytes(rawVaultKey, recoveryMaterial.key);
  return {
    code,
    recovery_salt: bytesToBase64(salt),
    recovery_iv: wrapped.iv,
    recovery_ciphertext: bytesToBase64(wrapped.ciphertext),
    recovery_kdf_iterations: iterations
  };
}

function showVaultRecoveryCode(code, messageText = "Save this recovery code somewhere private. It is shown only once.") {
  const panel = $("p5VaultRecoveryNotice");
  const codeNode = $("p5VaultRecoveryCode");
  const hint = $("p5VaultRecoveryHint");
  if (codeNode) codeNode.textContent = code;
  if (hint) hint.textContent = messageText;
  if (panel) panel.hidden = false;
  try { sessionStorage.setItem("rkb_vault_recovery_code_pending", "1"); } catch (_) {}
}

function dismissVaultRecoveryCode() {
  const panel = $("p5VaultRecoveryNotice");
  const codeNode = $("p5VaultRecoveryCode");
  if (panel) panel.hidden = true;
  if (codeNode) codeNode.textContent = "";
  try { sessionStorage.removeItem("rkb_vault_recovery_code_pending"); } catch (_) {}
}

async function copyVaultRecoveryCode() {
  const code = $("p5VaultRecoveryCode")?.textContent?.trim() || "";
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    vaultStatus("Recovery code copied. Save it in a secure password manager.");
  } catch (_) {
    vaultStatus("Clipboard access is unavailable. Select and copy the recovery code manually.", true);
  }
}

function downloadVaultRecoveryCode() {
  const code = $("p5VaultRecoveryCode")?.textContent?.trim() || "";
  if (!code) return;
  const blob = new Blob([`RK BlogSphere Private Vault Recovery Code\n\n${code}\n\nKeep this code private. Anyone with it can reset your Vault PIN.\n`], { type: "text/plain;charset=utf-8" });
  triggerVaultDownload(blob, "RK-BlogSphere-Vault-Recovery-Code.txt");
  vaultStatus("Recovery code text file downloaded. Store it securely and do not share it.");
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
  const unlockCard = $("p5VaultUnlockCard");
  const workspace = $("p5VaultWorkspace");
  if (unlockCard) unlockCard.hidden = unlocked;
  if (workspace) workspace.hidden = !unlocked;
  if (!unlocked) {
    const records = $("p5VaultRecords");
    const files = $("p5VaultFiles");
    if (records) records.innerHTML = '<p class="p5-muted">Vault locked. Unlock it to view private records.</p>';
    if (files) files.innerHTML = '<p class="p5-muted">Vault locked. Unlock it to view private source files.</p>';
    const sections = $("p5VaultSectionCards");
    const media = $("p5VaultMediaList");
    if (sections) sections.innerHTML = '<p class="p5-muted">Vault locked. Unlock it to view private sections.</p>';
    if (media) media.innerHTML = '<p class="p5-muted">Vault locked. Unlock it to view private files.</p>';
    const workspace = $("p5VaultSectionWorkspace");
    if (workspace) workspace.hidden = true;
    activeVaultSectionId = null;
    vaultSections = [];
    closeVaultMediaViewer();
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

async function getVerifiedVaultOwnerId() {
  const ownerId = await getVaultOwnerId();
  const { data: profile, error } = await db.from("profiles").select("role").eq("id", ownerId).maybeSingle();
  if (error) throw error;
  const role = String(profile?.role || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!(role === "super_admin" || role === "superadmin")) throw new Error("Super Admin role is required to unlock this vault.");
  return ownerId;
}

async function persistVaultRecoveryEnvelope(ownerId, patch) {
  const { data, error } = await db.from("super_admin_vault_control")
    .update(patch).eq("owner_id", ownerId).select("owner_id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Vault security settings were not saved. Run the included Vault security SQL migration and try again.");
}

async function unlockVault() {
  const legacyMode = !$("p5VaultLegacyWrap")?.hidden;
  const secret = legacyMode ? $("p5VaultLegacyPassphrase")?.value || "" : getVaultPin();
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
    const ownerId = await getVerifiedVaultOwnerId();
    const { data: control, error: controlError } = await db.from("super_admin_vault_control")
      .select("owner_id,salt,check_iv,check_ciphertext,kdf_iterations,key_wrap_iv,key_wrap_ciphertext,recovery_salt,recovery_iv,recovery_ciphertext,recovery_kdf_iterations")
      .eq("owner_id", ownerId).maybeSingle();
    if (controlError) {
      if (isMissingVaultSchema(controlError)) throw new Error("Vault security table/columns are missing. Run RK_BlogSphere_Vault_Registration_Setup.sql in Supabase SQL Editor, then refresh this page.");
      throw controlError;
    }

    if (!control) {
      if (legacyMode) throw new Error("No legacy vault exists yet. Create a new Vault with the 8 digit PIN boxes first.");
      const salt = randomBytes(16);
      const iterations = VAULT_KDF_ITERATIONS;
      const passwordMaterial = await deriveVaultKeyMaterial(secret, salt, iterations);
      const check = await encryptVaultBytes(encoder.encode(VAULT_CHECK_TEXT), passwordMaterial.key);
      const keyWrap = await encryptVaultBytes(passwordMaterial.raw, passwordMaterial.key);
      const recovery = await makeVaultRecoveryEnvelope(passwordMaterial.raw);
      const insertRow = {
        owner_id: ownerId, salt: bytesToBase64(salt), check_iv: check.iv,
        check_ciphertext: bytesToBase64(check.ciphertext), kdf_iterations: iterations,
        key_wrap_iv: keyWrap.iv, key_wrap_ciphertext: bytesToBase64(keyWrap.ciphertext),
        recovery_salt: recovery.recovery_salt, recovery_iv: recovery.recovery_iv,
        recovery_ciphertext: recovery.recovery_ciphertext, recovery_kdf_iterations: recovery.recovery_kdf_iterations
      };
      const { error: insertError } = await db.from("super_admin_vault_control").insert(insertRow);
      if (insertError) throw insertError;
      vaultControl = insertRow;
      vaultKey = passwordMaterial.key;
      vaultRawKey = passwordMaterial.raw;
      showVaultRecoveryCode(recovery.code, "New Vault created. Save this recovery code now; it is required if you forget your PIN.");
      vaultStatus("Private Vault created and unlocked. Save the recovery code before continuing.");
    } else {
      const iterations = Number(control.kdf_iterations) || 310000;
      const passwordMaterial = await deriveVaultKeyMaterial(secret, base64ToBytes(control.salt), iterations);
      const plain = await decryptVaultBytes(base64ToBytes(control.check_ciphertext), control.check_iv, passwordMaterial.key);
      if (decoder.decode(plain) !== VAULT_CHECK_TEXT) throw new Error(legacyMode ? "The previous passphrase did not match this Vault." : "Incorrect Vault PIN. For an older Vault with a text passphrase, choose the legacy option below.");

      let rawVaultKey = passwordMaterial.raw;
      if (control.key_wrap_ciphertext && control.key_wrap_iv) {
        rawVaultKey = new Uint8Array(await decryptVaultBytes(base64ToBytes(control.key_wrap_ciphertext), control.key_wrap_iv, passwordMaterial.key));
      }
      const dataKey = await importVaultDataKey(rawVaultKey);
      const patch = {};
      if (!control.key_wrap_ciphertext || !control.key_wrap_iv) {
        const wrapped = await encryptVaultBytes(rawVaultKey, passwordMaterial.key);
        patch.key_wrap_iv = wrapped.iv;
        patch.key_wrap_ciphertext = bytesToBase64(wrapped.ciphertext);
      }
      let recoveryCode = "";
      if (!control.recovery_ciphertext || !control.recovery_iv || !control.recovery_salt) {
        const recovery = await makeVaultRecoveryEnvelope(rawVaultKey);
        patch.recovery_salt = recovery.recovery_salt;
        patch.recovery_iv = recovery.recovery_iv;
        patch.recovery_ciphertext = recovery.recovery_ciphertext;
        patch.recovery_kdf_iterations = recovery.recovery_kdf_iterations;
        recoveryCode = recovery.code;
      }
      if (Object.keys(patch).length) {
        await persistVaultRecoveryEnvelope(ownerId, patch);
        Object.assign(control, patch);
      }
      vaultControl = control;
      vaultKey = dataKey;
      vaultRawKey = rawVaultKey;
      if (recoveryCode) showVaultRecoveryCode(recoveryCode, "Your existing Vault has been upgraded with recovery support. Save this new recovery code now.");
      vaultStatus(recoveryCode ? "Vault unlocked. A recovery code was created for your existing Vault." : "Vault unlocked successfully.");
    }
    clearVaultPin();
    if ($("p5VaultLegacyPassphrase")) $("p5VaultLegacyPassphrase").value = "";
    if ($("p5VaultRecoveryResetPanel")) $("p5VaultRecoveryResetPanel").hidden = true;
    setVaultUnlocked(true);
    await Promise.allSettled([loadVaultRecords(), loadVaultFiles(), loadVaultSections()]);
  } catch (e) {
    vaultKey = null;
    vaultRawKey = null;
    vaultControl = null;
    setVaultUnlocked(false);
    vaultStatus("Vault unlock failed: " + e.message, true);
  }
}

async function changeVaultPin() {
  try {
    requireUnlockedVault();
    const nextPin = $("p5VaultNewPin")?.value || "";
    const confirmPin = $("p5VaultConfirmNewPin")?.value || "";
    if (!/^\d{8}$/.test(nextPin)) throw new Error("New Vault PIN must contain exactly 8 digits.");
    if (nextPin !== confirmPin) throw new Error("New Vault PIN and confirmation do not match.");
    if (!vaultRawKey || vaultRawKey.length !== 32) throw new Error("The Vault data key is unavailable. Lock and unlock the Vault again before changing the PIN.");
    const ownerId = await getVaultOwnerId();
    const salt = randomBytes(16);
    const iterations = VAULT_KDF_ITERATIONS;
    const passwordMaterial = await deriveVaultKeyMaterial(nextPin, salt, iterations);
    const check = await encryptVaultBytes(encoder.encode(VAULT_CHECK_TEXT), passwordMaterial.key);
    const wrapped = await encryptVaultBytes(vaultRawKey, passwordMaterial.key);
    const patch = {
      salt: bytesToBase64(salt), kdf_iterations: iterations,
      check_iv: check.iv, check_ciphertext: bytesToBase64(check.ciphertext),
      key_wrap_iv: wrapped.iv, key_wrap_ciphertext: bytesToBase64(wrapped.ciphertext)
    };
    await persistVaultRecoveryEnvelope(ownerId, patch);
    Object.assign(vaultControl, patch);
    $("p5VaultNewPin").value = "";
    $("p5VaultConfirmNewPin").value = "";
    vaultStatus("Vault PIN changed successfully. Your encrypted content was not changed.");
  } catch (error) { vaultStatus("Could not change Vault PIN: " + error.message, true); }
}

async function regenerateVaultRecoveryCode() {
  try {
    requireUnlockedVault();
    if (!vaultRawKey || vaultRawKey.length !== 32) throw new Error("The Vault data key is unavailable. Unlock the Vault again.");
    const ownerId = await getVaultOwnerId();
    const recovery = await makeVaultRecoveryEnvelope(vaultRawKey);
    const patch = {
      recovery_salt: recovery.recovery_salt, recovery_iv: recovery.recovery_iv,
      recovery_ciphertext: recovery.recovery_ciphertext,
      recovery_kdf_iterations: recovery.recovery_kdf_iterations
    };
    await persistVaultRecoveryEnvelope(ownerId, patch);
    Object.assign(vaultControl, patch);
    showVaultRecoveryCode(recovery.code, "A new recovery code has been generated. The previous recovery code is now invalid.");
    vaultStatus("New Vault recovery code generated. Save it securely.");
  } catch (error) { vaultStatus("Could not generate recovery code: " + error.message, true); }
}

async function resetVaultPinWithRecovery() {
  try {
    const code = normalizeVaultRecoveryCode($("p5VaultRecoveryInput")?.value);
    const newPin = $("p5VaultRecoveryNewPin")?.value || "";
    const confirmPin = $("p5VaultRecoveryConfirmPin")?.value || "";
    if (code.length !== 48) throw new Error("Enter the complete 48-character Vault recovery code.");
    if (!/^\d{8}$/.test(newPin)) throw new Error("New Vault PIN must contain exactly 8 digits.");
    if (newPin !== confirmPin) throw new Error("New PIN and confirmation do not match.");
    const ownerId = await getVerifiedVaultOwnerId();
    vaultStatus("Verifying recovery code…");
    const { data: control, error } = await db.from("super_admin_vault_control")
      .select("owner_id,salt,check_iv,check_ciphertext,kdf_iterations,key_wrap_iv,key_wrap_ciphertext,recovery_salt,recovery_iv,recovery_ciphertext,recovery_kdf_iterations")
      .eq("owner_id", ownerId).maybeSingle();
    if (error) throw error;
    if (!control?.recovery_ciphertext || !control?.recovery_salt || !control?.recovery_iv) {
      throw new Error("Recovery has not been configured for this Vault. Unlock with the current PIN first; then use Generate New Recovery Code.");
    }
    const recoveryMaterial = await deriveVaultKeyMaterial(code, base64ToBytes(control.recovery_salt), Number(control.recovery_kdf_iterations) || VAULT_KDF_ITERATIONS);
    let rawVaultKey;
    try { rawVaultKey = new Uint8Array(await decryptVaultBytes(base64ToBytes(control.recovery_ciphertext), control.recovery_iv, recoveryMaterial.key)); }
    catch (_) { throw new Error("The recovery code is incorrect or no longer valid."); }
    if (rawVaultKey.length !== 32) throw new Error("Recovery data is invalid. Use the most recently generated recovery code.");

    const salt = randomBytes(16);
    const iterations = VAULT_KDF_ITERATIONS;
    const passwordMaterial = await deriveVaultKeyMaterial(newPin, salt, iterations);
    const check = await encryptVaultBytes(encoder.encode(VAULT_CHECK_TEXT), passwordMaterial.key);
    const keyWrap = await encryptVaultBytes(rawVaultKey, passwordMaterial.key);
    const newRecovery = await makeVaultRecoveryEnvelope(rawVaultKey);
    const patch = {
      salt: bytesToBase64(salt), kdf_iterations: iterations,
      check_iv: check.iv, check_ciphertext: bytesToBase64(check.ciphertext),
      key_wrap_iv: keyWrap.iv, key_wrap_ciphertext: bytesToBase64(keyWrap.ciphertext),
      recovery_salt: newRecovery.recovery_salt, recovery_iv: newRecovery.recovery_iv,
      recovery_ciphertext: newRecovery.recovery_ciphertext, recovery_kdf_iterations: newRecovery.recovery_kdf_iterations
    };
    await persistVaultRecoveryEnvelope(ownerId, patch);
    vaultControl = { ...control, ...patch };
    vaultRawKey = rawVaultKey;
    vaultKey = await importVaultDataKey(rawVaultKey);
    $("p5VaultRecoveryInput").value = "";
    $("p5VaultRecoveryNewPin").value = "";
    $("p5VaultRecoveryConfirmPin").value = "";
    $("p5VaultRecoveryResetPanel").hidden = true;
    setVaultUnlocked(true);
    showVaultRecoveryCode(newRecovery.code, "PIN reset successfully. Your recovery code has also been rotated; save this NEW code.");
    vaultStatus("Vault PIN reset successfully. Your private data is available again.");
    await Promise.allSettled([loadVaultRecords(), loadVaultFiles(), loadVaultSections()]);
  } catch (error) { vaultStatus("Vault PIN recovery failed: " + error.message, true); }
}

function lockVault() {
  vaultKey = null;
  vaultRawKey = null;
  vaultControl = null;
  dismissVaultRecoveryCode();
  if ($("p5VaultRecoveryResetPanel")) $("p5VaultRecoveryResetPanel").hidden = true;
  clearVaultPin();
  ["p5VaultLegacyPassphrase", "p5VaultTitle", "p5VaultUrl", "p5VaultLogin", "p5VaultPassword", "p5VaultNotes", "p5VaultZip", "p5VaultMediaFiles", "p5VaultSectionName", "p5VaultSectionDescription", "p5VaultNewPin", "p5VaultConfirmNewPin", "p5VaultRecoveryInput", "p5VaultRecoveryNewPin", "p5VaultRecoveryConfirmPin"].forEach(id => {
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
    setText("p5VaultRecords", "Could not load private records: " + e.message + ". Run the included PRIVATE_VAULT_SETUP.sql in Supabase.");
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


function safeVaultExportName(value, fallback = "file") {
  const cleaned = String(value || fallback)
    .normalize("NFKC")
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_")
    .replace(/[. ]+$/g, "")
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

function vaultExportFileNameWithId(value, id, fallback = "private-file") {
  const safeName = safeVaultExportName(value, fallback);
  const dot = safeName.lastIndexOf(".");
  const suffix = String(id || "").slice(0, 8);
  return dot > 0
    ? `${safeName.slice(0, dot)}-${suffix}${safeName.slice(dot)}`
    : `${safeName}-${suffix}`;
}

async function ensureVaultZipLibrary() {
  if (window.JSZip) return window.JSZip;
  if (window.__rkVaultZipLoading) return window.__rkVaultZipLoading;
  window.__rkVaultZipLoading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";
    script.async = true;
    script.onload = () => window.JSZip ? resolve(window.JSZip) : reject(new Error("ZIP library did not initialize."));
    script.onerror = () => reject(new Error("Could not load the ZIP creator. Check your internet connection and try again."));
    document.head.appendChild(script);
  });
  try { return await window.__rkVaultZipLoading; }
  finally { window.__rkVaultZipLoading = null; }
}

function triggerVaultDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function fetchAllVaultRows(table, columns, ownerId) {
  const rows = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db.from(table)
      .select(columns)
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return rows;
}

async function downloadAllVaultContent() {
  const button = $("p5VaultDownloadAll");
  try {
    requireUnlockedVault();
    if (!confirm("Download ALL Vault content as one ZIP? It includes decrypted login IDs, passwords, notes, source ZIPs, photos, videos and PDFs. The downloaded ZIP is NOT encrypted. Continue only on a private device.")) return;
    if (button) { button.disabled = true; button.textContent = "Preparing backup…"; }
    vaultStatus("Preparing the full private Vault backup…");

    const JSZip = await ensureVaultZipLibrary();
    const ownerId = await getVaultOwnerId();
    const [records, sourceFiles, sections, mediaFiles] = await Promise.all([
      fetchAllVaultRows("super_admin_vault_records", "id,title,url,iv,encrypted_payload,created_at", ownerId),
      fetchAllVaultRows("super_admin_vault_files", "id,storage_path,file_name,file_size,iv,created_at", ownerId),
      fetchAllVaultRows("super_admin_vault_sections", "id,name,description,icon,created_at", ownerId),
      fetchAllVaultRows("super_admin_vault_media", "id,section_id,storage_path,file_name,mime_type,file_size,iv,created_at", ownerId)
    ]);

    const zip = new JSZip();
    const base = zip.folder("RK-BlogSphere-Vault-Backup");
    const credentialsFolder = base.folder("Credentials");
    const sourceFolder = base.folder("Source-ZIP-Archives");
    const mediaFolder = base.folder("Private-Media");

    // Decrypt every credential record locally. No plaintext is uploaded to Supabase.
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      vaultStatus(`Decrypting credential records (${i + 1}/${records.length})…`);
      const plain = await decryptVaultBytes(base64ToBytes(record.encrypted_payload), record.iv, vaultKey);
      const payload = JSON.parse(decoder.decode(plain));
      const exportRecord = {
        title: record.title || "",
        website_url: record.url || "",
        login_id: payload.loginId || "",
        password: payload.password || "",
        notes: payload.notes || "",
        created_at: record.created_at || null
      };
      credentialsFolder.file(`${safeVaultExportName(record.title, "website-account")}-${String(record.id).slice(0, 8)}.json`, JSON.stringify(exportRecord, null, 2));
    }
    if (!records.length) credentialsFolder.file("No-credential-records.txt", "No saved credential records were found.");

    // Decrypt each original source ZIP into the backup archive.
    for (let i = 0; i < sourceFiles.length; i++) {
      const file = sourceFiles[i];
      vaultStatus(`Downloading source archives (${i + 1}/${sourceFiles.length})…`);
      const { data: encryptedBlob, error } = await db.storage.from("rk-super-admin-vault").download(file.storage_path);
      if (error) throw new Error(`Source archive ${file.file_name}: ${error.message}`);
      const plain = await decryptVaultBytes(await encryptedBlob.arrayBuffer(), file.iv, vaultKey);
      sourceFolder.file(vaultExportFileNameWithId(file.file_name, file.id, "source.zip"), plain);
    }
    if (!sourceFiles.length) sourceFolder.file("No-source-archives.txt", "No source ZIP archives were found.");

    const sectionNames = new Map(sections.map(section => [String(section.id), section.name || "Unsorted"]));
    // Media objects are decrypted in this browser and placed under their section names.
    for (let i = 0; i < mediaFiles.length; i++) {
      const file = mediaFiles[i];
      const sectionName = safeVaultExportName(sectionNames.get(String(file.section_id)) || "Unsorted", "Unsorted");
      vaultStatus(`Decrypting private media (${i + 1}/${mediaFiles.length})…`);
      const { data: encryptedBlob, error } = await db.storage.from(VAULT_MEDIA_BUCKET).download(file.storage_path);
      if (error) throw new Error(`Media ${file.file_name}: ${error.message}`);
      const plain = await decryptVaultBytes(await encryptedBlob.arrayBuffer(), file.iv, vaultKey);
      mediaFolder.folder(sectionName).file(vaultExportFileNameWithId(file.file_name, file.id, "private-file"), plain);
    }
    if (!mediaFiles.length) mediaFolder.file("No-private-media.txt", "No private media files were found.");

    base.file("Vault-Sections.json", JSON.stringify(sections.map(({ id, name, description, icon, created_at }) => ({ id, name, description, icon, created_at })), null, 2));
    base.file("BACKUP-SECURITY-NOTICE.txt", [
      "RK BlogSphere Secure Vault backup",
      "",
      "This ZIP contains decrypted private data, including website login IDs, passwords, notes, source archives and private media.",
      "The ZIP itself is NOT encrypted. Keep it on a private device and store it in a secure location.",
      "Do not email it, upload it to a public drive, or share it with anyone.",
      "Delete temporary copies from shared devices after use."
    ].join("\n"));

    const manifest = {
      product: "RK BlogSphere Private Vault",
      exported_at: new Date().toISOString(),
      contents: {
        credential_records: records.length,
        source_zip_archives: sourceFiles.length,
        private_media_files: mediaFiles.length,
        sections: sections.length
      },
      note: "All content in this ZIP has been decrypted locally in the PIN-unlocked browser session. The ZIP is not encrypted."
    };
    base.file("Backup-Manifest.json", JSON.stringify(manifest, null, 2));

    vaultStatus("Building the ZIP file. Keep this page open until the download starts…");
    const blob = await zip.generateAsync({
      type: "blob",
      compression: "STORE",
      streamFiles: true
    }, metadata => {
      vaultStatus(`Building backup ZIP… ${Math.round(metadata.percent || 0)}%`);
    });
    const date = new Date().toISOString().slice(0, 10);
    triggerVaultDownload(blob, `RK-BlogSphere-Vault-Backup-${date}.zip`);
    vaultStatus(`Backup downloaded. Included ${records.length} credential records, ${sourceFiles.length} source ZIPs and ${mediaFiles.length} private media files. Keep the ZIP secure; it is not encrypted.`);
  } catch (error) {
    vaultStatus("Full Vault download failed: " + (error?.message || String(error)), true);
  } finally {
    if (button) { button.disabled = false; button.textContent = "⬇ Download All Vault Content"; }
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
      <article class="p5-vault-file"><div><strong>${escapeHTML(file.file_name)}</strong><span>${readableFileSize(file.file_size)} · ${escapeHTML(formatDate(file.created_at))}</span></div><div class="p5-vault-record-actions"><button class="btn secondary" type="button" data-vault-file-download="${escapeHTML(file.id)}">Decrypt &amp; Download</button><button class="btn secondary" type="button" data-vault-file-rename="${escapeHTML(file.id)}">Rename</button><button class="p5-remove-link" type="button" data-vault-file-delete="${escapeHTML(file.id)}">Delete</button></div></article>`).join("") : '<p class="p5-muted">No source ZIP files uploaded yet.</p>';
  } catch (e) { setText("p5VaultFiles", "Could not load source ZIP list: " + e.message); }
}

function normalizeVaultRename(originalName, requestedName) {
  const original = String(originalName || "file");
  const raw = String(requestedName || "").trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/\s+/g, " ");
  if (!raw) throw new Error("File name cannot be empty.");
  const dot = original.lastIndexOf(".");
  const extension = dot > 0 ? original.slice(dot) : "";
  let base = raw;
  if (extension && base.toLowerCase().endsWith(extension.toLowerCase())) base = base.slice(0, -extension.length);
  base = base.replace(/\.[^.]*$/, "");
  const finalName = `${base}${extension}`;
  if (!base.trim() || finalName.length > 255) throw new Error("Use a file name between 1 and 255 characters.");
  return finalName;
}

async function renameVaultFile(table, id, currentName, kind) {
  requireUnlockedVault();
  const answer = prompt(`Rename ${kind}. Keep the original .${currentName.split(".").pop()} extension.`, currentName);
  if (answer === null) return false;
  const fileName = normalizeVaultRename(currentName, answer);
  if (fileName === currentName) return false;
  const ownerId = await getVaultOwnerId();
  const { data, error } = await db.from(table).update({ file_name: fileName })
    .eq("id", id).eq("owner_id", ownerId).select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("File rename was not saved. Check Vault database update permissions.");
  return true;
}

async function handleVaultFileAction(event) {
  const rename = event.target.closest("[data-vault-file-rename]");
  if (rename) {
    try {
      requireUnlockedVault();
      const ownerId = await getVaultOwnerId();
      const { data: meta, error } = await db.from("super_admin_vault_files")
        .select("file_name").eq("id", rename.dataset.vaultFileRename).eq("owner_id", ownerId).single();
      if (error) throw error;
      if (await renameVaultFile("super_admin_vault_files", rename.dataset.vaultFileRename, meta.file_name, "source ZIP")) {
        vaultStatus("Source ZIP renamed."); await loadVaultFiles();
      }
    } catch (error) { vaultStatus("Could not rename source ZIP: " + error.message, true); }
    return;
  }
  const download = event.target.closest("[data-vault-file-download]");
  if (download) {
    try {
      requireUnlockedVault();
      const ownerId = await getVaultOwnerId();
      download.disabled = true;
      const { data: meta, error } = await db.from("super_admin_vault_files").select("storage_path,file_name,iv").eq("id", download.dataset.vaultFileDownload).eq("owner_id", ownerId).single();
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
    try { requireUnlockedVault(); } catch (error) { vaultStatus(error.message, true); return; }
    const ownerId = await getVaultOwnerId();
    const { data: meta, error } = await db.from("super_admin_vault_files").select("storage_path").eq("id", remove.dataset.vaultFileDelete).eq("owner_id", ownerId).single();
    if (error) { vaultStatus(error.message, true); return; }
    const { error: storageError } = await db.storage.from("rk-super-admin-vault").remove([meta.storage_path]);
    if (storageError) { vaultStatus("Storage delete failed: " + storageError.message, true); return; }
    const { error: rowError } = await db.from("super_admin_vault_files").delete().eq("id", remove.dataset.vaultFileDelete).eq("owner_id", ownerId);
    if (rowError) vaultStatus("File metadata delete failed: " + rowError.message, true);
    else { vaultStatus("Source ZIP deleted."); await loadVaultFiles(); }
  }
}


const VAULT_MEDIA_MIME_BY_EXTENSION = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  gif: "image/gif", avif: "image/avif", mp4: "video/mp4", webm: "video/webm",
  mov: "video/quicktime", pdf: "application/pdf"
};

function getVaultMediaMime(file) {
  const supplied = String(file?.type || "").toLowerCase();
  const allowed = new Set([
    "image/jpeg", "image/png", "image/webp", "image/gif", "image/avif",
    "video/mp4", "video/webm", "video/quicktime", "application/pdf"
  ]);
  if (allowed.has(supplied)) return supplied;
  const extension = String(file?.name || "").split(".").pop().toLowerCase();
  return VAULT_MEDIA_MIME_BY_EXTENSION[extension] || "";
}

function vaultMediaKind(mime) {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  return "pdf";
}

function vaultMediaIcon(mime) {
  const kind = vaultMediaKind(mime);
  return kind === "image" ? "🖼️" : kind === "video" ? "🎬" : "📄";
}

async function getVaultOwnerId() {
  const { data, error } = await db.auth.getSession();
  if (error) throw error;
  const ownerId = data?.session?.user?.id;
  if (!ownerId) throw new Error("Please sign in again.");
  return ownerId;
}

async function loadVaultSections() {
  const host = $("p5VaultSectionCards");
  if (!host || !vaultKey) return;
  try {
    const ownerId = await getVaultOwnerId();
    let { data, error } = await db.from("super_admin_vault_sections")
      .select("id,owner_id,name,description,icon,created_at")
      .eq("owner_id", ownerId).order("created_at", { ascending: true });
    if (error) throw error;

    // First-use defaults make the card layout useful immediately. The owner can
    // add as many custom sections as needed afterwards.
    if (!data?.length) {
      const defaults = [
        { owner_id: ownerId, name: "Photos", description: "Private photo collection", icon: "🖼️" },
        { owner_id: ownerId, name: "Videos", description: "Private video collection", icon: "🎬" },
        { owner_id: ownerId, name: "PDF Documents", description: "Private PDF documents", icon: "📄" }
      ];
      const created = await db.from("super_admin_vault_sections").insert(defaults)
        .select("id,owner_id,name,description,icon,created_at");
      if (created.error) throw created.error;
      data = created.data || [];
    }

    const countResult = await db.from("super_admin_vault_media").select("id,section_id").eq("owner_id", ownerId);
    if (countResult.error) throw countResult.error;
    const counts = new Map();
    (countResult.data || []).forEach(row => counts.set(row.section_id, (counts.get(row.section_id) || 0) + 1));
    vaultSections = (data || []).map(section => ({ ...section, item_count: counts.get(section.id) || 0 }));
    renderVaultSections();
  } catch (error) {
    host.innerHTML = `<p class="p5-muted">Private media setup is not ready: ${escapeHTML(error.message)}. Run RK_BlogSphere_Vault_Media_Sections_Setup.sql in Supabase.</p>`;
  }
}

function renderVaultSections() {
  const host = $("p5VaultSectionCards");
  if (!host) return;
  host.innerHTML = vaultSections.length ? vaultSections.map(section => `
    <article class="p5-vault-section-card">
      <button class="p5-vault-section-open" type="button" data-vault-section-open="${escapeHTML(section.id)}">
        <span class="p5-vault-section-icon">${escapeHTML(section.icon || "📁")}</span>
        <span class="p5-vault-section-copy"><strong>${escapeHTML(section.name)}</strong><small>${Number(section.item_count || 0)} file${Number(section.item_count || 0) === 1 ? "" : "s"}</small><em>${escapeHTML(section.description || "Private section")}</em></span>
        <span class="p5-vault-section-arrow" aria-hidden="true">›</span>
      </button>
      <button class="p5-remove-link p5-vault-section-delete" type="button" data-vault-section-delete="${escapeHTML(section.id)}">Delete empty section</button>
    </article>`).join("") : '<p class="p5-muted">No sections yet. Create your first private section above.</p>';
}

async function createVaultSection() {
  try {
    requireUnlockedVault();
    const name = $("p5VaultSectionName")?.value.trim() || "";
    const description = $("p5VaultSectionDescription")?.value.trim() || "";
    const icon = $("p5VaultSectionIcon")?.value || "📁";
    if (name.length < 2) throw new Error("Section name must contain at least 2 characters.");
    if (name.length > 60) throw new Error("Section name must be 60 characters or less.");
    const ownerId = await getVaultOwnerId();
    const { error } = await db.from("super_admin_vault_sections").insert({ owner_id: ownerId, name, description, icon });
    if (error) throw error;
    $("p5VaultSectionName").value = "";
    $("p5VaultSectionDescription").value = "";
    vaultStatus("Private section created.");
    await loadVaultSections();
  } catch (error) { vaultStatus("Could not create section: " + error.message, true); }
}

async function handleVaultSectionAction(event) {
  const open = event.target.closest("[data-vault-section-open]");
  if (open) {
    await openVaultSection(open.dataset.vaultSectionOpen);
    return;
  }
  const remove = event.target.closest("[data-vault-section-delete]");
  if (!remove) return;
  const sectionId = remove.dataset.vaultSectionDelete;
  try {
    requireUnlockedVault();
    if (vaultSections.length <= 1) {
      vaultStatus("At least one section must remain. Create another section before deleting this one.", true);
      return;
    }
    const { count, error: countError } = await db.from("super_admin_vault_media")
      .select("id", { count: "exact", head: true }).eq("section_id", sectionId);
    if (countError) throw countError;
    if ((count || 0) > 0) {
      vaultStatus("This section still contains files. Delete its files first, then delete the empty section.", true);
      return;
    }
    if (!confirm("Delete this empty section?")) return;
    const { error } = await db.from("super_admin_vault_sections").delete().eq("id", sectionId);
    if (error) throw error;
    if (String(activeVaultSectionId) === String(sectionId)) closeVaultSection();
    vaultStatus("Empty section deleted.");
    await loadVaultSections();
  } catch (error) { vaultStatus("Could not delete section: " + error.message, true); }
}

async function openVaultSection(sectionId) {
  try {
    requireUnlockedVault();
    const section = vaultSections.find(item => String(item.id) === String(sectionId));
    if (!section) throw new Error("This section is no longer available. Refresh the vault.");
    activeVaultSectionId = section.id;
    $("p5VaultActiveSectionName").textContent = `${section.icon || "📁"} ${section.name}`;
    $("p5VaultActiveSectionDescription").textContent = section.description || "Private files in this section";
    $("p5VaultSectionWorkspace").hidden = false;
    $("p5VaultMediaFiles").value = "";
    await loadVaultMedia();
    $("p5VaultSectionWorkspace").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) { vaultStatus("Could not open section: " + error.message, true); }
}

function closeVaultSection() {
  activeVaultSectionId = null;
  const workspace = $("p5VaultSectionWorkspace");
  if (workspace) workspace.hidden = true;
  closeVaultMediaViewer();
}

async function uploadVaultMedia() {
  try {
    requireUnlockedVault();
    if (!activeVaultSectionId) throw new Error("Open a section card first.");
    const input = $("p5VaultMediaFiles");
    const files = Array.from(input?.files || []);
    if (!files.length) throw new Error("Choose at least one photo, video or PDF file.");
    if (files.length > 10) throw new Error("Upload up to 10 files at a time.");
    const ready = files.map(file => ({ file, mime: getVaultMediaMime(file) }));
    const invalid = ready.find(item => !item.mime);
    if (invalid) throw new Error(`Unsupported file type: ${invalid.file.name}`);
    const tooLarge = ready.find(item => item.file.size <= 0 || item.file.size > VAULT_MEDIA_MAX_BYTES);
    if (tooLarge) throw new Error(`${tooLarge.file.name} is empty or larger than 50 MB.`);

    const ownerId = await getVaultOwnerId();
    let uploaded = 0;
    for (const item of ready) {
      const { file, mime } = item;
      vaultStatus(`Encrypting ${file.name} (${uploaded + 1}/${ready.length})…`);
      const { iv, ciphertext } = await encryptVaultBytes(await file.arrayBuffer(), vaultKey);
      const storagePath = `${ownerId}/${activeVaultSectionId}/${crypto.randomUUID()}.rkvault`;
      const encryptedBlob = new Blob([ciphertext], { type: "application/octet-stream" });
      const upload = await db.storage.from(VAULT_MEDIA_BUCKET).upload(storagePath, encryptedBlob, {
        contentType: "application/octet-stream", upsert: false
      });
      if (upload.error) throw upload.error;
      const insert = await db.from("super_admin_vault_media").insert({
        owner_id: ownerId, section_id: activeVaultSectionId, storage_path: storagePath,
        file_name: file.name, mime_type: mime, file_size: file.size, iv
      });
      if (insert.error) {
        await db.storage.from(VAULT_MEDIA_BUCKET).remove([storagePath]);
        throw insert.error;
      }
      uploaded += 1;
    }
    input.value = "";
    vaultStatus(`${uploaded} file${uploaded === 1 ? "" : "s"} encrypted and saved in this section.`);
    await Promise.all([loadVaultMedia(), loadVaultSections()]);
  } catch (error) { vaultStatus("Media upload failed: " + error.message + ". Check the Vault Media SQL and private bucket policies.", true); }
}

async function loadVaultMedia() {
  const host = $("p5VaultMediaList");
  if (!host || !vaultKey || !activeVaultSectionId) return;
  try {
    const ownerId = await getVaultOwnerId();
    const { data, error } = await db.from("super_admin_vault_media")
      .select("id,section_id,storage_path,file_name,mime_type,file_size,iv,created_at")
      .eq("owner_id", ownerId).eq("section_id", activeVaultSectionId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    host.innerHTML = data?.length ? data.map(file => `
      <article class="p5-vault-media-card">
        <label class="p5-vault-media-select"><input type="checkbox" data-vault-media-select="${escapeHTML(file.id)}" aria-label="Select ${escapeHTML(file.file_name)} for download"> Select</label>
        <div class="p5-vault-media-icon" aria-hidden="true">${vaultMediaIcon(file.mime_type)}</div>
        <div class="p5-vault-media-copy"><strong>${escapeHTML(file.file_name)}</strong><small>${escapeHTML(String(file.mime_type || "file"))} · ${readableFileSize(file.file_size)} · ${escapeHTML(formatDate(file.created_at))}</small></div>
        <div class="p5-vault-record-actions"><button class="btn secondary" type="button" data-vault-media-open="${escapeHTML(file.id)}">Open / View</button><button class="btn secondary" type="button" data-vault-media-download="${escapeHTML(file.id)}">Download</button><button class="btn secondary" type="button" data-vault-media-rename="${escapeHTML(file.id)}">Rename</button><button class="p5-remove-link" type="button" data-vault-media-delete="${escapeHTML(file.id)}">Delete</button></div>
      </article>`).join("") : '<p class="p5-muted">This section is empty. Upload photos, videos or PDF files above.</p>';
    const selectAll = $("p5VaultMediaSelectAll");
    if (selectAll) { selectAll.checked = false; selectAll.indeterminate = false; }
    updateVaultMediaSelectionUI();
  } catch (error) { host.textContent = "Could not load this section: " + error.message; }
}

function selectedVaultMediaIds() {
  return Array.from($("p5VaultMediaList")?.querySelectorAll("[data-vault-media-select]:checked") || [])
    .map(input => input.dataset.vaultMediaSelect).filter(Boolean);
}

function updateVaultMediaSelectionUI() {
  const host = $("p5VaultMediaList");
  const all = Array.from(host?.querySelectorAll("[data-vault-media-select]") || []);
  const selected = all.filter(input => input.checked).length;
  const button = $("p5VaultMediaDownloadSelected");
  if (button) { button.disabled = selected === 0; button.textContent = selected ? `⬇ Download ${selected} Selected One by One` : "⬇ Download Selected One by One"; }
  const selectAll = $("p5VaultMediaSelectAll");
  if (selectAll) { selectAll.checked = all.length > 0 && selected === all.length; selectAll.indeterminate = selected > 0 && selected < all.length; }
  const count = $("p5VaultMediaSelectedCount");
  if (count) count.textContent = `${selected} selected`;
}

function toggleAllVaultMediaSelection(event) {
  const checked = !!event.target.checked;
  $("p5VaultMediaList")?.querySelectorAll("[data-vault-media-select]").forEach(input => { input.checked = checked; });
  updateVaultMediaSelectionUI();
}

function handleVaultMediaSelectionChange(event) {
  if (event.target.matches("[data-vault-media-select]")) updateVaultMediaSelectionUI();
}

function triggerDecryptedVaultMediaDownload(plain, fileName, mimeType) {
  const blobURL = URL.createObjectURL(new Blob([plain], { type: mimeType || "application/octet-stream" }));
  const anchor = document.createElement("a");
  anchor.href = blobURL;
  anchor.download = fileName || "vault-file";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobURL), 60000);
}

async function downloadVaultMediaFile(id) {
  requireUnlockedVault();
  const ownerId = await getVaultOwnerId();
  const { data: meta, error: metaError } = await db.from("super_admin_vault_media")
    .select("id,owner_id,storage_path,file_name,mime_type,iv")
    .eq("id", id).eq("owner_id", ownerId).single();
  if (metaError) throw metaError;
  const { data: encryptedBlob, error } = await db.storage.from(VAULT_MEDIA_BUCKET).download(meta.storage_path);
  if (error) throw error;
  const plain = await decryptVaultBytes(await encryptedBlob.arrayBuffer(), meta.iv, vaultKey);
  triggerDecryptedVaultMediaDownload(plain, meta.file_name, meta.mime_type);
  return meta.file_name;
}

async function downloadSelectedVaultMediaOneByOne() {
  const button = $("p5VaultMediaDownloadSelected");
  try {
    requireUnlockedVault();
    const ids = selectedVaultMediaIds();
    if (!ids.length) throw new Error("Select at least one photo, video or PDF file first.");
    if (!confirm(`Download ${ids.length} selected file(s) one by one? Your browser may ask permission for multiple downloads.`)) return;
    if (button) button.disabled = true;
    const ownerId = await getVaultOwnerId();
    const { data: rows, error } = await db.from("super_admin_vault_media")
      .select("id,storage_path,file_name,mime_type,iv")
      .eq("owner_id", ownerId).in("id", ids);
    if (error) throw error;
    const rowMap = new Map((rows || []).map(row => [String(row.id), row]));
    const orderedRows = ids.map(id => rowMap.get(String(id))).filter(Boolean);
    if (!orderedRows.length) throw new Error("The selected files could not be found in this Vault section.");
    const failed = [];
    for (let index = 0; index < orderedRows.length; index += 1) {
      const file = orderedRows[index];
      try {
        vaultStatus(`Decrypting and downloading ${index + 1}/${orderedRows.length}: ${file.file_name}`);
        const { data: encryptedBlob, error: storageError } = await db.storage.from(VAULT_MEDIA_BUCKET).download(file.storage_path);
        if (storageError) throw storageError;
        const plain = await decryptVaultBytes(await encryptedBlob.arrayBuffer(), file.iv, vaultKey);
        triggerDecryptedVaultMediaDownload(plain, file.file_name, file.mime_type);
      } catch (error) {
        failed.push(`${file.file_name}: ${error.message}`);
      }
      if (index < orderedRows.length - 1) await new Promise(resolve => setTimeout(resolve, 1100));
    }
    $("p5VaultMediaSelectAll").checked = false;
    $("p5VaultMediaList")?.querySelectorAll("[data-vault-media-select]").forEach(input => { input.checked = false; });
    updateVaultMediaSelectionUI();
    vaultStatus(failed.length ? `Downloaded ${orderedRows.length - failed.length}/${orderedRows.length} file(s). Failed: ${failed.join(" | ")}` : `Started ${orderedRows.length} separate downloads. The files were not combined into a ZIP.` , failed.length > 0);
  } catch (error) { vaultStatus("Selected media download failed: " + error.message, true); }
  finally { if (button) button.disabled = false; updateVaultMediaSelectionUI(); }
}

async function handleVaultMediaAction(event) {
  const rename = event.target.closest("[data-vault-media-rename]");
  if (rename) {
    try {
      requireUnlockedVault();
      const ownerId = await getVaultOwnerId();
      const { data: meta, error } = await db.from("super_admin_vault_media")
        .select("file_name").eq("id", rename.dataset.vaultMediaRename).eq("owner_id", ownerId).single();
      if (error) throw error;
      const answer = prompt("Rename this media file. The original file extension will be retained.", meta.file_name);
      if (answer === null) return;
      const nextName = normalizeVaultRename(meta.file_name, answer);
      if (nextName === meta.file_name) return;
      const { data, error: updateError } = await db.from("super_admin_vault_media")
        .update({ file_name: nextName }).eq("id", rename.dataset.vaultMediaRename)
        .eq("owner_id", ownerId).select("id").maybeSingle();
      if (updateError) throw updateError;
      if (!data) throw new Error("Media rename was not saved. Run the Vault SQL update migration.");
      vaultStatus("Media file renamed."); await loadVaultMedia(); await loadVaultSections();
    } catch (error) { vaultStatus("Could not rename media file: " + error.message, true); }
    return;
  }
  const download = event.target.closest("[data-vault-media-download]");
  if (download) {
    const original = download.textContent;
    try { download.disabled = true; download.textContent = "Decrypting…"; const name = await downloadVaultMediaFile(download.dataset.vaultMediaDownload); vaultStatus(`Downloaded ${name}.`); }
    catch (error) { vaultStatus("Media download failed: " + error.message, true); }
    finally { download.disabled = false; download.textContent = original; }
    return;
  }
  const open = event.target.closest("[data-vault-media-open]");
  if (open) {
    await openVaultMedia(open.dataset.vaultMediaOpen);
    return;
  }
  const remove = event.target.closest("[data-vault-media-delete]");
  if (!remove) return;
  const id = remove.dataset.vaultMediaDelete;
  if (!confirm("Permanently delete this encrypted file from the Vault?")) return;
  try {
    requireUnlockedVault();
    const ownerId = await getVaultOwnerId();
    const { data: meta, error: readError } = await db.from("super_admin_vault_media")
      .select("storage_path").eq("id", id).eq("owner_id", ownerId).single();
    if (readError) throw readError;
    const { error: storageError } = await db.storage.from(VAULT_MEDIA_BUCKET).remove([meta.storage_path]);
    if (storageError) throw storageError;
    const { error: rowError } = await db.from("super_admin_vault_media").delete().eq("id", id).eq("owner_id", ownerId);
    if (rowError) throw rowError;
    vaultStatus("Private media file deleted.");
    await Promise.all([loadVaultMedia(), loadVaultSections()]);
  } catch (error) { vaultStatus("Could not delete private file: " + error.message, true); }
}

async function openVaultMedia(id) {
  try {
    requireUnlockedVault();
    const ownerId = await getVaultOwnerId();
    const { data: meta, error: metaError } = await db.from("super_admin_vault_media")
      .select("id,owner_id,storage_path,file_name,mime_type,file_size,iv")
      .eq("id", id).eq("owner_id", ownerId).single();
    if (metaError) throw metaError;
    vaultStatus(`Opening ${meta.file_name}…`);
    const { data: encryptedBlob, error: downloadError } = await db.storage.from(VAULT_MEDIA_BUCKET).download(meta.storage_path);
    if (downloadError) throw downloadError;
    const plain = await decryptVaultBytes(await encryptedBlob.arrayBuffer(), meta.iv, vaultKey);
    closeVaultMediaViewer();
    const blob = new Blob([plain], { type: meta.mime_type });
    activeVaultMediaPreviewUrl = URL.createObjectURL(blob);
    activeVaultMediaPreviewName = meta.file_name;
    const stage = $("p5VaultMediaViewerStage");
    stage.replaceChildren();
    let mediaElement;
    if (meta.mime_type.startsWith("image/")) {
      mediaElement = document.createElement("img");
      mediaElement.alt = meta.file_name;
      mediaElement.className = "p5-vault-preview-image";
    } else if (meta.mime_type.startsWith("video/")) {
      mediaElement = document.createElement("video");
      mediaElement.controls = true;
      mediaElement.playsInline = true;
      mediaElement.preload = "metadata";
      mediaElement.className = "p5-vault-preview-video";
    } else if (meta.mime_type === "application/pdf") {
      mediaElement = document.createElement("iframe");
      mediaElement.title = meta.file_name;
      mediaElement.className = "p5-vault-preview-pdf";
    } else {
      throw new Error("This file format does not support in-browser preview.");
    }
    mediaElement.src = activeVaultMediaPreviewUrl;
    stage.appendChild(mediaElement);
    $("p5VaultMediaViewerTitle").textContent = meta.file_name;
    $("p5VaultMediaViewerInfo").textContent = `${meta.mime_type} · ${readableFileSize(meta.file_size)} · decrypted only in this browser session`;
    $("p5VaultMediaViewer").hidden = false;
    document.body.style.overflow = "hidden";
    $("p5VaultMediaViewerClose")?.focus();
    vaultStatus("Private file opened. Close the viewer to clear the temporary decrypted preview.");
  } catch (error) { vaultStatus("Could not open private file: " + error.message, true); }
}

function closeVaultMediaViewer() {
  const viewer = $("p5VaultMediaViewer");
  if (viewer && !viewer.hidden) document.body.style.overflow = "";
  if (viewer) viewer.hidden = true;
  const stage = $("p5VaultMediaViewerStage");
  if (stage) stage.replaceChildren();
  if (activeVaultMediaPreviewUrl) URL.revokeObjectURL(activeVaultMediaPreviewUrl);
  activeVaultMediaPreviewUrl = null;
  activeVaultMediaPreviewName = null;
}

function downloadOpenedVaultMedia() {
  if (!activeVaultMediaPreviewUrl || !activeVaultMediaPreviewName) return;
  const link = document.createElement("a");
  link.href = activeVaultMediaPreviewUrl;
  link.download = activeVaultMediaPreviewName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function renderFaceThemeCards(containerId, inputName, selectedId) {
  const grid = $(containerId);
  if (!grid) return;
  grid.innerHTML = uiThemes.map(t => `
    <label class="p5-face-card">
      <input type="radio" name="${inputName}" value="${t.id}" ${t.id === selectedId ? "checked" : ""}>
      <div class="p5-face-preview" style="background:${t.bg};">
        <div class="p5-face-bar" style="background:${t.primary};"></div>
        <div class="p5-face-box" style="background:${t.surface};">
          <span style="font-size:10px;font-weight:800;color:${t.text};">Aa</span>
          <span class="p5-face-pill" style="background:${t.primary};"></span>
        </div>
      </div>
      <span class="p5-face-title">${escapeHTML(t.name)}</span>
      <span class="p5-face-desc">${escapeHTML(t.desc)}</span>
    </label>
  `).join("");
}

const homePosterThemes = [
  { id: "royal-wave", name: "Royal Wave", desc: "Deep navy to electric royal blue", bg: "#0d2149", surface: "#1d4ed8", primary: "#60a5fa", text: "#ffffff" },
  { id: "cosmic-aurora", name: "Cosmic Aurora", desc: "Indigo night & emerald aurora", bg: "#090d16", surface: "#312e81", primary: "#14b8a6", text: "#ffffff" },
  { id: "sunset-horizon", name: "Sunset Horizon", desc: "Warm terracotta & amber glow", bg: "#7c2d12", surface: "#ea580c", primary: "#fbbf24", text: "#ffffff" },
  { id: "emerald-pulse", name: "Emerald Pulse", desc: "Botanical emerald & mint radiance", bg: "#064e3b", surface: "#059669", primary: "#6ee7b7", text: "#ffffff" },
  { id: "cyber-magenta", name: "Cyber Magenta", desc: "Ultraviolet & neon rose fusion", bg: "#1e1b4b", surface: "#7e22ce", primary: "#f472b6", text: "#ffffff" },
  { id: "midnight-gold", name: "Midnight Gold", desc: "Obsidian black & warm bronze gold", bg: "#18181b", surface: "#422006", primary: "#f59e0b", text: "#fef3c7" },
  { id: "ocean-depth", name: "Ocean Depth", desc: "Deep marine blue & cyan tide", bg: "#082f49", surface: "#0369a1", primary: "#22d3ee", text: "#ffffff" },
  { id: "crimson-velvet", name: "Crimson Velvet", desc: "Rich burgundy & ruby highlights", bg: "#4c0519", surface: "#9f1239", primary: "#fda4af", text: "#ffffff" },
  { id: "arctic-glass", name: "Arctic Glass", desc: "Cool slate steel & sky frost", bg: "#1e293b", surface: "#334155", primary: "#38bdf8", text: "#f8fafc" },
  { id: "galaxy-indigo", name: "Galaxy Indigo", desc: "Deep space navy & starlight indigo", bg: "#0f172a", surface: "#4338ca", primary: "#a5b4fc", text: "#ffffff" }
];

function setupThemePicker() {
  renderFaceThemeCards("p5ThemeGrid", "rkTheme", settings.ui_theme || "classic");
  renderFaceThemeCards("p5LoginThemeGrid", "rkLoginTheme", settings.login_ui_theme || settings.ui_theme || "classic");
  const posterGrid = $("p5HomePosterGrid");
  if (posterGrid) {
    const sel = settings.home_poster_design || "royal-wave";
    posterGrid.innerHTML = homePosterThemes.map(t => `
      <label class="p5-face-card">
        <input type="radio" name="rkHomePoster" value="${t.id}" ${t.id === sel ? "checked" : ""}>
        <div class="p5-face-preview" style="background:linear-gradient(135deg,${t.bg},${t.surface});">
          <div class="p5-face-bar" style="background:${t.primary};"></div>
          <div class="p5-face-box" style="background:rgba(255,255,255,0.16);border:1px solid rgba(255,255,255,0.3);">
            <span style="font-size:10px;font-weight:800;color:${t.text};">RK Flip</span>
            <span class="p5-face-pill" style="background:${t.primary};"></span>
          </div>
        </div>
        <span class="p5-face-title">${escapeHTML(t.name)}</span>
        <span class="p5-face-desc">${escapeHTML(t.desc)}</span>
      </label>
    `).join("");
  }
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
    const maintenance = settings.maintenance_config && typeof settings.maintenance_config === "object" ? settings.maintenance_config : {};
    if ($("p5MaintenanceEnabled")) $("p5MaintenanceEnabled").checked = maintenance.enabled === true;
    if ($("p5MaintenanceMode")) $("p5MaintenanceMode").value = maintenance.mode === "emergency" ? "emergency" : "maintenance";
    if ($("p5MaintenanceTitle")) $("p5MaintenanceTitle").value = maintenance.title || "We’ll be back soon";
    if ($("p5MaintenanceMessage")) $("p5MaintenanceMessage").value = maintenance.message || "RK BlogSphere is temporarily undergoing maintenance. Please check back soon.";
    if ($("p5MaintenanceStart")) $("p5MaintenanceStart").value = maintenance.start || "";
    if ($("p5MaintenanceEnd")) $("p5MaintenanceEnd").value = maintenance.end || "";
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
    socialLinks = normalizeSocialLinks(settings.social_links || []);
    editingSocialLinkIndex = -1;
    if ($("p5SocialGlassColor")) $("p5SocialGlassColor").value = /^#[0-9a-f]{6}$/i.test(String(settings.social_links_glass_color || "")) ? settings.social_links_glass_color : "#79bfff";
    resetSocialLinkEditor();
    renderSocialLinksEditor();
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

initialize();

})();
  


/* ADDITIVE ADVANCED MAINTENANCE MANAGEMENT */
async function saveMaintenanceSettings() {
  const status = $("p5MaintenanceStatus");
  const config = {
    enabled: Boolean($("p5MaintenanceEnabled")?.checked),
    mode: $("p5MaintenanceMode")?.value === "emergency" ? "emergency" : "maintenance",
    title: String($("p5MaintenanceTitle")?.value || "We’ll be back soon").trim().slice(0,120),
    message: String($("p5MaintenanceMessage")?.value || "").trim().slice(0,1000),
    start: $("p5MaintenanceStart")?.value || "",
    end: $("p5MaintenanceEnd")?.value || "",
    updated_at: new Date().toISOString()
  };
  if (config.start && config.end && new Date(config.end) <= new Date(config.start)) { if(status) status.textContent = "End time must be later than start time."; return; }
  try {
    await saveSiteSetting("maintenance_config", config);
    settings.maintenance_config = config;
    if(status) status.textContent = config.enabled ? "Maintenance settings saved. Public notice/gate will apply on page refresh." : "Maintenance mode is OFF. Normal public pages remain available.";
    message("Maintenance settings saved successfully.");
  } catch (error) { if(status) status.textContent = "Save failed: " + error.message; message("Maintenance save error: " + error.message); }
}
async function checkMaintenanceHealth() {
  const status = $("p5MaintenanceStatus");
  try { const {error} = await db.from("site_settings").select("key").limit(1); if(error) throw error; if(status) status.textContent = "Connected: Supabase site_settings table is responding."; }
  catch(error) { if(status) status.textContent = "Connection check failed: " + error.message; }
}
function exportSettingsBackup() {
  const rows = Object.entries(settings || {}).map(([key,value]) => ({key,value}));
  const blob = new Blob([JSON.stringify({format:"rk-blogsphere-site-settings-backup-v1",created_at:new Date().toISOString(),settings:rows},null,2)],{type:"application/json"});
  const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href=url; a.download="rk-blogsphere-site-settings-backup.json"; a.click(); URL.revokeObjectURL(url);
  if($("p5MaintenanceStatus")) $("p5MaintenanceStatus").textContent = "Site settings backup exported. This does not include articles, users, media files or the full database.";
}
async function importSettingsBackup(event) {
  const file = event.target.files?.[0]; if(!file) return;
  const status = $("p5MaintenanceStatus");
  try {
    const payload = JSON.parse(await file.text());
    if(payload.format !== "rk-blogsphere-site-settings-backup-v1" || !Array.isArray(payload.settings)) throw new Error("Unsupported backup file.");
    if(!confirm("Restore site settings from this backup? Existing settings with matching keys will be updated; other records are not deleted.")) return;
    for(const row of payload.settings) { if(typeof row?.key !== "string" || !row.key.trim()) continue; await saveSiteSetting(row.key,row.value); }
    await loadSettings(); if(status) status.textContent = "Settings restored. Refresh public pages to apply the restored design/settings.";
  } catch(error) { if(status) status.textContent = "Restore failed: " + error.message; }
  finally { event.target.value = ""; }
}
