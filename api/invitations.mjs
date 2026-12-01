import {authorize,registry,issueCodes,hash,matches,reply,enabled,caps,reserveAuth} from '../lib/invitations.mjs';
export default {async fetch(request){
 if(request.method!=='POST')return reply(405,{error:'POST required.'});
 try{
  const raw=await request.text();if(raw.length>4096)return reply(413,{error:'Request too large.'});
  const body=JSON.parse(raw);
  if(body.action==='redeem'){
   const reservation=await reserveAuth(request,'redeem');
   if(!reservation.allowed)return reply(429,{error:'Too many invitation attempts. Please try again after the rate-limit window.'});
   const r=await authorize(request,'redeem');
   if(r.ok||r.status!==401)await reservation.refund();
   return reply(r.ok?200:r.status||400,r);
  }
  const secret=process.env.INVITATION_ADMIN_CODE||'';
  if(secret.length<32)return reply(503,{error:'Invitation administration is not configured.'});
  const reservation=await reserveAuth(request,'admin');
  if(!reservation.allowed)return reply(429,{error:'Too many administrator authentication failures. Please try again after the rate-limit window.'});
  if(!matches(request.headers.get('x-admin-code')||'',secret))return reply(401,{error:'Invalid administrator code.'});
  await reservation.refund();
  if(body.action==='list'){
   const r=await registry('list');
   return reply(200,{...r,items:Array.isArray(r.items)?r.items:[],enabled:enabled(),caps:caps()});
  }
  if(body.action==='issue'){
   const {count,days}=body;
   if(!Number.isInteger(count)||count<1||count>25||!Number.isInteger(days)||days<1||days>30)return reply(400,{error:'Issue 1–25 codes valid for 1–30 days.'});
   const codes=issueCodes(count),r=await registry('issue',{ids:codes.map(hash),days});
   return reply(r.ok?200:409,r.ok?{ok:true,codes,fingerprints:codes.map(c=>hash(c).slice(0,12)),expiry:r.expiry}:r);
  }
  if(body.action==='pause'&&typeof body.paused==='boolean'){
   const r=await registry('pause',{paused:body.paused});return reply(200,r);
  }
  if(body.action==='revoke'&&typeof body.id==='string'&&/^[a-f0-9]{64}$/.test(body.id)){
   const r=await registry('revoke',{id:body.id});return reply(r.ok?200:404,r);
  }
  return reply(400,{error:'Invalid action.'});
 }catch{return reply(503,{error:'Invitation service unavailable. Check the configuration or retry.'})}
}};
