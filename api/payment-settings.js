// Authenticated owner-only settings API. No secret value is returned.
const store=require("../lib/checkout-settings");
const {courierQuote,addressFrom}=require("./checkout");
const clean=(v,n=200)=>typeof v==="string"?v.trim().slice(0,n):"";
const reply=(res,status,body)=>res.status(status).json(body);
const secret=(v,old,prefix)=>{if(!v)return old;const x=clean(v,250);if(!new RegExp("^"+prefix+"[A-Za-z0-9]+$").test(x))throw Error("Use the correct "+prefix+" key.");return x;};
async function testPaystack(key){
 if(!/^sk_(test|live)_[A-Za-z0-9]+$/.test(key||""))throw Error("Save the appropriate Paystack secret key first.");
 let r;try{r=await fetch("https://api.paystack.co/transaction?perPage=1",{headers:{Authorization:"Bearer "+key},signal:AbortSignal.timeout(10000),cache:"no-store"});}catch{throw Error("Could not reach Paystack.");}
 if(!r.ok)throw Error("Paystack rejected the connection (HTTP "+r.status+"). Check the key, account activation and IP restrictions.");
 const j=await r.json();if(j.status!==true)throw Error("Paystack did not confirm the connection.");
}
module.exports=async function(req,res){
 res.setHeader("Cache-Control","no-store");res.setHeader("Content-Type","application/json; charset=utf-8");
 if(!["GET","POST"].includes(req.method))return reply(res,405,{error:"Method not allowed."});
 try{
  if(!(await store.authorize(req)))return reply(res,403,{error:"Owner login required."});
  const {config:c,revision}=await store.read();
  if(req.method==="GET")return reply(res,200,store.publicConfig(c));
  if(Number(req.headers["content-length"]||0)>20000)return reply(res,413,{error:"Request too large."});
  const b=req.body&&typeof req.body==="object"?req.body:{};
  if(b.action==="save"){
   const o=b.origin||{},p=b.parcel||{};
   const section=b.section||"all";
   if(!["all","payment","courier"].includes(section))throw Error("Invalid settings section.");
   const next={...c,enabled:false,updatedAt:new Date().toISOString()};
   if(section!=="courier")Object.assign(next,{testSecret:secret(b.testSecret,c.testSecret,"sk_test_"),liveSecret:secret(b.liveSecret,c.liveSecret,"sk_live_"),publicTest:secret(b.publicTest,c.publicTest,"pk_test_"),publicLive:secret(b.publicLive,c.publicLive,"pk_live_")});
   if(section!=="payment"){
    next.courierKey=clean(b.courierKey,1000)||c.courierKey;next.account=clean(b.account,150);
    next.origin={company:clean(o.company,120),street_address:clean(o.street_address),local_area:clean(o.local_area),city:clean(o.city),zone:clean(o.zone),country:"ZA",code:clean(o.code,4),type:o.type==="residential"?"residential":"business"};
    next.parcel=Object.fromEntries(["length","width","height","weight"].map(k=>[k,p[k]===""||p[k]==null?"":Number(p[k])]));
    next.parcel.packaging=clean(p.packaging,80)||"parcel";
    next.serviceLevel=clean(b.serviceLevel,40).toUpperCase();
    if(next.origin.code&&!/^\d{4}$/.test(next.origin.code))throw Error("Use a four-digit collection postcode.");
    for(const k of ["length","width","height","weight"]){const n=next.parcel[k];if(n!==""&&(!Number.isFinite(n)||n<=0))throw Error("Parcel measurements must be positive numbers.");}
   }
   await store.write(next,revision);return reply(res,200,{...store.publicConfig(next),message:"Settings securely saved. Customer payments are off until you enable them."});
  }
  if(b.action==="sandbox-start"||b.action==="sandbox-verify"){
   if(!/^sk_test_[A-Za-z0-9]+$/.test(c.testSecret||""))throw Error("Save your Paystack test secret key first.");
   const verify=b.action==="sandbox-verify";
   const ref=clean(b.reference,120),email=clean(b.email,160).toLowerCase();
   if(verify&&!/^styleloft-sandbox-[a-f0-9]{32}$/.test(ref))throw Error("Enter the reference from your StyleLoft sandbox checkout.");
   if(!verify&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error("Enter a valid email address for the sandbox payment.");
   const reference=verify?ref:"styleloft-sandbox-"+require("node:crypto").randomBytes(16).toString("hex");
   const path=verify?"/transaction/verify/"+encodeURIComponent(reference):"/transaction/initialize";
   const site=(process.env.STYLELOFT_SITE_URL||"").replace(/\/$/,"");if(!/^https:\/\/[^/]+$/.test(site))throw Error("Store URL is not configured.");
   const options=verify?{}:{method:"POST",body:JSON.stringify({email,amount:1000,currency:"ZAR",reference,callback_url:site+"/admin.html?styleloft_sandbox=return",metadata:{styleloft_sandbox:true}})};
   const response=await fetch("https://api.paystack.co"+path,{...options,headers:{Authorization:"Bearer "+c.testSecret,"Content-Type":"application/json"},signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw Error("Paystack sandbox request failed (HTTP "+response.status+").");
   const j=await response.json();if(!j.status)throw Error("Paystack could not complete the sandbox request.");
   if(verify){const d=j.data||{};const valid=d.domain==="test"&&d.currency==="ZAR"&&d.amount===1000&&d.reference===reference&&d.metadata?.styleloft_sandbox===true&&d.status==="success";return reply(res,200,{message:valid?"Sandbox R10 payment verified. No real funds charged.":"Sandbox payment not verified as successful."});}
   const url=j.data?.authorization_url;if(!/^https:\/\/([a-z0-9-]+\.)*paystack\.com\//i.test(url||""))throw Error("Invalid sandbox checkout URL.");
   return reply(res,200,{authorization_url:url,reference,message:"Opening Paystack test checkout. Use Paystack's official test payment details only."});
  }
  if(b.action==="test"||b.action==="test-live"){await testPaystack(b.action==="test"?c.testSecret:c.liveSecret);return reply(res,200,{message:"Paystack connection verified. No transaction or charge was created."});}
  if(b.action==="test-courier"||b.action==="enable"){
   if(!store.courierReady(c))throw Error("Complete and save all Courier Guy and parcel settings first.");
   const address=addressFrom({address:b.destination});const quote=await courierQuote(address,[],100,1,c);
   if(b.action==="test-courier")return reply(res,200,{message:"Courier rate received: R "+quote.delivery.toFixed(2)+" ("+quote.service+"). No shipment booked."});
   if(b.confirm!==true)throw Error("Confirm that checkout and merchant approval have been reviewed.");
   await testPaystack(c.liveSecret);const next={...c,enabled:true,updatedAt:new Date().toISOString()};
   if(!store.ready(next))throw Error("Live checkout configuration is incomplete.");
   await store.write(next,revision);return reply(res,200,{...store.publicConfig(next),message:"Live customer checkout enabled. Paystack and courier connection checks passed."});
  }
  if(b.action==="disable"){const next={...c,enabled:false,updatedAt:new Date().toISOString()};await store.write(next,revision);return reply(res,200,{...store.publicConfig(next),message:"Customer payments disabled."});}
  return reply(res,400,{error:"Unknown settings action."});
 }catch(e){return reply(res,400,{error:e instanceof Error?e.message:"Unable to complete settings request."});}
};