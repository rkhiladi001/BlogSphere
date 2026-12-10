/* RK BlogSphere Media Gallery: images, video, audio and PDF. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const cfg = window.BLOGSPHERE_CONFIG || {};
  const BUCKET = "gallery-media";
  const LEGACY_BUCKET = "gallery-images";
  const MAX_BYTES = 50 * 1024 * 1024;
  const ALLOWED = new Map([
    ["image/jpeg", "image"], ["image/png", "image"], ["image/webp", "image"], ["image/gif", "image"], ["image/avif", "image"],
    ["video/mp4", "video"], ["video/webm", "video"], ["video/quicktime", "video"],
    ["audio/mpeg", "audio"], ["audio/mp4", "audio"], ["audio/x-m4a", "audio"], ["audio/wav", "audio"], ["audio/x-wav", "audio"], ["audio/ogg", "audio"], ["audio/webm", "audio"], ["audio/aac", "audio"],
    ["application/pdf", "pdf"]
  ]);
  const EXT_TYPES = {jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",gif:"image/gif",avif:"image/avif",mp4:"video/mp4",webm:"video/webm",mov:"video/quicktime",mp3:"audio/mpeg",m4a:"audio/mp4",wav:"audio/wav",ogg:"audio/ogg",aac:"audio/aac",pdf:"application/pdf"};
  const ROLE_CAN_MANAGE = new Set(["editor", "admin", "super_admin"]);
  const ui = {
    total:$("rkg-total-count"), message:$("rkg-message"), grid:$("rkg-grid"), refresh:$("rkg-refresh"),
    panel:$("rkg-upload-panel"), files:$("rkg-files"), upload:$("rkg-upload"), uploadFolder:$("rkg-upload-folder"),
    uploadTitle:$("rkg-upload-title"), progress:$("rkg-upload-progress"), folderPanel:$("rkg-folder-panel"),
    folderName:$("rkg-folder-name"), folderSection:$("rkg-folder-section"), createFolder:$("rkg-create-folder"),
    folderList:$("rkg-folder-list"), folderFilter:$("rkg-folder-filter"), search:$("rkg-search"),
    countLabel:$("rkg-count-label"), viewer:$("rkg-viewer"), viewerTitle:$("rkg-viewer-title"),
    viewerDescription:$("rkg-viewer-description"), viewerStage:$("rkg-viewer-stage"), viewerMeta:$("rkg-viewer-meta"),
    viewerClose:$("rkg-viewer-close"), viewerDownload:$("rkg-viewer-download")
  };
  let db, user = null, role = "guest", items = [], folders = [], activeKind = "all", activeViewerItem = null;

  const setMessage = text => { ui.message.textContent = text; };
  const fileNameSafe = value => String(value || "media").split(/[\\/]/).pop().replace(/[^a-z0-9._ -]/gi,"_").slice(0,120) || "media";
  const bytesText = bytes => { const n=Number(bytes)||0; if(n<1024) return `${n} B`; if(n<1048576) return `${(n/1024).toFixed(0)} KB`; return `${(n/1048576).toFixed(1)} MB`; };
  const folderById = id => folders.find(f => f.id === id);
  const kindIcon = kind => ({image:"▧",video:"▶",audio:"♫",pdf:"PDF"}[kind] || "FILE");
  const kindLabel = kind => ({image:"IMAGE",video:"VIDEO",audio:"AUDIO",pdf:"PDF"}[kind] || "FILE");
  const extOf = name => (String(name||"").split(".").pop()||"").toLowerCase();
  const fileType = file => {
    let mime = String(file.type || "").toLowerCase();
    if (!ALLOWED.has(mime)) mime = EXT_TYPES[extOf(file.name)] || mime;
    return {mime, kind:ALLOWED.get(mime) || null};
  };
  function emptyState(title, detail) {
    const wrap=document.createElement("div"); wrap.className="rkg-empty";
    const h=document.createElement("strong"); h.textContent=title;
    const p=document.createElement("p"); p.textContent=detail;
    wrap.append(h,p); return wrap;
  }
  async function readUser() {
    const {data,error}=await db.auth.getUser(); if(error) throw error;
    user=data?.user||null; role="guest";
    if(user) { const result=await db.from("profiles").select("role").eq("id",user.id).maybeSingle(); if(result.error) throw result.error; role=String(result.data?.role||"reader").toLowerCase(); }
    const canManage=ROLE_CAN_MANAGE.has(role);
    ui.panel.hidden=!canManage; ui.folderPanel.hidden=!canManage;
  }
  function fillFolderSelects() {
    const makeOptions = (includeAll, includeUnsorted) => {
      const frag=document.createDocumentFragment();
      if(includeAll){const o=document.createElement("option");o.value="";o.textContent="All folders";frag.append(o);}
      if(includeUnsorted){const o=document.createElement("option");o.value="";o.textContent="Unsorted / No folder";frag.append(o);}
      folders.forEach(folder=>{const o=document.createElement("option");o.value=folder.id;o.textContent=`${folder.name} · ${folder.section}`;frag.append(o);});
      return frag;
    };
    ui.uploadFolder.replaceChildren(makeOptions(false,true));
    ui.folderFilter.replaceChildren(makeOptions(true,false));
  }
  async function loadFolders() {
    if(!user){folders=[];fillFolderSelects();ui.folderList.replaceChildren();return;}
    const {data,error}=await db.from("gallery_folders").select("id,name,section,created_at").order("name");
    if(error) throw error; folders=data||[]; fillFolderSelects(); renderFolders();
  }
  function renderFolders() {
    ui.folderList.replaceChildren();
    if(!folders.length){ui.folderList.append(emptyState("No folders created","Create folders above to organize gallery content into sections."));return;}
    folders.forEach(folder=>{
      const chip=document.createElement("div");chip.className="rkg-folder-chip";
      const label=document.createElement("span");label.textContent=`${folder.name} · ${folder.section}`;chip.append(label);
      if(ROLE_CAN_MANAGE.has(role)){
        const del=document.createElement("button");del.type="button";del.className="rkg-folder-delete";del.textContent="Delete";del.addEventListener("click",()=>deleteFolder(folder));chip.append(del);
      }
      ui.folderList.append(chip);
    });
  }
  async function createFolder() {
    const name=String(ui.folderName.value||"").trim();const section=ui.folderSection.value;
    if(name.length<2){setMessage("Enter a folder name with at least 2 characters.");return;}
    ui.createFolder.disabled=true;
    try{const {error}=await db.from("gallery_folders").insert({name,section,created_by:user.id});if(error)throw error;ui.folderName.value="";await loadFolders();setMessage("Folder created successfully.");}
    catch(error){setMessage("Folder creation failed: "+(error.message||"Please try again."));}
    finally{ui.createFolder.disabled=false;}
  }
  async function deleteFolder(folder) {
    if(!confirm(`Delete folder “${folder.name}”? Its content will remain in the Gallery as unsorted.`))return;
    try{const {error}=await db.from("gallery_folders").delete().eq("id",folder.id);if(error)throw error;await loadFolders();await loadItems();setMessage("Folder deleted. Its content remains in the Gallery.");}
    catch(error){setMessage("Could not delete folder: "+(error.message||"Please try again."));}
  }
  function filteredItems() {
    const query=String(ui.search.value||"").trim().toLowerCase();const folderId=ui.folderFilter.value;
    return items.filter(item=>{
      const kindMatch=activeKind==="all"||item.media_kind===activeKind;
      const folderMatch=!folderId||item.folder_id===folderId;
      const folder=folderById(item.folder_id);
      const textMatch=!query||`${item.title||""} ${item.file_name||""} ${folder?.name||""}`.toLowerCase().includes(query);
      return kindMatch&&folderMatch&&textMatch;
    });
  }
  function makeCard(item) {
    const card=document.createElement("article");card.className="rkg-media-card";
    const preview=document.createElement("div");preview.className="rkg-media-preview";
    if(item.media_kind==="image"&&item.preview_url){const img=document.createElement("img");img.src=item.preview_url;img.alt=item.title||item.file_name;img.loading="lazy";img.decoding="async";preview.append(img);}
    else {const icon=document.createElement("span");icon.className="rkg-media-icon";icon.textContent=kindIcon(item.media_kind);preview.append(icon);}
    const badge=document.createElement("span");badge.className="rkg-kind-badge";badge.textContent=kindLabel(item.media_kind);preview.append(badge);
    const info=document.createElement("div");info.className="rkg-media-info";
    const h=document.createElement("h3");h.textContent=item.title||item.file_name;h.title=h.textContent;
    const p=document.createElement("p");const folder=folderById(item.folder_id);p.textContent=`${folder?folder.name:"Unsorted"} · ${bytesText(item.file_size)}`;
    info.append(h,p);
    const actions=document.createElement("div");actions.className="rkg-media-actions";
    const add=(label,cls,fn)=>{const b=document.createElement("button");b.type="button";b.className=`rkg-card-action ${cls||""}`;b.textContent=label;b.addEventListener("click",fn);actions.append(b);};
    add("View","primary",()=>openViewer(item));add("Share","",()=>shareItem(item));if(item.is_public)add("Stop Share","danger",()=>stopShare(item));add("Download","",()=>downloadItem(item));
    if(ROLE_CAN_MANAGE.has(role))add("Delete","danger",()=>deleteItem(item));
    card.append(preview,info,actions);return card;
  }
  function render() {
    const visible=filteredItems();ui.grid.replaceChildren();ui.total.textContent=String(items.length);ui.countLabel.textContent=`Showing ${visible.length} of ${items.length}`;
    if(!visible.length){ui.grid.append(emptyState("No content found","Upload media or change the section, folder or search filter."));return;}
    visible.forEach(item=>ui.grid.append(makeCard(item)));
  }
  async function signedUrl(item) {
    const bucket=item.storage_bucket||LEGACY_BUCKET;
    const {data,error}=await db.storage.from(bucket).createSignedUrl(item.storage_path,3600);
    if(error||!data?.signedUrl)throw error||new Error("Could not create a secure media URL.");
    return data.signedUrl;
  }
  async function loadItems() {
    ui.refresh.disabled=true;setMessage("Loading Gallery content...");
    try{
      if(!user){items=[];ui.grid.replaceChildren(emptyState("Sign in to access Gallery","Sign in to view, organize and share your Gallery content."));ui.total.textContent="—";setMessage("Please sign in to access Gallery.");return;}
      const {data,error}=await db.from("gallery_items").select("id,title,description,file_name,storage_bucket,storage_path,mime_type,file_size,media_kind,folder_id,uploaded_by,is_public,share_token,created_at").order("created_at",{ascending:false}).limit(300);
      if(error)throw error;
      const rows=data||[];
      const previews=await Promise.all(rows.map(async item=>{
        if(item.media_kind!=="image")return item;
        try{return {...item,preview_url:await signedUrl(item)};}catch(e){console.warn("Gallery preview unavailable",item.id,e);return item;}
      }));
      items=previews;render();setMessage(items.length?"Gallery content is ready. Open any item in the built-in viewer.":"No Gallery content has been uploaded yet.");
    }catch(error){console.error("Gallery load failed",error);items=[];render();setMessage("Gallery load failed: "+(error.message||"Run the Gallery Media setup SQL and refresh."));}
    finally{ui.refresh.disabled=false;}
  }
  function clearViewer() {
    ui.viewerStage.querySelectorAll("video,audio").forEach(media=>{try{media.pause();media.removeAttribute("src");media.load?.();}catch(_){}});
    ui.viewerStage.replaceChildren();ui.viewer.hidden=true;document.body.style.overflow="";activeViewerItem=null;
  }
  async function openViewer(item) {
    setMessage("Preparing viewer...");
    try{
      const url=await signedUrl(item);activeViewerItem=item;ui.viewerTitle.textContent=item.title||item.file_name;ui.viewerDescription.textContent=item.description||"";ui.viewerMeta.textContent=`${kindLabel(item.media_kind)} · ${bytesText(item.file_size)}`;ui.viewerStage.replaceChildren();
      let element;
      if(item.media_kind==="image"){element=document.createElement("img");element.src=url;element.alt=item.title||item.file_name;}
      else if(item.media_kind==="video"){element=document.createElement("video");element.src=url;element.controls=true;element.playsInline=true;element.preload="metadata";}
      else if(item.media_kind==="audio"){element=document.createElement("audio");element.src=url;element.controls=true;element.preload="metadata";}
      else {element=document.createElement("iframe");element.src=url;element.title=item.title||"PDF viewer";element.loading="lazy";}
      ui.viewerStage.append(element);ui.viewer.hidden=false;document.body.style.overflow="hidden";setMessage("Opened in RK BlogSphere viewer.");
    }catch(error){setMessage("Viewer error: "+(error.message||"Could not open this item."));}
  }
  async function downloadItem(item) {
    try{setMessage("Preparing download...");const {data,error}=await db.storage.from(item.storage_bucket||LEGACY_BUCKET).download(item.storage_path);if(error)throw error;const url=URL.createObjectURL(data);const a=document.createElement("a");a.href=url;a.download=fileNameSafe(item.file_name);document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);setMessage("Download started.");}
    catch(error){setMessage("Download failed: "+(error.message||"Please try again."));}
  }
  async function shareItem(item) {
    try{
      let token=item.share_token;
      if(!item.is_public||!token){token=window.crypto?.randomUUID?.();if(!token)throw new Error("Secure share link could not be generated on this browser.");const {error}=await db.from("gallery_items").update({is_public:true,share_token:token}).eq("id",item.id);if(error)throw error;item.is_public=true;item.share_token=token;}
      const url=new URL(`gallery-view.html?share=${encodeURIComponent(token)}`,location.href).href;
      if(navigator.share){try{await navigator.share({title:item.title||item.file_name,text:"Shared from RK BlogSphere Gallery",url});setMessage("Share link opened.");return;}catch(e){if(e.name==="AbortError")return;}}
      if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);setMessage("Public share link copied. Anyone with the link can view this item.");}
      else {window.prompt("Copy this Gallery share link:",url);setMessage("Share link is ready.");}
    }catch(error){setMessage("Share link failed: "+(error.message||"Please try again."));}
  }
  async function stopShare(item) {
    if(!confirm(`Disable the public share link for “${item.title||item.file_name}”?`))return;
    try{
      const {error}=await db.from("gallery_items").update({is_public:false,share_token:null}).eq("id",item.id);
      if(error)throw error;item.is_public=false;item.share_token=null;render();setMessage("Public share link disabled.");
    }catch(error){setMessage("Could not disable share link: "+(error.message||"Please try again."));}
  }
  async function deleteItem(item) {
    if(!confirm(`Delete “${item.title||item.file_name}” from the Gallery?`))return;
    try{
      const {error:rowError}=await db.from("gallery_items").delete().eq("id",item.id);if(rowError)throw rowError;
      const {error:fileError}=await db.storage.from(item.storage_bucket||BUCKET).remove([item.storage_path]);if(fileError)console.warn("Media row deleted but storage cleanup failed",fileError);
      items=items.filter(x=>x.id!==item.id);render();setMessage("Gallery item deleted.");
    }catch(error){setMessage("Delete failed: "+(error.message||"Please try again."));}
  }
  async function uploadFiles() {
    const files=Array.from(ui.files.files||[]);if(!files.length){setMessage("Select image, video, audio or PDF files first.");return;}
    if(!user||!ROLE_CAN_MANAGE.has(role)){setMessage("Only Editors, Admins and Super Admins can upload Gallery content.");return;}
    const invalid=files.map(file=>({file,...fileType(file)})).find(x=>!x.kind||x.file.size<=0||x.file.size>MAX_BYTES);
    if(invalid){setMessage(`Unsupported file or file exceeds 50 MB: ${invalid.file.name}`);return;}
    ui.upload.disabled=true;ui.files.disabled=true;ui.progress.textContent="Upload started...";let done=0;const folderId=ui.uploadFolder.value||null;const customTitle=String(ui.uploadTitle.value||"").trim();
    try{
      for(const file of files){const {mime,kind}=fileType(file);const ext=extOf(file.name).replace(/[^a-z0-9]/g,"")||"bin";const path=`${user.id}/${Date.now()}-${window.crypto?.randomUUID?.()||Math.random().toString(16).slice(2)}.${ext}`;
        ui.progress.textContent=`Uploading ${done+1}/${files.length}: ${file.name}`;
        const upload=await db.storage.from(BUCKET).upload(path,file,{cacheControl:"3600",upsert:false,contentType:mime});if(upload.error)throw upload.error;
        const insert=await db.from("gallery_items").insert({title:customTitle||file.name.replace(/\.[^.]+$/,"").slice(0,120),description:"",file_name:fileNameSafe(file.name),storage_bucket:BUCKET,storage_path:path,mime_type:mime,file_size:file.size,media_kind:kind,folder_id:folderId,uploaded_by:user.id});
        if(insert.error){await db.storage.from(BUCKET).remove([path]);throw insert.error;}done++;
      }
      ui.files.value="";ui.uploadTitle.value="";ui.progress.textContent=`${done} file(s) uploaded.`;await loadItems();
    }catch(error){console.error("Gallery upload failed",error);ui.progress.textContent="Upload error.";setMessage("Upload failed: "+(error.message||"Check Storage bucket and RLS policies."));await loadItems();}
    finally{ui.upload.disabled=false;ui.files.disabled=false;}
  }
  function requireLogin(){try{localStorage.setItem("rkb_auth_return_to","gallery.html");}catch(_){}location.href="login.html?mode=login";}
  async function init(){
    if(!window.supabase?.createClient||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY){setMessage("Supabase is not configured. Check config.js.");ui.grid.append(emptyState("Gallery is not connected","Check Supabase URL and public key."));return;}
    db=typeof window.getRKSupabaseClient==="function"?window.getRKSupabaseClient():(window.RK_SUPABASE_CLIENT||=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY));
    try{await readUser();if(!user){requireLogin();return;}await Promise.all([loadFolders(),loadItems()]);}
    catch(error){console.error(error);setMessage("Could not initialize Gallery: "+(error.message||"Please refresh."));}
  }
  ui.refresh.addEventListener("click",async()=>{try{await Promise.all([loadFolders(),loadItems()]);}catch(e){setMessage(e.message||"Refresh failed.");}});
  ui.upload.addEventListener("click",uploadFiles);ui.createFolder.addEventListener("click",createFolder);
  ui.search.addEventListener("input",render);ui.folderFilter.addEventListener("change",render);
  document.querySelectorAll(".rkg-filter").forEach(button=>button.addEventListener("click",()=>{activeKind=button.dataset.kind||"all";document.querySelectorAll(".rkg-filter").forEach(b=>{const active=b===button;b.classList.toggle("is-active",active);b.setAttribute("aria-pressed",String(active));});render();}));
  ui.viewerClose.addEventListener("click",clearViewer);ui.viewer.addEventListener("click",e=>{if(e.target===ui.viewer)clearViewer();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!ui.viewer.hidden)clearViewer();});
  ui.viewerDownload.addEventListener("click",()=>{if(activeViewerItem)downloadItem(activeViewerItem);});
  init();
})();
