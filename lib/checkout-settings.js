// Server-only checkout configuration. Browser never receives stored secrets.
const crypto=require("node:crypto");
const endpoint=()=> (process.env.STYLELOFT_SUPABASE_URL||"").replace(/\/$/,"");
const key=()=>process.env.STYLELOFT_SUPABASE_PUBLISHABLE_KEY;
function token(){const t=process.env.STYLELOFT_CHECKOUT_CONFIG_TOKEN;if(!/^[0-9a-f]{64}$/.test(t||""))throw Error("Secure settings storage is not configured.");return t;}
function encryptionKey(){return crypto.createHmac("sha256",Buffer.from(token(),"hex")).update("styleloft-checkout-config-v1").digest();}
async function rpc(name,args){
 const r=await fetch(endpoint()+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:key(),"Content-Type":"application/json"},body:JSON.stringify({server_token:token(),...args}),signal:AbortSignal.timeout(8000),cache:"no-store"});
 if(!r.ok)throw Error("Secure settings storage unavailable or settings changed; reload and retry.");
 return r.json();
}
function seal(config){const iv=crypto.randomBytes(12),c=crypto.createCipheriv("aes-256-gcm",encryptionKey(),iv);const encrypted=Buffer.concat([c.update(JSON.stringify(config),"utf8"),c.final()]);return Buffer.concat([iv,c.getAuthTag(),encrypted]).toString("base64");}
function unseal(s){const b=Buffer.from(s,"base64"),d=crypto.createDecipheriv("aes-256-gcm",encryptionKey(),b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]).toString("utf8"));}
const defaults=()=>({enabled:false,testSecret:"",liveSecret:"",publicTest:"",publicLive:"",courierKey:"",account:"",origin:{street_address:"",local_area:"",city:"",zone:"",country:"ZA",code:"",type:"business"},parcel:{length:"",width:"",height:"",weight:""},updatedAt:null});
async function read(){const r=await rpc("styleloft_checkout_config_read",{});return {revision:r.revision,config:r.sealed?unseal(r.sealed):defaults()};}
async function write(config,revision){return rpc("styleloft_checkout_config_write",{sealed_value:seal(config),expected_revision:revision});}
function courierReady(c){return Boolean(c.courierKey&&c.account&&c.origin?.street_address&&c.origin.local_area&&c.origin.city&&c.origin.zone&&/^\d{4}$/.test(c.origin.code)&&["length","width","height","weight"].every(k=>Number.isFinite(Number(c.parcel?.[k]))&&Number(c.parcel[k])>0));}
function ready(c){return Boolean(c.enabled===true&&/^sk_live_[A-Za-z0-9]+$/.test(c.liveSecret)&&courierReady(c)&&/^https:\/\/[^/]+\/?$/.test(process.env.STYLELOFT_SITE_URL||"")&&endpoint()&&key());}
function publicConfig(c){const {testSecret,liveSecret,courierKey,...safe}=c;return {...safe,hasTestSecret:!!testSecret,hasLiveSecret:!!liveSecret,hasCourierKey:!!courierKey,checkoutReady:ready(c),courierConfigured:courierReady(c)};}
async function authorize(req){const a=req.headers.authorization||"";if(!/^Bearer [A-Za-z0-9._-]+$/.test(a))return false;const h={apikey:key(),Authorization:a};const u=await fetch(endpoint()+"/auth/v1/user",{headers:h,signal:AbortSignal.timeout(8000),cache:"no-store"});if(!u.ok)return false;const user=await u.json();if(!user.id)return false;const r=await fetch(endpoint()+"/rest/v1/styleloft_admins?select=user_id&user_id=eq."+encodeURIComponent(user.id),{headers:h,signal:AbortSignal.timeout(8000),cache:"no-store"});if(!r.ok)return false;const rows=await r.json();return Array.isArray(rows)&&rows.some(x=>x.user_id===user.id);}
module.exports={read,write,ready,courierReady,publicConfig,authorize};