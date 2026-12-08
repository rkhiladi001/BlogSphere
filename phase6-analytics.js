
/* RK BlogSphere - Phase 6 Analytics */

(() => {
  "use strict";

  const message = document.getElementById("p6Message");
  const dashboard = document.getElementById("p6Dashboard");
  const refreshButton = document.getElementById("p6Refresh");

  let db = null;

  function showMessage(text) {
    if (message) message.textContent = text;
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function numberFormat(value) {
    return Number(value || 0).toLocaleString();
  }

  function getStatus(post) {
    return String(post.status || post.state || "Unknown");
  }

  function getViews(post) {
    return Number(post.views || post.view_count || post.total_views || 0);
  }

  function getTitle(post) {
    return post.title || post.name || "Untitled";
  }

  async function initClient() {
    const cfg = window.BLOGSPHERE_CONFIG || {};

    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
      throw new Error("Supabase config.js is missing.");
    }

    if (!window.supabase || !window.supabase.createClient) {
      throw new Error("Supabase library failed to load.");
    }

    db = typeof window.getRKSupabaseClient === 'function'
      ? window.getRKSupabaseClient()
      : (window.RK_SUPABASE_CLIENT ||= window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY));
  }

  async function verifyAdmin() {
    const { data: authData, error: authError } =
      await db.auth.getUser();

    if (authError || !authData.user) {
      throw new Error("Please login to access this dashboard.");
    }

    const user = authData.user;

    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      throw new Error("Unable to verify your account role.");
    }

    const role = String(profile?.role || "").toLowerCase();

    if (role !== "super_admin") {
      throw new Error("Access denied. Super Admin only.");
    }

    setText("p6Role", "Verified Super Admin");

    return user;
  }

  async function fetchTable(table) {
    const result = await db.from(table).select("*");

    if (result.error) {
      console.warn("Phase 6 table:", table, result.error.message);
      return null;
    }

    return result.data || [];
  }

  async function loadAnalytics() {
    if (!db) {
      await initClient();
    }

    await verifyAdmin();

    setText("p6Connection", "Connected");

    const [posts, profiles, comments, likes] = await Promise.all([
      fetchTable("posts"),
      fetchTable("profiles"),
      fetchTable("comments"),
      fetchTable("likes")
    ]);

    const postList = posts || [];
    const profileList = profiles || [];
    const commentList = comments || [];
    const likeList = likes || [];

    const published = postList.filter(post =>
      getStatus(post).toLowerCase() === "published"
    );

    const views = postList.reduce(
      (sum, post) => sum + getViews(post),
      0
    );

    setText("p6Posts", numberFormat(postList.length));
    setText("p6Published", numberFormat(published.length));
    setText("p6Users", numberFormat(profileList.length));
    setText("p6Comments", numberFormat(commentList.length));
    setText("p6Views", numberFormat(views));
    setText("p6Likes", numberFormat(likeList.length));

    renderRecentPosts(postList);

    setText("p6Time", new Date().toLocaleString());

    dashboard.hidden = false;

    showMessage("Analytics successfully loaded.");
  }

  function renderRecentPosts(posts) {
    const tbody = document.getElementById("p6RecentPosts");

    if (!tbody) return;

    const sorted = [...posts].sort((a, b) => {
      const dateA = new Date(
        a.created_at || a.updated_at || 0
      ).getTime();

      const dateB = new Date(
        b.created_at || b.updated_at || 0
      ).getTime();

      return dateB - dateA;
    }).slice(0, 10);

    if (!sorted.length) {
      tbody.innerHTML =
        '<tr><td colspan="3">No articles found.</td></tr>';
      return;
    }

    tbody.replaceChildren();

    sorted.forEach(post => {
      const tr = document.createElement("tr");

      const titleCell = document.createElement("td");
      titleCell.textContent = getTitle(post);

      const statusCell = document.createElement("td");
      statusCell.textContent = getStatus(post);

      const viewsCell = document.createElement("td");
      viewsCell.textContent = numberFormat(getViews(post));

      tr.append(titleCell, statusCell, viewsCell);
      tbody.appendChild(tr);
    });
  }

  async function refresh() {
    if (refreshButton) refreshButton.disabled = true;

    dashboard.hidden = true;
    setText("p6Connection", "Checking...");
    setText("p6Role", "Checking...");
    showMessage("Loading analytics...");

    try {
      await loadAnalytics();
    } catch (error) {
      console.error("Phase 6:", error);

      setText("p6Connection", db ? "Connected" : "Not connected");

      showMessage(error.message || "Failed to load dashboard.");
    } finally {
      if (refreshButton) refreshButton.disabled = false;
    }
  }

  if (refreshButton) {
    refreshButton.addEventListener("click", refresh);
  }

  refresh();
})();
