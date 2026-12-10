/* Public share viewer for RK BlogSphere Gallery items. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);const cfg=window.BLOGSPHERE_CONFIG||{};
  const title=$("rkg-share-title"),description=$("rkg-share-description"),content=$("rkg-share-content"),meta=$("rkg-share-meta");
  const token=new URLSearchParams(location.search).get("share");
  function error(message){title.textContent="Shared content unavailable";description.textContent=message;content.textContent="This Gallery share link may have been disabled or removed.";meta.textContent="RK BlogSphere";}
  async function init(){
    if(!token){error("This share link is incomplete.");return;}
    if(!window.supabase?.createClient||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY){error("The media viewer is not connected.");return;}
    try{
      const db=typeof window.getRKSupabaseClient==="function"?window.getRKSupabaseClient():window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
      const {data,error:rpcError}=await db.rpc("get_rkb_gallery_shared_item",{p_share_token:token});
      if(rpcError)throw rpcError;if(!data){error("The owner may have disabled sharing.");return;}
      title.textContent=data.title||data.file_name||"Shared media";description.textContent=data.description||"This item was shared from the RK BlogSphere Gallery.";
      const {data:signed,error:urlError}=await db.storage.from(data.storage_bucket).createSignedUrl(data.storage_path,1800);
      if(urlError||!signed?.signedUrl)throw urlError||new Error("Secure media URL unavailable.");
      let el;if(data.media_kind==="image"){el=document.createElement("img");el.src=signed.signedUrl;el.alt=title.textContent;}
      else if(data.media_kind==="video"){el=document.createElement("video");el.src=signed.signedUrl;el.controls=true;el.playsInline=true;el.preload="metadata";}
      else if(data.media_kind==="audio"){el=document.createElement("audio");el.src=signed.signedUrl;el.controls=true;el.preload="metadata";}
      else if(data.media_kind==="pdf"){el=document.createElement("iframe");el.src=signed.signedUrl;el.title=title.textContent;}
      else throw new Error("This media format is not supported.");
      content.replaceChildren(el);meta.textContent=`${String(data.media_kind||"media").toUpperCase()} · Shared from RK BlogSphere`;
    }catch(e){console.error("Public gallery share failed",e);error(e.message||"Unable to open this item.");}
  }
  init();
})();
