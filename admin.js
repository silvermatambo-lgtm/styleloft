import {createClient} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.0/+esm";
const SUPABASE_URL="https://eojkepvidtzougqlqslj.supabase.co";
const KEY="sb_publishable_WHlbUf22eRqemereTYHwbw_oZDOfg1P";
const db=createClient(SUPABASE_URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
let user=null,products=[],editing=null,loaded=false, gallery=[], savingProduct=false, categories=[];
const errorMessage=e=>e?.message||"Something went wrong; please retry.";
function message(id,text,error=false){$(id).innerHTML="";if(!text)return;const div=document.createElement("div");div.className="msg "+(error?"error":"success");div.textContent=text;$(id).append(div);}
function screen(name){$("loading").hidden=true;for(const n of ["authArea","claimArea","dashboard"])$(n).hidden=n!==name;$("dashboard").style.display=name==="dashboard"?"block":"none";$("signOut").hidden=name==="authArea";}
function safe(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
const money=n=>"R "+Number(n||0).toFixed(2);
async function refreshAuth(){
  const {data:{user:u},error}=await db.auth.getUser();
  user=error?null:u;
  if(!user){$("who").textContent="";screen("authArea");return;}
  $("who").textContent=user.email||"Signed in";
  const {data, error:roleError}=await db.from("styleloft_admins").select("user_id").eq("user_id",user.id).maybeSingle();
  if(roleError){screen("claimArea");message("claimMsg","Unable to verify your admin role: "+errorMessage(roleError),true);return;}
  if(!data){screen("claimArea");return;}
  screen("dashboard");await loadProducts();
}
async function loadProducts(){
 message("dashboardMsg","");
 const {data,error}=await db.from("styleloft_products").select("*").order("sort_order",{ascending:true}).order("created_at",{ascending:false});
 if(error){message("dashboardMsg","Could not load products: "+errorMessage(error),true);return;}
 products=data||[];loaded=true;render();await loadCategories();
}
function render(){
 $("totalStat").textContent=products.length;$("activeStat").textContent=products.filter(p=>p.active).length;$("lowStat").textContent=products.filter(p=>p.stock===0).length;
 const q=$("search").value.trim().toLowerCase(),f=$("filter").value;
 const rows=products.filter(p=>(f==="all"||(f==="active"?p.active:!p.active))&&(!q||(p.name+" "+p.category+" "+p.description).toLowerCase().includes(q)));
 $("productGrid").innerHTML=rows.map(p=>'<article class="item"><img loading="lazy" src="'+safe(p.image_url||"/styleloft-boutique-hero.jpg")+'" alt="'+safe(p.name)+'"><div class="item-content"><div class="item-meta">'+safe(p.category)+'</div><h3>'+safe(p.name)+'</h3><div class="item-price">'+money(p.price)+'</div><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="pill '+(p.active?"":"off")+'">'+(p.active?"Published":"Hidden")+'</span><span class="item-meta">Stock: '+p.stock+' · '+(p.variants?.length? p.variants.length+" variants · ":"")+''+(p.image_urls?.length|| (p.image_url?1:0))+' photos</span></div><div class="actions"><button type="button" class="secondary" data-edit="'+safe(p.id)+'">Edit</button><button type="button" class="secondary" data-toggle="'+safe(p.id)+'">'+(p.active?"Hide":"Publish")+'</button></div></div></article>').join("")||'<p>No products match your search. Use “Add product” to create one.</p>';
}
const defaultCategories=["Handbags","Jewellery","Elevated Accents","Social Living","Fashion","Accessories","Other"];
const newCategoryValue="__new_category__";
function categoryName(value){return String(value??"").trim().replace(/\s+/g," ");}
function categoryKey(value){return categoryName(value).toLowerCase();}
function categoryChoices(current=""){
 const values=new Map();
 for(const raw of [...defaultCategories,...categories,...products.map(p=>p.category),current]){
  const name=categoryName(raw),key=categoryKey(name);
  if(name&&key!=="all"&&key!==newCategoryValue&&!values.has(key))values.set(key,name);
 }
 return [...values.values()];
}
async function loadCategories(){
 const {data,error}=await db.from("styleloft_categories").select("name").order("name");
 if(error){message("categoryMsg","Could not load saved categories: "+errorMessage(error),true);return;}
 categories=(data||[]).map(c=>c.name);
 $("categoryList").replaceChildren(...categoryChoices().map(name=>{const tag=document.createElement("span");tag.className="pill";tag.textContent=name;return tag;}));
}
async function saveCategory(raw){
 const name=categoryName(raw),key=categoryKey(name);
 if(!name||name.length>100||key==="all"||key===newCategoryValue)throw Error("Enter a category name of 1–100 characters. All is reserved.");
 const existing=categoryChoices().find(c=>categoryKey(c)===key);
 if(existing)return existing;
 const {error}=await db.from("styleloft_categories").insert({name});
 if(error){if(error.code==="23505"){await loadCategories();const match=categoryChoices().find(c=>categoryKey(c)===key);if(match)return match;}throw error;}
 categories.push(name);await loadCategories();return name;
}
$("categoryForm").addEventListener("submit",async e=>{
 e.preventDefault();const b=e.target.querySelector("button");b.disabled=true;
 try{const name=await saveCategory($("categoryName").value);$("categoryName").value="";message("categoryMsg",name+" is available in the product editor.");}
 catch(err){message("categoryMsg",errorMessage(err),true);}finally{b.disabled=false;}
});
function addVariant(v={}){
 const box=document.createElement("div");box.className="fields";box.style.cssText="border:1px solid #ead8ce;padding:12px;border-radius:8px;margin-bottom:10px";
 box.dataset.variantId=v.id||crypto.randomUUID();
 box.innerHTML='<label>Variation name *<input class="vName" required maxlength="120" placeholder="e.g. Black / Medium"></label><label>Price (R) *<input class="vPrice" type="number" required min="0" max="99999999" step="0.01"></label><label>Stock *<input class="vStock" type="number" required min="0" max="1000000" step="1"></label><button class="secondary" type="button">Remove variation</button>';
 box.querySelector(".vName").value=v.name||"";
 box.querySelector(".vPrice").value=v.price??$("pPrice").value;
 box.querySelector(".vStock").value=v.stock??0;
 box.querySelector("button").onclick=()=>{if(savingProduct)return;box.remove();syncVariations();};
 box.addEventListener("input",syncVariations);$("variantsEditor").append(box);syncVariations();
}
function syncVariations(){
 const rows=[...$("variantsEditor").children], enabled=rows.length>0;
 $("pPrice").readOnly=enabled;$("pStock").readOnly=enabled;$("pStock").max=enabled?50000000:1000000;
 if(enabled){
  $("pPrice").value=Math.min(...rows.map(b=>Number(b.querySelector(".vPrice").value)||0));
  $("pStock").value=rows.reduce((sum,b)=>sum+(Number(b.querySelector(".vStock").value)||0),0);
 }
 $("addVariant").disabled=savingProduct||rows.length>=50;
}
function readVariants(){
 const names=new Set();
 return [...$("variantsEditor").children].map(b=>{
  const name=categoryName(b.querySelector(".vName").value),price=Number(b.querySelector(".vPrice").value),stock=Number(b.querySelector(".vStock").value);
  if(!name||name.length>120||names.has(name.toLowerCase()))throw Error("Each variation needs a unique name.");
  if(!Number.isFinite(price)||price<0||price>99999999||!Number.isSafeInteger(stock)||stock<0||stock>1000000)throw Error("Enter a valid variation price and stock.");
  names.add(name.toLowerCase());return {id:b.dataset.variantId,name,price:Math.round(price*100)/100,stock};
 });
}
$("addVariant").onclick=()=>{if(!savingProduct&&$("variantsEditor").children.length<50)addVariant();};
function syncCategoryField(focus=false){
 const custom=$("pCategory").value===newCategoryValue;
 $("newCategoryField").style.display=custom?"":"none";
 $("pNewCategory").disabled=!custom;$("pNewCategory").required=custom;
 if(focus&&custom)$("pNewCategory").focus();
}
function fillCategories(current){
 const select=$("pCategory"),choices=categoryChoices(current);
 select.replaceChildren(...choices.map(name=>new Option(name,name)),new Option("+ Add new category",newCategoryValue));
 const match=choices.find(name=>categoryKey(name)===categoryKey(current));
 select.value=match||choices[0]||newCategoryValue;
 $("pNewCategory").value="";syncCategoryField();
}
function selectedCategory(){
 const name=categoryName($("pCategory").value===newCategoryValue?$("pNewCategory").value:$("pCategory").value);
 const key=categoryKey(name);
 if(!name||name.length>100||key==="all"||key===newCategoryValue)throw Error("Enter a category name of 1–100 characters. “All” is reserved for the storefront filter.");
 return categoryChoices().find(existing=>categoryKey(existing)===key)||name;
}
$("pCategory").addEventListener("change",()=>syncCategoryField(true));
function openEditor(p){
 editing=p?.id||null;
 $("editorTitle").textContent=p?"Edit product":"Add product";
 $("pName").value=p?.name||"";
 fillCategories(p?.category||"Handbags");
 $("pPrice").value=p?.price??"";
 $("pStock").value=p?.stock??0;
 $("variantsEditor").replaceChildren();for(const v of (p?.variants||[]))addVariant(v);syncVariations();
 $("pOrder").value=p?.sort_order??100;
 $("pDescription").value=p?.description||"";
 clearGallery();gallery=[...new Set([p?.image_url,...(Array.isArray(p?.image_urls)?p.image_urls:[])].filter(x=>typeof x==="string"&&/^https:\/\//i.test(x)))].slice(0,10).map(url=>({url}));$("pImage").value="";
 $("pFile").value="";
 $("pActive").checked=Boolean(p?.active);
 $("pFeatured").checked=Boolean(p?.featured);
 $("delete").hidden=!p;
 renderGallery();
 message("editMsg","");
 $("editorWrap").classList.add("open");document.body.style.overflow="hidden";$("pName").focus();
}
function closeEditor(force=false){if(savingProduct&&force!==true)return;clearGallery();$("editorWrap").classList.remove("open");document.body.style.overflow="";}
function slug(s){let r=s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,65);return r.length>=2?r:"product";}
async function optimize(file){
 if(file.size<=2.5*1024*1024||file.type==="image/gif")return file;
 try{
   const bitmap=await createImageBitmap(file);const max=1800,ratio=Math.min(1,max/Math.max(bitmap.width,bitmap.height));
   const canvas=document.createElement("canvas");canvas.width=Math.round(bitmap.width*ratio);canvas.height=Math.round(bitmap.height*ratio);
   canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",0.84));
   if(blob&&blob.size<file.size)return new File([blob],"styleloft-photo.webp",{type:"image/webp"});
 }catch{}
 return file;
}
async function upload(file){
 if(!file)return $("pImage").value.trim();
 const types=["image/jpeg","image/png","image/webp","image/gif"];
 if(!types.includes(file.type))throw Error("Please use JPG, PNG, WebP or GIF images.");
 const prepared=await optimize(file);
 if(prepared.size>8*1024*1024)throw Error("Photo exceeds 8MB. Please choose a smaller image.");
 const ext=prepared.type==="image/png"?"png":prepared.type==="image/gif"?"gif":prepared.type==="image/webp"?"webp":"jpg";
 const path="products/"+crypto.randomUUID()+"."+ext;
 const {error}=await db.storage.from("styleloft-product-images").upload(path,prepared,{contentType:prepared.type,upsert:false,cacheControl:"3600"});
 if(error)throw error;
 return db.storage.from("styleloft-product-images").getPublicUrl(path).data.publicUrl;
}
$("authForm").addEventListener("submit",async e=>{
 e.preventDefault();$("authSubmit").disabled=true;message("authMsg","");
 const email=$("email").value.trim().toLowerCase(),password=$("password").value;
 try{
  const {error}=await db.auth.signInWithPassword({email,password});if(error)throw error;
  await refreshAuth();
 }catch(err){const msg=errorMessage(err);message("authMsg",/email not confirmed/i.test(msg)?"Your owner account is registered but email confirmation is pending. Select Resend verification email or contact WebDevPro for account activation.":mailFailure(err),true);}finally{$("authSubmit").disabled=false;}
});
$("register").onclick=async()=>{
 const email=$("email").value.trim().toLowerCase(),password=$("password").value;
 const setupCode=$("ownerSignupCode").value.trim();
 if(!email||password.length<8){message("authMsg","Enter your email and a strong password of at least eight characters first.",true);return;}
 if(setupCode.length<30){message("authMsg","Enter the private one-time owner setup code supplied by WebDevPro. It is required only when creating the first owner account.",true);return;}
 $("register").disabled=true;
 try{
  // The server validates this one-time code and atomically assigns the first
  // authorised new account admin permissions; all other signups are rejected.
  const {error,data}=await db.auth.signUp({
   email,password,
   options:{emailRedirectTo:"https://www.styleloft.co.za/admin.html",data:{styleloft_owner_setup_code:setupCode}}
  });
  if(error)throw error;
  $("ownerSignupCode").value="";
  message("authMsg",data.session?
   "Your owner account has been created and granted administrator access. Opening your dashboard…" :
   "If your registration was accepted, your first owner account has been granted administrator access. If email confirmation is required by Supabase, confirm the email before logging in. You will not need another admin setup step.");
  if(data.session)await refreshAuth();
 }catch(error){message("authMsg","Owner registration was not completed. "+mailFailure(error)+" If the account has already been claimed, contact WebDevPro.",true);}
 finally{$("register").disabled=false;}
};
// The project must have production SMTP and Supabase URL Configuration enabled
// before verification and recovery mail can be delivered to the shop owner.
function mailFailure(error){
 const msg=errorMessage(error);
 if(/email address not authorized|smtp|sending.*email|email.*send|email.*rate limit/i.test(msg))
   return msg+" — The store's verification email service is not ready. Please contact WebDevPro; do not create another account.";
 return msg;
}
$("resend").onclick=async()=>{
 const email=$("email").value.trim().toLowerCase();
 if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){message("authMsg","Enter your registered email address first.",true);return;}
 const btn=$("resend");btn.disabled=true;
 try{
  const {error}=await db.auth.resend({type:"signup",email,options:{emailRedirectTo:"https://www.styleloft.co.za/admin.html"}});
  message("authMsg",error?mailFailure(error):"If this email has an unconfirmed registration, a new verification email has been requested. Check Inbox and Spam/Junk.",!!error);
 }catch(err){message("authMsg",mailFailure(err),true);}finally{btn.disabled=false;}
};
$("reset").onclick=async()=>{
 const email=$("email").value.trim().toLowerCase();if(!email){message("authMsg","Enter your email address first.",true);return;}
 const btn=$("reset");btn.disabled=true;
 try{const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:"https://www.styleloft.co.za/admin.html"});
 message("authMsg",error?mailFailure(error):"If this address is registered, a password reset email has been requested. Check Inbox and Spam/Junk.",Boolean(error));}
 catch(err){message("authMsg",mailFailure(err),true);}finally{btn.disabled=false;}
};
db.auth.onAuthStateChange((event,session)=>{
 if(event==="PASSWORD_RECOVERY"){const p=prompt("Enter a new password (at least 8 characters):");if(p?.length>=8)db.auth.updateUser({password:p}).then(({error})=>message("authMsg",error?errorMessage(error):"Password updated. Sign in again.",Boolean(error)));}
});
$("signOut").onclick=async()=>{await db.auth.signOut();user=null;screen("authArea");};
$("addNew").onclick=()=>openEditor(null);
$("cancel").onclick=$("cancel2").onclick=closeEditor;
$("editorWrap").addEventListener("click",e=>{if(e.target===$("editorWrap"))closeEditor();});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeEditor();});
$("search").addEventListener("input",render);$("filter").addEventListener("change",render);
$("refresh").onclick=loadProducts;
$("productGrid").addEventListener("click",async e=>{
 const target=e.target.closest("[data-edit],[data-toggle]");if(!target)return;
 const id=target.dataset.edit||target.dataset.toggle,p=products.find(x=>x.id===id);if(!p)return;
 if(target.dataset.edit){openEditor(p);return;}
 target.disabled=true;const {error}=await db.from("styleloft_products").update({active:!p.active}).eq("id",id);
 target.disabled=false;if(error)message("dashboardMsg",errorMessage(error),true);else await loadProducts();
});
function clearGallery(){for(const item of gallery)if(item.preview)URL.revokeObjectURL(item.preview);gallery=[];}
function renderGallery(){
 $("galleryCount").textContent=gallery.length+" / 10";
 $("galleryEditor").replaceChildren();
 gallery.forEach((item,i)=>{
  const card=document.createElement("div");card.style.cssText="border:1px solid #ead8ce;border-radius:10px;padding:7px;min-width:0";
  const img=document.createElement("img");img.src=item.url||item.preview;img.alt="Product photo "+(i+1);img.style.cssText="width:100%;height:110px;object-fit:cover;border-radius:6px";card.append(img);
  const caption=document.createElement("div");caption.className="muted";caption.textContent=i===0?"Main photo":"Photo "+(i+1);card.append(caption);
  const controls=document.createElement("div");controls.style.cssText="display:flex;flex-wrap:wrap;gap:4px;margin-top:5px";
  const button=(label,fn)=>{const b=document.createElement("button");b.type="button";b.className="secondary";b.style.cssText="padding:5px;font-size:11px";b.textContent=label;b.disabled=savingProduct;b.onclick=fn;controls.append(b);};
  if(i>0)button("Make main",()=>{gallery.unshift(gallery.splice(i,1)[0]);renderGallery();});
  if(i>0)button("←",()=>{[gallery[i-1],gallery[i]]=[gallery[i],gallery[i-1]];renderGallery();});
  if(i<gallery.length-1)button("→",()=>{[gallery[i+1],gallery[i]]=[gallery[i],gallery[i+1]];renderGallery();});
  button("Remove",()=>{const removed=gallery.splice(i,1)[0];if(removed.preview)URL.revokeObjectURL(removed.preview);renderGallery();});
  card.append(controls);$("galleryEditor").append(card);
 });
 $("pFile").disabled=savingProduct||gallery.length>=10;$("addImageUrl").disabled=savingProduct||gallery.length>=10;$("pImage").disabled=savingProduct||gallery.length>=10;
}
$("pFile").addEventListener("change",e=>{
 const files=Array.from(e.target.files||[]);e.target.value="";
 if(savingProduct)return;
 if(gallery.length+files.length>10){message("editMsg","Maximum 10 photos per product. Remove a photo or select fewer files.",true);return;}
 const types=["image/jpeg","image/png","image/webp","image/gif"];
 if(files.some(f=>!types.includes(f.type))){message("editMsg","Use JPG, PNG, WebP or GIF files.",true);return;}
 for(const file of files)gallery.push({file,preview:URL.createObjectURL(file)});
 message("editMsg","");renderGallery();
});
function addImageUrl(){if(savingProduct)return;const url=$("pImage").value.trim();if(!/^https:\/\/[^\s]+$/i.test(url)){message("editMsg","Enter a valid HTTPS photo URL.",true);return;}if(gallery.length>=10){message("editMsg","Maximum 10 photos.",true);return;}if(gallery.some(x=>x.url===url)){message("editMsg","That photo is already in the gallery.",true);return;}gallery.push({url});$("pImage").value="";message("editMsg","");renderGallery();}
$("addImageUrl").onclick=addImageUrl;
$("pImage").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();addImageUrl();}});
$("productForm").addEventListener("submit",async e=>{
 e.preventDefault();if(savingProduct)return;if($("pImage").value.trim()){message("editMsg","Select Add URL to include the entered image before saving.",true);return;}const b=$("save");b.disabled=true;savingProduct=true;syncVariations();$("delete").disabled=true;renderGallery();message("editMsg","");
 try{
  const name=$("pName").value.trim(),price=Number($("pPrice").value),stock=Number($("pStock").value),order=Number($("pOrder").value)||100;
  if(!name||!Number.isFinite(price)||price<0||!Number.isSafeInteger(stock)||stock<0)throw Error("Enter a valid name, price and non-negative whole-number stock.");
  const variants=readVariants();
  const category=await saveCategory(selectedCategory());
  if(gallery.length>10)throw Error("Maximum 10 photos.");for(let i=0;i<gallery.length;i++){const item=gallery[i];if(!item.url){$("galleryProgress").textContent="Uploading photo "+(i+1)+" of "+gallery.length+"…";item.url=await upload(item.file);}}const image_urls=gallery.map(item=>item.url);const image_url=image_urls[0]||"";
  const record={name,category,variants,price:Math.round(price*100)/100,stock,description:$("pDescription").value.trim(),image_url,image_urls,active:$("pActive").checked,featured:$("pFeatured").checked,sort_order:order};
  if(editing){const {error}=await db.from("styleloft_products").update(record).eq("id",editing);if(error)throw error;}
  else{const id=slug(name)+"-"+crypto.randomUUID().slice(0,8);const {error}=await db.from("styleloft_products").insert({id,...record});if(error)throw error;}
  closeEditor(true);await loadProducts();message("dashboardMsg","Product saved. Your storefront will show the latest details when refreshed.");
 }catch(err){message("editMsg",errorMessage(err),true);}finally{savingProduct=false;syncVariations();b.disabled=false;$("delete").disabled=false;$("galleryProgress").textContent="";renderGallery();}
});
$("delete").onclick=async()=>{
 if(!editing||!confirm("Permanently delete this product? You can hide it instead to keep its details."))return;
 $("delete").disabled=true;const {error}=await db.from("styleloft_products").delete().eq("id",editing);
 $("delete").disabled=false;
 if(error){message("editMsg",errorMessage(error),true);return;}closeEditor();await loadProducts();
};
refreshAuth().catch(e=>{$("loading").hidden=true;screen("authArea");message("authMsg","Could not contact the owner database: "+errorMessage(e),true);});


// Owner-only payment configuration. Stored credentials are never returned to this browser.
const psFields={psPublicTest:["publicTest"],psPublicLive:["publicLive"],psAccount:["account"],psStreet:["origin","street_address"],psSuburb:["origin","local_area"],psCity:["origin","city"],psProvince:["origin","zone"],psPostcode:["origin","code"],psLength:["parcel","length"],psWidth:["parcel","width"],psHeight:["parcel","height"],psWeight:["parcel","weight"],psCompany:["origin","company"],psOriginType:["origin","type"],psPackaging:["parcel","packaging"],psService:["serviceLevel"]};
let psBusy=false,psDirty=false;
function psValue(id){return $(id).value.trim();}
function psApply(data){
 for(const [id,path] of Object.entries(psFields))$(id).value=path.reduce((a,k)=>a?.[k],data)??(id==="psOriginType"?"business":id==="psPackaging"?"parcel":"");
 for(const [id,flag,label] of [["psTest","hasTestSecret","sk_test_…"],["psLive","hasLiveSecret","sk_live_…"],["psCourier","hasCourierKey","Courier API key"]]){$(id).value="";$(id).placeholder=data[flag]?"Saved — leave blank to keep":label;}
 $("paymentStatus").textContent=(data.checkoutReady?"LIVE CHECKOUT ENABLED":"CUSTOMER PAYMENTS OFF")+" · Test key: "+(data.hasTestSecret?"saved":"missing")+" · Live key: "+(data.hasLiveSecret?"saved":"missing")+" · Courier: "+(data.courierConfigured?"configured":"incomplete");
 $("psConfirm").checked=false;psDirty=false;
}
async function psRequest(action,payload={}){
 const {data:{session}}=await db.auth.getSession();if(!session?.access_token)throw Error("Please log in again.");
 const response=await fetch("/api/payment-settings",{method:action?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},...(action?{body:JSON.stringify({action,...payload})}:{}),cache:"no-store"});
 let data;try{data=await response.json();}catch{throw Error("Payment settings service is unavailable.");}if(!response.ok)throw Error(data.error||"Payment settings request failed.");return data;
}
function psSetBusy(value){psBusy=value;for(const id of ["psSave","psTestButton","psLiveButton","psCourierTest","psEnable","psDisable","psSandboxStart","psSandboxVerify","paymentOpen","courierOpen"])$(id).disabled=value;}
async function psRun(action,payload={}){
 if(psBusy)return;
 if(psDirty&&action&&action!=="save"&&action!=="disable"){message("paymentMsg","Save your settings before running a test or enabling payments.",true);return;}
 psSetBusy(true);message("paymentMsg","");
 try{const data=await psRequest(action,payload);if(!action||action==="save"||action==="enable"||action==="disable"){psApply(data);psLoaded=true;}if(data.message)message("paymentMsg",data.message);}
 catch(e){message("paymentMsg",errorMessage(e),true);}finally{psSetBusy(false);}
}
function psDestination(){return {street:psValue("psDestStreet"),suburb:psValue("psDestSuburb"),city:psValue("psDestCity"),province:psValue("psDestProvince"),postalCode:psValue("psDestCode")};}
let settingsMode="payment",psLoaded=false;
function openSettings(mode){
 if(psBusy)return;if(psDirty&&!confirm("Discard unsaved settings?"))return;
 settingsMode=mode;psLoaded=false;psDirty=false;
 $("settingsHeading").textContent=mode==="courier"?"Courier settings · The Courier Guy":"Payment settings · Paystack";
 $("payFields").hidden=mode!=="payment";$("paySandbox").hidden=mode!=="payment";
 $("courierFields").hidden=mode!=="courier";$("courierTestPanel").hidden=mode!=="courier";
 $("psSave").textContent=mode==="courier"?"Save courier settings (checkout off)":"Save Paystack settings (checkout off)";
 $("paymentSettings").hidden=false;if(!$("psSandboxEmail").value)$("psSandboxEmail").value=user?.email||"";psRun(null);$("paymentSettings").scrollIntoView({behavior:"smooth",block:"start"});
}
$("paymentOpen").onclick=()=>openSettings("payment");
$("courierOpen").onclick=()=>openSettings("courier");
$("paymentClose").onclick=()=>{if(psBusy)return;if(psDirty&&!confirm("Discard unsaved payment settings?"))return;$("paymentSettings").hidden=true;for(const id of ["psTest","psLive","psCourier"])$(id).value="";psDirty=false;};
$("paymentForm").addEventListener("input",()=>{psDirty=true;});
$("paymentForm").addEventListener("submit",e=>{e.preventDefault();if(!psLoaded){message("paymentMsg","Settings have not loaded. Reopen the settings panel.",true);return;}if(!confirm("Saving payment settings switches customer checkout off until you enable it again. Continue?"))return;psRun("save",{section:settingsMode,testSecret:psValue("psTest"),liveSecret:psValue("psLive"),publicTest:psValue("psPublicTest"),publicLive:psValue("psPublicLive"),courierKey:psValue("psCourier"),account:psValue("psAccount"),origin:{company:psValue("psCompany"),type:psValue("psOriginType"),street_address:psValue("psStreet"),local_area:psValue("psSuburb"),city:psValue("psCity"),zone:psValue("psProvince"),code:psValue("psPostcode")},serviceLevel:psValue("psService"),parcel:{packaging:psValue("psPackaging"),length:psValue("psLength"),width:psValue("psWidth"),height:psValue("psHeight"),weight:psValue("psWeight")}});});
$("psTestButton").onclick=()=>psRun("test");
$("psLiveButton").onclick=()=>psRun("test-live");
$("psCourierTest").onclick=()=>psRun("test-courier",{destination:psDestination()});
$("psEnable").onclick=()=>{if(!$("psConfirm").checked){message("paymentMsg","Confirm the merchant and checkout review first.",true);return;}if(confirm("Enable REAL customer payments using your saved live Paystack key?"))psRun("enable",{destination:psDestination(),confirm:true});};
$("psDisable").onclick=()=>{if(confirm("Disable customer online payments?"))psRun("disable");};
$("signOut").addEventListener("click",()=>{$("paymentSettings").hidden=true;for(const id of ["psTest","psLive","psCourier"])$(id).value="";psDirty=false;});

$("psSandboxStart").onclick=async()=>{
 if(psBusy||psDirty){message("paymentMsg","Save settings first.",true);return;}
 if(!confirm("Open a Paystack R10 sandbox transaction? Only use official test payment details."))return;
 psSetBusy(true);message("paymentMsg","");
 try{const data=await psRequest("sandbox-start",{email:psValue("psSandboxEmail")});if(!/^https:\/\/([a-z0-9-]+\.)*paystack\.com\//i.test(data.authorization_url))throw Error("Invalid test checkout URL.");$("psSandboxRef").value=data.reference;location.assign(data.authorization_url);}
 catch(e){message("paymentMsg",errorMessage(e),true);}finally{psSetBusy(false);}
};
$("psSandboxVerify").onclick=()=>psRun("sandbox-verify",{reference:psValue("psSandboxRef")});
const sandboxParams=new URLSearchParams(location.search);
if(sandboxParams.get("styleloft_sandbox")==="return"){
 $("psSandboxRef").value=sandboxParams.get("reference")||sandboxParams.get("trxref")||"";
 history.replaceState(null,"",location.pathname+location.hash);
}

