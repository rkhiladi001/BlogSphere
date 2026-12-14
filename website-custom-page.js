(() => {
  "use strict";
  const root=document.getElementById("rkbCustomPageRoot");
  const cfg=window.BLOGSPHERE_CONFIG||{};
  const db=typeof window.getRKSupabaseClient==="function"?window.getRKSupabaseClient():(window.supabase&&cfg.SUPABASE_URL&&cfg.SUPABASE_ANON_KEY?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null);
  const slug=new URLSearchParams(location.search).get("slug")||"";
  if(!root)return;
  const show=(message)=>{root.className="rkb-custom-page-status";root.textContent=message;};
  async function load(){
    if(!db){show("Website connection is not configured.");return;}
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(slug)){show("This page address is invalid.");return;}
    try{
      const {data,error}=await db.rpc("get_public_custom_page",{p_slug:slug});
      if(error)throw error;
      if(!data){show("This page is unavailable or has not been published.");return;}
      root.className="rkb-custom-page";root.replaceChildren();
      const h=document.createElement("h1");h.textContent=data.title||"";
      const summary=document.createElement("p");summary.className="summary";summary.textContent=data.summary||"";
      const body=document.createElement("div");body.className="body";body.textContent=data.content||"";
      root.append(h,summary,body);document.title=(data.title||"RK BLOGSPHERE")+" | RK BLOGSPHERE";
      let meta=document.querySelector('meta[name="description"]');if(!meta){meta=document.createElement("meta");meta.name="description";document.head.appendChild(meta);}meta.content=data.summary||data.title||"RK BLOGSPHERE";
    }catch(error){console.error(error);show("Could not load this page. Please try again later.");}
  }
  load();
})();
