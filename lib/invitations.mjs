import {createHash, createHmac, randomBytes, timingSafeEqual} from 'node:crypto';
export const hash=s=>createHash('sha256').update(s).digest('hex');
export const matches=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)};
export const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const lua=`
local raw=redis.call('GET',KEYS[1])
local db=raw and cjson.decode(raw) or {inv={},paused=false,interview=0,editorial=0}
local now=tonumber(ARGV[2])
local op=ARGV[1]
local arg=cjson.decode(ARGV[3])
local function save()
 redis.call('SET',KEYS[1],cjson.encode(db),'EX',90*86400)
end
for id,v in pairs(db.inv) do
 if now>math.max(v.expiry,v.sessionExpiry or 0)+86400*7 then db.inv[id]=nil end
end
if op=='list' then
 local items={}
 for id,v in pairs(db.inv) do
  table.insert(items,{id=id,expiry=v.expiry,sessionExpiry=v.sessionExpiry or 0,revoked=v.revoked or false,redeemed=v.binding~=nil,interview=v.interview or 0,analyze=v.analyze or 0,draft=v.draft or 0,verify=v.verify or 0,contact=v.contact or 0})
 end
 save()
 return cjson.encode({ok=true,items=items,paused=db.paused,interview=db.interview,editorial=db.editorial})
end
if op=='issue' then
 local n=0
 for id,v in pairs(db.inv) do n=n+1 end
 if n+#arg.ids>200 then return cjson.encode({error='The invitation registry is full. Wait for expired records to be removed before creating more invitations.'}) end
 if db.paused then return cjson.encode({error='New invitation creation is paused. Resume new invitations in the administration dashboard before generating codes.'}) end
 if db.interview>=arg.interviewCap or db.editorial>=arg.editorialCap then return cjson.encode({error='The campaign has reached its configured AI request allowance. Review campaign usage before issuing more invitations.'}) end
 for _,id in ipairs(arg.ids) do if db.inv[id] then return cjson.encode({error='A generated invitation could not be issued. Please try generating the batch again.'}) end end
 local expiry=now+arg.days*86400
 for _,id in ipairs(arg.ids) do db.inv[id]={expiry=expiry} end
 save()
 return cjson.encode({ok=true,expiry=expiry})
end
if op=='pause' then db.paused=arg.paused;save();return cjson.encode({ok=true}) end
if op=='revoke' then
 if db.inv[arg.id] then db.inv[arg.id].revoked=true;save();return cjson.encode({ok=true}) end
 return cjson.encode({error='This invitation is no longer in the registry. Refresh the dashboard before trying again.'})
end
local v=db.inv[arg.id]
if not v or v.revoked then return cjson.encode({status=401,error='We could not find an active invitation matching your code. It may have been entered incorrectly, withdrawn, or expired and removed. Copy the original code again, or ask your inviter for a new one.'}) end
if v.binding then
 if now>=v.sessionExpiry then return cjson.encode({status=401,error='The 48-hour interview period for this invitation has ended. Ask your inviter for a new code. If you still have a draft open, you can edit or copy it without AI.'}) end
 if v.binding~=arg.binding then return cjson.encode({status=401,error='This invitation has already been redeemed in another browser session. Return to the original interview tab if it is still open, or ask your inviter for a new code.'}) end
else
 if now>=v.expiry then return cjson.encode({status=401,error='The deadline to redeem this invitation has passed. Ask your inviter for a new code.'}) end
 if op~='contact' and db.paused then return cjson.encode({status=429,error='New interviews are temporarily paused. Your invitation cannot be redeemed right now. Please contact your inviter or try again later.'}) end
end
if op=='contact' then
 if (v.contact or 0)>=3 then return cjson.encode({status=429,error='This invitation has reached its private request allowance. Please contact your inviter directly.'}) end
 v.contact=(v.contact or 0)+1;save();return cjson.encode({ok=true})
end
if op=='redeem' then
 if not v.binding then
  if db.interview>=arg.interviewCap or db.editorial>=arg.editorialCap then return cjson.encode({status=429,error='The campaign has reached its available AI request allowance, so new interviews cannot begin right now. Please contact your inviter.'}) end
  v.binding=arg.binding;v.sessionExpiry=now+172800
 end
 save();return cjson.encode({ok=true})
end
if op~='consume' then return cjson.encode({status=400,error='Invalid operation.'}) end
if not v.binding then return cjson.encode({status=401,error='This invitation has not been activated for an interview. Begin or resume your interview using your invitation code before asking the AI to continue.'}) end
local mode=arg.mode
if mode=='interview' then
 if (v.interview or 0)>=45 or db.interview>=arg.interviewCap then return cjson.encode({status=429,error='The AI interview question allowance has been reached. Try creating your testimonial from the experiences already shared, or edit an existing draft.'}) end
 v.interview=(v.interview or 0)+1;db.interview=db.interview+1
elseif mode=='analyze' or mode=='draft' or mode=='verify' then
 if (v[mode] or 0)>=5 or db.editorial>=arg.editorialCap then return cjson.encode({status=429,error='The AI letter-generation allowance has been reached. You can still edit and copy any draft already in this tab. Contact your inviter if you need further assistance.'}) end
 v[mode]=(v[mode] or 0)+1;db.editorial=db.editorial+1
else return cjson.encode({status=400,error='Invalid operation.'}) end
save()
return cjson.encode({ok=true})
`;
function cap(name,fallback){const n=Number(process.env[name]);return Number.isSafeInteger(n)&&n>=0?n:fallback}
export function caps(){return {interviewCap:cap('CAMPAIGN_INTERVIEW_LIMIT',750),editorialCap:cap('CAMPAIGN_EDITORIAL_LIMIT',250)}}
export async function registry(op,arg={}){
 const url=process.env.INVITATIONS_KV_REST_API_URL;
 const token=process.env.INVITATIONS_KV_REST_API_TOKEN;
 if(!url||!token)throw Error('Registry not configured');
 const scope=process.env.VERCEL_ENV==='production'?'production':'nonproduction';
 const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(['EVAL',lua,1,'spoonful:invites:v1:'+scope,op,String(Math.floor(Date.now()/1000)),JSON.stringify({...arg,...caps()})]),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('Registry unavailable');
 const data=await r.json();if(data.error||typeof data.result!=='string')throw Error('Registry unavailable');
 return JSON.parse(data.result);
}
export async function authorize(request,op,mode){
 const code=request.headers.get('x-site-code')||'';
 const session=request.headers.get('x-interview-session')||'';
 if(!/^[a-f0-9]{64}$/.test(code))return {status:401,error:'The invitation code is incomplete or in the wrong format. Copy the entire code from your original invitation message and try again.'};
 if(!/^[a-f0-9]{64}$/.test(session))return {status:401,error:'This browser could not provide a valid interview session. Keep any existing work open, copy any draft, and contact your inviter for help.'};
 try{return await registry(op,{id:hash(code),binding:hash(session),mode:mode||''})}catch{return {status:503,error:'The invitation service could not check your code right now. Keep this tab open and try again later. Contact your inviter if the problem continues.'}}
}
export function issueCodes(n){return Array.from({length:n},()=>randomBytes(32).toString('hex'))}

/* Distributed authentication throttles. Only rotating, keyed network
   fingerprints and counters are persisted; no credentials or content. */
const authLimitScript = `
local op=ARGV[1]
if op=='release' then
 for i=1,#KEYS do
  local n=tonumber(redis.call('GET',KEYS[i]) or '0')
  if n>0 then redis.call('DECR',KEYS[i]) end
 end
 return 1
end
for i=1,#KEYS do
 local n=tonumber(redis.call('GET',KEYS[i]) or '0')
 if n>=tonumber(ARGV[i*2]) then return 0 end
end
for i=1,#KEYS do
 local n=redis.call('INCR',KEYS[i])
 if n==1 then redis.call('EXPIRE',KEYS[i],tonumber(ARGV[i*2+1])) end
end
return 1
`;
function positiveSetting(name,fallback,max){
 const raw=process.env[name];
 if(!raw||!/^\d+$/.test(raw))return fallback;
 const n=Number(raw);
 return Number.isSafeInteger(n)&&n>=1&&n<=max?n:fallback;
}
export function authLimits(){
 return {
  redemption:positiveSetting('INVITATION_REDEMPTION_LIMIT',10,10000),
  redemptionWindow:positiveSetting('INVITATION_REDEMPTION_WINDOW_SECONDS',900,86400),
  admin:positiveSetting('ADMIN_AUTH_FAILURE_LIMIT',5,10000),
  adminWindow:positiveSetting('ADMIN_AUTH_WINDOW_SECONDS',900,86400),
  global:positiveSetting('GLOBAL_INVITATION_FAILURE_LIMIT',200,100000),
  globalWindow:positiveSetting('GLOBAL_INVITATION_FAILURE_WINDOW_SECONDS',3600,86400)
 };
}
async function authCounter(keys,args){
 const url=process.env.INVITATIONS_KV_REST_API_URL;
 const token=process.env.INVITATIONS_KV_REST_API_TOKEN;
 if(!url||!token)throw Error('Authentication limiter unavailable');
 const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(['EVAL',authLimitScript,keys.length,...keys,...args]),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('Authentication limiter unavailable');
 const d=await r.json();
 if(d.error||![0,1].includes(d.result))throw Error('Authentication limiter unavailable');
 return d.result===1;
}
export async function reserveAuth(request,kind){
 const secret=process.env.INVITATIONS_KV_REST_API_TOKEN;
 if(!secret)throw Error('Authentication limiter unavailable');
 const limits=authLimits(),now=Math.floor(Date.now()/1000);
 const scope=process.env.VERCEL_ENV==='production'?'production':'nonproduction';
 const prefix='spoonful:auth:v1:'+scope;
 const ip=(request.headers.get('x-vercel-forwarded-for')||'unknown').split(',')[0].trim();
 const network=(name,window)=>{
  const bucket=Math.floor(now/window);
  const fp=createHmac('sha256',secret).update(name+':'+bucket+':'+ip).digest('hex');
  return prefix+':'+name+':'+window+':'+bucket+':'+fp;
 };
 const entries=kind==='admin'?
  [{key:network('admin',limits.adminWindow),limit:limits.admin,window:limits.adminWindow,refund:true}]:
  [{key:network('redeem',limits.redemptionWindow),limit:limits.redemption,window:limits.redemptionWindow,refund:false},
   {key:prefix+':global:'+limits.globalWindow+':'+Math.floor(now/limits.globalWindow),limit:limits.global,window:limits.globalWindow,refund:true}];
 const allowed=await authCounter(entries.map(e=>e.key),['reserve',...entries.flatMap(e=>[String(e.limit),String(e.window*2)])]);
 return {allowed,async refund(){if(!allowed)return;const keys=entries.filter(e=>e.refund).map(e=>e.key);if(keys.length)await authCounter(keys,['release'])}};
}
