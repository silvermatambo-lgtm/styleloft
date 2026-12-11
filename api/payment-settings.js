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
   const next={...c,enabled:false,testSecret:secret(b.testSecret,c.testSecret,"sk_test_"),liveSecret:secret(b.liveSecret,c.liveSecret,"sk_live_"),publicTest:secret(b.publicTest,c.publicTest,"pk_test_"),publicLive:secret(b.publicLive,c.publicLive,"pk_live_"),courierKey:clean(b.courierKey,1000)||c.courierKey,account:clean(b.account,150),
    origin:{street_address:clean(o.street_address),local_area:clean(o.local_area),city:clean(o.city),zone:clean(o.zone),country:"ZA",code:clean(o.code,4),type:"business"},
    parcel:Object.fromEntries(["length","width","height","weight"].map(k=>[k,p[k]===""||p[k]==null?"":Number(p[k])])),updatedAt:new Date().toISOString()};
   if(next.origin.code&&!/^\d{4}$/.test(next.origin.code))throw Error("Use a four-digit collection postcode.");
   for(const n of Object.values(next.parcel))if(n!==""&&(!Number.isFinite(n)||n<=0))throw Error("Parcel measurements must be positive numbers.");
   await store.write(next,revision);return reply(res,200,{...store.publicConfig(next),message:"Settings securely saved. Customer payments are off until you enable them."});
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