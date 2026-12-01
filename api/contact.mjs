import { timingSafeEqual } from 'node:crypto';

const recent = new Map();
const reply = (status,body) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
function matches(a,b){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
export default {
  async fetch(request){
    if(request.method!=='POST')return reply(405,{error:'POST required.'});
    const secret=process.env.SITE_CODE||'', key=process.env.RESEND_API_KEY, to=process.env.CONTACT_TO_EMAIL, from=process.env.CONTACT_FROM_EMAIL;
    if(secret.length<20||!key||!to||!from)return reply(503,{error:'Private contact requests are not available yet. Please ask your inviter to put you in touch.'});
    if(!matches(request.headers.get('x-site-code')||'',secret))return reply(401,{error:'Check your invitation code.'});
    const now=Date.now(), ip=request.headers.get('x-vercel-forwarded-for')?.split(',')[0]||'unknown';
    for(const [k,v] of recent)if(now-v.start>=3600000)recent.delete(k);
    const rate=recent.get(ip)||{start:now,count:0};
    if(rate.count>=3)return reply(429,{error:'Too many requests. Please try again later.'});
    rate.count++;recent.set(ip,rate);
    try {
      const raw=await request.text();
      if(raw.length>16000)return reply(413,{error:'Request is too long.'});
      const body=JSON.parse(raw);
      if(!body||typeof body!=='object'||body.consent!==true||typeof body.email!=='string'||typeof body.name!=='string'||typeof body.message!=='string')return reply(400,{error:'Enter your contact details and confirm consent.'});
      const email=body.email.trim(),name=body.name.trim(),message=body.message.trim();
      if(email.length>254||!/^[-a-zA-Z0-9.!#$%&'*+/=?^_`{|}~]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)||name.length>120||message.length>1500)return reply(400,{error:'Check your email address and message length.'});
      const result=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({from,to:[to],subject:'A Spoonful of Poppinz — private discussion request',text:'A participant requested an offline discussion.\n\nName: '+(name||'Not provided')+'\nContact email: '+email+'\n\nOptional note:\n'+(message||'No note provided')+'\n\nNo interview or testimonial data was attached.'}),signal:AbortSignal.timeout(15000)});
      if(!result.ok)return reply(502,{error:'Unable to send the request. Please try again later or contact your inviter.'});
      return reply(200,{ok:true});
    }catch{return reply(400,{error:'Unable to complete the request. Please try again.'})}
  }
};
