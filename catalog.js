/* Public catalogue from StyleLoft's owner-managed Supabase database.
   Only the publishable API key is in browser code. RLS protects admin changes. */
(function(){
 "use strict";
 const endpoint="/api/catalog";
 function showBanner(text){
  let b=document.getElementById("styleloftCatalogStatus");
  if(!b){b=document.createElement("div");b.id="styleloftCatalogStatus";b.setAttribute("role","status");b.style.cssText="background:#fff0dd;color:#543b2c;text-align:center;padding:12px 16px;font:600 13px system-ui";document.querySelector(".top")?.after(b);}
  b.textContent=text;
 }
 async function load(){
  // Remove demo catalogue so expired hardcoded prices aren't presented as current.
  P.splice(0,P.length);render();showBanner("Loading the latest StyleLoft products…");
  try{
   const res=await fetch(endpoint,{cache:"no-store",signal:AbortSignal.timeout(10000)});
   if(!res.ok)throw Error("Catalogue unavailable ("+res.status+")");
   const rows=await res.json();
   if(!Array.isArray(rows))throw Error("Invalid catalogue data");
   const products=rows.filter(p=>p&&p.active&&p.id&&p.name&&Number.isFinite(Number(p.price))).map(p=>[
      p.name,Number(p.price),p.category||"Fashion","♡",p.id,p.description||"",Number(p.stock)||0,[...new Set([p.image_url,...(Array.isArray(p.image_urls)?p.image_urls:[])].filter(url=>typeof url==="string"&&/^https:\/\//i.test(url)))].slice(0,10),Array.isArray(p.variants)?p.variants:[]
   ]);
   P.splice(0,P.length,...products);
   for(const p of rows)if(p.id&&p.image_url&&/^https:\/\//i.test(p.image_url))ART[p.id]=p.image_url;
   const categories=[...new Set(products.map(p=>p[2]).filter(c=>c&&c!=="All"))].sort((a,b)=>a.localeCompare(b));
   const filters=["All",...categories];
   allowedFilters.splice(0,allowedFilters.length,...filters);
   if(!allowedFilters.includes(chosen))chosen="All";
   const collectionGrid=document.querySelector("#categories .cats");
   if(collectionGrid){
    collectionGrid.querySelectorAll("[data-dynamic-category]").forEach(node=>node.remove());
    const existing=new Set([...collectionGrid.querySelectorAll("[data-category], .cat strong")].map(node=>(node.dataset.category||node.textContent).trim().toLowerCase()));
    for(const category of categories){
     if(existing.has(category.toLowerCase()))continue;
     const button=document.createElement("button");button.type="button";button.className="cat";
     button.dataset.category=category;button.dataset.dynamicCategory="true";
     const icon=document.createElement("span");icon.textContent="◇";icon.setAttribute("aria-hidden","true");
     const title=document.createElement("strong");title.textContent=category;
     const caption=document.createElement("small");caption.textContent="Explore collection →";
     button.append(icon,title,caption);collectionGrid.append(button);
    }
   }
   for(const [id,count] of Object.entries(cart)){
     const p=bagProducts().find(x=>x[4]===id);
     if(!p||p[6]<=0){delete cart[id];continue;}
     if(count>p[6])cart[id]=p[6];
   }
   persist();
   render();
   const banner=document.getElementById("styleloftCatalogStatus");if(banner)banner.remove();
   if(!products.length)showBanner("The owner is preparing the new collection. Please check back soon.");
  }catch(e){
   render();showBanner("Products are temporarily unavailable. Please contact StyleLoft before placing an order.");
   console.error("StyleLoft catalogue error:",e.message);
  }
 }
 load();
})();
