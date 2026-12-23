/* RK BlogSphere — rebuilt Super Admin User Management */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const cfg = window.BLOGSPHERE_CONFIG || {};
  const roles = ["reader", "contributor", "author", "editor", "admin", "super_admin"];
  const state = { db: null, users: [], activities: [], actorId: "", busy: false, profileFallback: false, edgeError: "" };

  function setText(id, value) { const el = $(id); if (el) el.textContent = String(value ?? ""); return el; }
  function bind(id, eventName, handler) { const el = $(id); if (el) el.addEventListener(eventName, handler); return el; }
  function escapeHTML(value) { return String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch]); }
  function notify(message, kind = "") { const el = $("umStatus"); if (!el) return; el.textContent = message; el.className = "um-status" + (kind ? ` um-${kind}` : ""); }
  function asRole(user) { const role = String(user?.role || "user").toLowerCase(); return role === "user" ? "reader" : (roles.includes(role) ? role : "reader"); }
  function suspended(user) { if (typeof user?.is_suspended === "boolean") return user.is_suspended; const t = user?.banned_until ? Date.parse(user.banned_until) : 0; return Number.isFinite(t) && t > Date.now(); }
  function enabled(user) { return user?.is_active !== false; }
  function statusLabel(user) { const labels = []; if (!enabled(user)) labels.push("Disabled"); if (suspended(user)) labels.push("Suspended"); return labels.length ? labels.join(" · ") : "Active"; }
  function formatDate(value) { if (!value) return "—"; const date = new Date(value); return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN", {dateStyle:"medium", timeStyle:"short"}); }
  function roleLabel(role) { return String(role || "reader").replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase()); }
  function avatar(user) { if (user.avatar_url) return `<img class="um-avatar" src="${escapeHTML(user.avatar_url)}" alt="" loading="lazy">`; return `<span class="um-avatar" aria-hidden="true">${escapeHTML((user.full_name || user.username || user.email || "U").trim().slice(0,1).toUpperCase())}</span>`; }

  async function callAdmin(action, payload = {}) {
    const { data, error } = await state.db.functions.invoke("rk-user-admin", { body: { action, ...payload } });
    if (error) {
      let detail = "";
      try { const response = error.context; if (response && typeof response.json === "function") { const body = await response.json(); detail = body?.error || body?.message || ""; } } catch (_) {}
      throw new Error(detail || error.message || "Secure User Management service failed.");
    }
    if (data?.error) throw new Error(data.error);
    return data || {};
  }

  async function initialize() {
    try {
      if (!window.supabase?.createClient || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) throw new Error("Supabase configuration नहीं मिला। config.js check करें।");
      state.db = typeof window.getRKSupabaseClient === "function" ? window.getRKSupabaseClient() : window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
      const { data, error } = await state.db.auth.getSession();
      if (error) throw error;
      if (!data?.session?.user) { notify("पहले RK BlogSphere में Super Admin account से Sign In करें।", "error"); return; }
      state.actorId = data.session.user.id;
      const profile = await state.db.from("profiles").select("role,is_active").eq("id", state.actorId).maybeSingle();
      if (profile.error) throw profile.error;
      if (profile.data?.is_active === false) { await state.db.auth.signOut({ scope: "local" }); notify("यह account disabled है।", "error"); return; }
      if (String(profile.data?.role || "").toLowerCase() !== "super_admin") { notify("Access denied. केवल Super Admin इस page को खोल सकता है।", "error"); return; }
      const app = $("umApp"); if (app) app.hidden = false;
      setText("umYear", new Date().getFullYear());
      bindEvents();
      await refreshAll();
    } catch (error) { notify("User Management शुरू नहीं हो सका: " + error.message, "error"); console.error("RK BlogSphere User Management:", error); }
  }

  function bindEvents() {
    bind("umRefresh", "click", refreshAll);
    bind("umRefreshActivity", "click", loadActivity);
    bind("umSearch", "input", renderUsers);
    bind("umRoleFilter", "change", renderUsers);
    bind("umStatusFilter", "change", renderUsers);
    bind("umExport", "click", exportCSV);
    bind("umUserRows", "click", handleTableClick);
    bind("umUserRows", "change", handleTableChange);
    bind("umSelectAll", "change", toggleAllVisible);
    bind("umBulkSuspend", "click", () => bulkStatus("suspended"));
    bind("umBulkActivate", "click", () => bulkStatus("active"));
    bind("umInviteForm", "submit", inviteUser);
    bind("umDrawerClose", "click", closeDrawer);
    bind("umDrawer", "click", event => { if (event.target?.id === "umDrawer") closeDrawer(); });
    document.addEventListener("keydown", event => { if (event.key === "Escape") closeDrawer(); });
  }

  async function refreshAll() {
    if (state.busy) return;
    state.busy = true;
    notify("Supabase Auth से users load हो रहे हैं…");
    try {
      await loadUsers();
      if (state.profileFallback) {
        state.activities = [];
        const activityBody = $("umActivityRows");
        if (activityBody) activityBody.innerHTML = '<tr><td colspan="4">Activity history is available after the rk-user-admin Edge Function is deployed.</td></tr>';
        notify(`${state.users.length} profile(s) loaded. Secure actions are unavailable. Edge Function response: ${state.edgeError || "unknown deployment error"}`, "warning");
      } else {
        await loadActivity();
        notify(`${state.users.length} user account(s) loaded.`, "success");
      }
    } catch (error) { notify("User data load नहीं हुआ: " + error.message, "error"); }
    finally { state.busy = false; }
  }

  async function loadUsers() {
    const body = $("umUserRows"); if (body) body.innerHTML = '<tr><td class="um-empty" colspan="8">Loading members…</td></tr>';
    try {
      const result = await callAdmin("list_users");
      state.profileFallback = false;
      state.edgeError = "";
      state.users = Array.isArray(result.users) ? result.users : [];
    } catch (edgeError) {
      state.edgeError = edgeError?.message || String(edgeError);
      // Safe fallback: profiles RLS grants directory access only to Super Admin.
      // It deliberately does not invent Auth-only facts such as sign-in/verification/ban status.
      const { data, error } = await state.db.from("profiles")
        .select("id,email,username,full_name,bio,avatar_url,role,phone,is_active,is_suspended,created_at,updated_at")
        .order("created_at", { ascending: false });
      if (error) throw new Error(`Secure user service: ${edgeError.message}. Profiles fallback also failed: ${error.message}`);
      state.profileFallback = true;
      state.users = (Array.isArray(data) ? data : []).map(profile => ({
        ...profile, email_confirmed_at: null, last_sign_in_at: null,
        banned_until: null, is_suspended: false, is_active: profile.is_active !== false, auth_metadata_unavailable: true
      }));
    }
    renderStats(); renderUsers();
    if (state.profileFallback) notify(`Loaded ${state.users.length} profile(s). Auth status, invitations, role changes and account controls require deploying Supabase Edge Function rk-user-admin.`, "warning");
  }

  function renderStats() {
    const count = role => state.users.filter(user => asRole(user) === role).length;
    setText("umTotal", state.users.length);
    setText("umTotalLabel", state.profileFallback ? "Profile records" : "Auth accounts");
    setText("umActive", state.profileFallback ? "—" : state.users.filter(user => enabled(user) && !suspended(user)).length);
    setText("umSuspended", state.profileFallback ? "—" : state.users.filter(suspended).length);
    setText("umDisabled", state.profileFallback ? "—" : state.users.filter(user => !enabled(user)).length);
    setText("umUnverified", state.profileFallback ? "—" : state.users.filter(user => !user.email_confirmed_at).length);
    setText("umReaders", count("reader"));
    setText("umWriters", state.users.filter(user => ["contributor","author","editor","admin","super_admin"].includes(asRole(user))).length);
  }

  function filteredUsers() {
    const query = ($( "umSearch")?.value || "").trim().toLowerCase();
    const role = $("umRoleFilter")?.value || "";
    const status = $("umStatusFilter")?.value || "";
    return state.users.filter(user => {
      const text = [user.id,user.full_name,user.username,user.email,user.phone,user.bio,user.dob,user.gender,user.state,user.district].map(v => String(v || "").toLowerCase()).join(" ");
      const statusMatch = state.profileFallback ? !status : (!status || (status === "unverified" ? !user.email_confirmed_at : (status === "disabled" ? !enabled(user) : (status === "suspended" ? suspended(user) : (enabled(user) && !suspended(user))))));
      return (!query || text.includes(query)) && (!role || asRole(user) === role) && statusMatch;
    });
  }

  function renderUsers() {
    const body = $("umUserRows"); if (!body) return;
    const list = filteredUsers();
    setText("umResultCount", `${list.length} of ${state.users.length} members`);
    const selectAll = $("umSelectAll"); if (selectAll) selectAll.checked = false;
    if (!list.length) { body.innerHTML = '<tr><td class="um-empty" colspan="8">कोई matching user नहीं मिला।</td></tr>'; setText("umSelectedCount", "0 selected"); return; }
    body.innerHTML = list.map(user => {
      const role = asRole(user); const isSelf = user.id === state.actorId; const isSuspended = suspended(user); const isEnabled = enabled(user); const verified = !!user.email_confirmed_at; const authKnown = !state.profileFallback;
      return `<tr data-user-row="${escapeHTML(user.id)}">
        <td data-label="Select"><input class="um-user-check" type="checkbox" data-user-check="${escapeHTML(user.id)}" aria-label="Select member"></td>
        <td data-label="Member"><div class="um-user-identity">${avatar(user)}<span><strong class="um-user-name">${escapeHTML(user.full_name || user.username || "Unnamed")}</strong><small class="um-user-handle">@${escapeHTML(user.username || "no-username")}</small><small style="display:block;color:#475569;font-size:11.5px;">DOB: ${escapeHTML(user.dob || "—")} · ${escapeHTML(user.gender || "—")}</small><small style="display:block;color:#475569;font-size:11.5px;">${escapeHTML(user.district || "—")}, ${escapeHTML(user.state || "—")}</small></span></div></td>
        <td data-label="Email">${escapeHTML(user.email || "—")}<small class="um-email-state ${authKnown ? (verified ? "um-verified" : "um-unverified") : ""}">${authKnown ? (verified ? "Email verified" : "Email not verified") : "Auth status unavailable"}</small></td>
        <td data-label="Role"><select class="um-role-select" data-role-select="${escapeHTML(user.id)}" aria-label="Role for ${escapeHTML(user.email || user.full_name || 'member')}" ${isSelf || state.profileFallback ? "disabled" : ""}>${roles.map(item => `<option value="${item}" ${item === role ? "selected" : ""}>${escapeHTML(roleLabel(item))}</option>`).join("")}</select></td>
        <td data-label="Status"><span class="um-pill ${authKnown ? (!isEnabled ? "um-pill-disabled" : (isSuspended ? "um-pill-suspended" : "um-pill-active")) : ""}">${authKnown ? escapeHTML(statusLabel(user)) : "Profile listed"}</span></td>
        <td data-label="Last sign-in">${authKnown ? escapeHTML(formatDate(user.last_sign_in_at)) : "Not available"}</td><td data-label="Joined">${escapeHTML(formatDate(user.created_at))}</td>
        <td data-label="Actions"><div class="um-row-actions">
          <button class="um-mini-btn" type="button" data-view="${escapeHTML(user.id)}">View / Edit</button>
          <button class="um-mini-btn" type="button" data-role-save="${escapeHTML(user.id)}" ${isSelf || state.profileFallback ? "disabled" : ""}>Save role</button>
          <button class="um-mini-btn ${isSuspended ? "" : "danger"}" type="button" data-status="${escapeHTML(user.id)}" ${isSelf || role === "super_admin" || state.profileFallback ? "disabled" : ""}>${isSuspended ? "Activate" : "Suspend"}</button>
          <button class="um-mini-btn" type="button" data-enabled="${escapeHTML(user.id)}" ${isSelf || role === "super_admin" || state.profileFallback ? "disabled" : ""}>${isEnabled ? "Disable" : "Enable"}</button>
          ${authKnown && !verified ? `<button class="um-mini-btn" type="button" data-verify="${escapeHTML(user.id)}">Verify email</button>` : ""}
          <button class="um-mini-btn" type="button" data-reset="${escapeHTML(user.id)}" ${!user.email ? "disabled" : ""}>Reset password</button>
          <button class="um-mini-btn danger" type="button" data-delete="${escapeHTML(user.id)}" ${isSelf || state.profileFallback ? "disabled" : ""}>Delete account</button>
        </div></td>
      </tr>`;
    }).join("");
    updateSelectedCount();
  }

  function handleTableClick(event) {
    const target = event.target.closest("button"); if (!target) return;
    if (target.dataset.view) showUser(target.dataset.view);
    else if (target.dataset.roleSave) changeRole(target.dataset.roleSave);
    else if (target.dataset.status) changeStatus(target.dataset.status);
    else if (target.dataset.enabled) changeEnabled(target.dataset.enabled);
    else if (target.dataset.delete) deleteUser(target.dataset.delete);
    else if (target.dataset.verify) verifyEmail(target.dataset.verify);
    else if (target.dataset.reset) sendReset(target.dataset.reset);
  }
  function handleTableChange(event) { if (event.target.matches("[data-user-check]")) updateSelectedCount(); }
  function selectedIds() { return [...document.querySelectorAll("[data-user-check]:checked")].map(input => input.dataset.userCheck).filter(Boolean); }
  function updateSelectedCount() { setText("umSelectedCount", `${selectedIds().length} selected`); }
  function toggleAllVisible(event) { const checked = !!event.target.checked; document.querySelectorAll("[data-user-check]").forEach(input => { input.checked = checked; }); updateSelectedCount(); }

  async function changeRole(userId) {
    if (state.profileFallback) { notify("Role changes require deployment of the rk-user-admin Edge Function.", "error"); return; }
    const user = state.users.find(item => item.id === userId); if (!user) return;
    const selector = document.querySelector(`[data-role-select="${CSS.escape(userId)}"]`);
    const role = selector?.value || asRole(user);
    if (!roles.includes(role)) { notify("Invalid role selected.", "error"); return; }
    if (role === asRole(user)) return;
    if (!window.confirm(`Change ${user.email || user.id} role to ${roleLabel(role)}?`)) return;
    try { notify("Updating role securely…"); await callAdmin("update_role", { user_id:userId, role }); await refreshAll(); notify("User role updated successfully.", "success"); }
    catch (error) { notify("Role change failed: " + error.message, "error"); }
  }

  async function changeStatus(userId) {
    if (state.profileFallback) { notify("Account status changes require deployment of the rk-user-admin Edge Function.", "error"); return; }
    const user = state.users.find(item => item.id === userId); if (!user) return;
    const next = suspended(user) ? "active" : "suspended";
    const prompt = next === "suspended" ? `Suspend ${user.email || user.id}? New sign-ins and token refreshes will be blocked.` : `Reactivate ${user.email || user.id}?`;
    if (!window.confirm(prompt)) return;
    try { notify("Updating account access…"); await callAdmin("set_status", { user_id:userId, status:next }); await refreshAll(); notify(next === "suspended" ? "Account suspended." : "Account reactivated.", "success"); }
    catch (error) { notify("Account status update failed: " + error.message, "error"); }
  }

  async function changeEnabled(userId) {
    if (state.profileFallback) { notify("Enable/Disable requires deployment of the rk-user-admin Edge Function.", "error"); return; }
    const user = state.users.find(item => item.id === userId); if (!user) return;
    const next = !enabled(user);
    const prompt = next
      ? `Enable ${user.email || user.id}? A separately suspended account will remain suspended.`
      : `Disable ${user.email || user.id}? Website sign-in and access will be blocked.`;
    if (!window.confirm(prompt)) return;
    try { notify(next ? "Enabling account…" : "Disabling account…"); await callAdmin("set_enabled", { user_id:userId, enabled:next }); await refreshAll(); notify(next ? "Account enabled." : "Account disabled.", "success"); }
    catch (error) { notify("Enable/Disable failed: " + error.message, "error"); }
  }

  async function deleteUser(userId) {
    if (state.profileFallback) { notify("Account deletion requires deployment of the rk-user-admin Edge Function.", "error"); return; }
    const user = state.users.find(item => item.id === userId); if (!user) return;
    const expected = `DELETE ${user.email || user.id}`;
    const typed = window.prompt(`PERMANENTLY DELETE ${user.email || user.id}? This removes the Auth account and linked profile/content according to your database cascade rules. This cannot be undone.

Type exactly: ${expected}`);
    if (typed === null) return;
    if (typed.trim() !== expected) { notify("Deletion cancelled: confirmation text did not match.", "error"); return; }
    try { notify("Deleting account and owned uploads securely…"); const result = await callAdmin("delete_user", { user_id:userId, confirmation:expected }); await refreshAll(); notify(`Account permanently deleted. Removed ${result.removed_storage_files || 0} owned storage file(s).`, "success"); }
    catch (error) { notify("Account deletion failed: " + error.message, "error"); }
  }

  async function bulkStatus(status) {
    if (state.profileFallback) { notify("Bulk account controls require deployment of the rk-user-admin Edge Function.", "error"); return; }
    const ids = selectedIds(); if (!ids.length) { notify("पहले कम-से-कम एक user select करें।", "error"); return; }
    const label = status === "suspended" ? "suspend" : "activate";
    if (!window.confirm(`${ids.length} selected account(s) को ${label} करना है? Super Admin और आपका अपना account protected रहेगा.`)) return;
    try { notify("Bulk account update चल रहा है…"); const result = await callAdmin("bulk_status", { user_ids:ids, status }); await refreshAll(); notify(`Completed: ${result.updated_count || 0}; failed: ${result.failed_count || 0}.`, result.failed_count ? "error" : "success"); }
    catch (error) { notify("Bulk update failed: " + error.message, "error"); }
  }

  function showUser(userId) {
    const user = state.users.find(item => item.id === userId); if (!user) return;
    const drawer = $("umDrawer"), host = $("umDrawerContent"); if (!drawer || !host) return;
    setText("umDrawerTitle", user.full_name || user.email || "View / Edit User");
    host.innerHTML = `
      <div class="um-profile-summary">${avatar(user)}<div><strong>${escapeHTML(user.full_name || "Unnamed member")}</strong><small>${escapeHTML(user.email || "No email")}</small></div></div>
      <form id="umProfileForm" data-user-id="${escapeHTML(user.id)}">
        <div class="um-form-grid">
          <label>Full name<input id="umEditName" maxlength="80" required value="${escapeHTML(user.full_name || "")}"></label>
          <label>Username (@)<input id="umEditUsername" maxlength="30" value="${escapeHTML(user.username || "")}" placeholder="instagram.style_handle"></label>
          <label>Date of Birth<input id="umEditDob" type="date" value="${escapeHTML(user.dob || "")}"></label>
          <label>Gender<select id="umEditGender"><option value="">Select</option><option value="Male" ${user.gender==="Male"?"selected":""}>Male</option><option value="Female" ${user.gender==="Female"?"selected":""}>Female</option><option value="Other" ${user.gender==="Other"?"selected":""}>Other</option></select></label>
          <label>State<input id="umEditState" maxlength="80" value="${escapeHTML(user.state || "")}"></label>
          <label>District<input id="umEditDistrict" maxlength="80" value="${escapeHTML(user.district || "")}"></label>
          <label>Phone (optional)<input id="umEditPhone" maxlength="30" value="${escapeHTML(user.phone || "")}"></label>
          <label>Email address<input value="${escapeHTML(user.email || "")}" disabled></label>
          <label class="um-span-2">Bio<textarea id="umEditBio" maxlength="500" rows="4">${escapeHTML(user.bio || "")}</textarea></label>
        </div>
        <div class="um-profile-meta"><strong>User ID:</strong> ${escapeHTML(user.id)}<br><strong>Full Name:</strong> ${escapeHTML(user.full_name || "—")}<br><strong>Date of Birth:</strong> ${escapeHTML(user.dob || "—")}<br><strong>Gender:</strong> ${escapeHTML(user.gender || "—")}<br><strong>State:</strong> ${escapeHTML(user.state || "—")}<br><strong>District:</strong> ${escapeHTML(user.district || "—")}<br><strong>Role:</strong> ${escapeHTML(roleLabel(asRole(user)))}<br><strong>Account status:</strong> ${state.profileFallback ? "Not available until Edge Function deployment" : statusLabel(user)}<br><strong>Email confirmed:</strong> ${state.profileFallback ? "Not available until Edge Function deployment" : (user.email_confirmed_at ? escapeHTML(formatDate(user.email_confirmed_at)) : "No")}<br><strong>Joined:</strong> ${escapeHTML(formatDate(user.created_at))}<br><strong>Last sign-in:</strong> ${state.profileFallback ? "Not available" : escapeHTML(formatDate(user.last_sign_in_at))}</div>
        <p id="umProfileMessage" class="um-drawer-message" role="status"></p>
        <div class="um-drawer-actions"><button class="um-btn um-btn-primary" type="submit" ${state.profileFallback ? "disabled" : ""}>Save profile</button><button class="um-btn um-btn-outline" type="button" id="umDrawerCancel">Close</button></div>
      </form>`;
    drawer.hidden = false;
    bind("umDrawerCancel", "click", closeDrawer);
    bind("umProfileForm", "submit", saveProfile);
  }

  function closeDrawer() { const drawer = $("umDrawer"); if (drawer) drawer.hidden = true; }
  async function saveProfile(event) {
    event.preventDefault();
    if (state.profileFallback) { const message = $("umProfileMessage"); if (message) message.textContent = "Profile editing requires deployment of the rk-user-admin Edge Function."; return; } const form = event.currentTarget; const userId = form?.dataset.userId; if (!userId) return;
    const patch = { user_id: userId, full_name: $("umEditName")?.value.trim() || "", username: ($("umEditUsername")?.value || "").trim().replace(/^@+/, "").toLowerCase(), dob: ($("umEditDob")?.value || "").trim(), gender: ($("umEditGender")?.value || "").trim(), state: ($("umEditState")?.value || "").trim(), district: ($("umEditDistrict")?.value || "").trim(), phone: $("umEditPhone")?.value.trim() || "", bio: $("umEditBio")?.value.trim() || "" };
    const message = $("umProfileMessage"); if (message) message.textContent = "Saving profile…";
    try { await callAdmin("update_profile", patch); await loadUsers(); await loadActivity(); showUser(userId); notify("Profile updated.", "success"); }
    catch (error) { if (message) message.textContent = error.message; }
  }

  async function verifyEmail(userId) {
    const user = state.users.find(item => item.id === userId); if (!user || user.email_confirmed_at) return;
    if (!window.confirm(`Mark ${user.email || "this user's email"} as verified? Verify the member's identity before continuing.`)) return;
    try { await callAdmin("verify_email", { user_id:userId }); await refreshAll(); notify("Email verification updated.", "success"); }
    catch (error) { notify("Email verification failed: " + error.message, "error"); }
  }

  async function sendReset(userId) {
    const user = state.users.find(item => item.id === userId); if (!user?.email) return;
    if (!window.confirm(`Send a password reset email to ${user.email}?`)) return;
    try {
      const { error } = await state.db.auth.resetPasswordForEmail(user.email, { redirectTo:`${location.origin}/reset-password.html` });
      if (error) throw error;
      // Password reset is a Supabase Auth client action and remains available
      // even while the privileged Edge Function is offline. Audit is best-effort.
      if (!state.profileFallback) {
        try { await callAdmin("record_activity", { activity_action:"password_reset_requested", target_user_id:userId, details:{email:user.email} }); }
        catch (auditError) { console.warn("Password reset audit could not be saved:", auditError); }
      }
      notify(`Password reset email request submitted for ${user.email}.`, "success");
    } catch (error) { notify("Password reset request failed: " + error.message, "error"); }
  }

  async function inviteUser(event) {
    event.preventDefault();
    if (state.profileFallback) { notify("Invitations require deployment of the rk-user-admin Edge Function.", "error"); return; } const full_name = $("umInviteName")?.value.trim() || ""; const email = $("umInviteEmail")?.value.trim().toLowerCase() || "";
    if (!full_name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { notify("Full name और valid email भरें।", "error"); return; }
    try { notify("Invitation भेजा जा रहा है…"); await callAdmin("invite_user", { email, full_name, redirect_to:`${location.origin}/index.html` }); $("umInviteForm")?.reset(); await refreshAll(); notify(`Invitation sent to ${email}. New member starts as Reader.`, "success"); }
    catch (error) { notify("Invitation failed: " + error.message, "error"); }
  }

  async function loadActivity() {
    if (state.profileFallback) { const body = $("umActivityRows"); if (body) body.innerHTML = '<tr><td colspan="4">Activity history requires the rk-user-admin Edge Function.</td></tr>'; return; }
    const body = $("umActivityRows"); if (body) body.innerHTML = '<tr><td colspan="4">Loading activity…</td></tr>';
    const result = await callAdmin("list_activity"); state.activities = Array.isArray(result.activities) ? result.activities : [];
    if (!body) return;
    const names = new Map(state.users.map(user => [user.id, user.full_name || user.email || user.id]));
    body.innerHTML = state.activities.length ? state.activities.map(item => `<tr><td>${escapeHTML(String(item.action || "").replaceAll("_", " "))}</td><td>${escapeHTML(names.get(item.target_user_id) || item.target_user_id || "—")}</td><td><code>${escapeHTML(JSON.stringify(item.details || {}))}</code></td><td>${escapeHTML(formatDate(item.created_at))}</td></tr>`).join("") : '<tr><td class="um-empty" colspan="4">No management activity recorded yet.</td></tr>';
  }

  function exportCSV() {
    const cols = ["id","full_name","username","email","phone","role","email_confirmed_at","last_sign_in_at","created_at","banned_until"];
    const quote = value => `"${String(value ?? "").replaceAll('"','""')}"`;
    const rows = [cols.join(","), ...filteredUsers().map(user => cols.map(key => quote(key === "role" ? asRole(user) : user[key])).join(","))];
    const blob = new Blob(["\ufeff" + rows.join("\r\n")], {type:"text/csv;charset=utf-8"}); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `rk-blogsphere-users-${new Date().toISOString().slice(0,10)}.csv`; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  }

  initialize();
})();
