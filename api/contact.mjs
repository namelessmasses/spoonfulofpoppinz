import {createHmac} from 'node:crypto';
import {SESv2Client, SendEmailCommand} from '@aws-sdk/client-sesv2';
import {awsCredentialsProvider} from '@vercel/oidc-aws-credentials-provider';

// Separate from interviews: only short-lived pseudonymous abuse counters.
const reserveScript = `
local hourly=tonumber(redis.call('GET',KEYS[1]) or '0')
local daily=tonumber(redis.call('GET',KEYS[2]) or '0')
if hourly>=3 or daily>=20 then return 0 end
redis.call('INCR',KEYS[1])
redis.call('EXPIRE',KEYS[1],7200)
redis.call('INCR',KEYS[2])
redis.call('EXPIRE',KEYS[2],172800)
return 1
`;
async function reserveContact(request,secret){
 const url=process.env.INVITATIONS_KV_REST_API_URL;
 const token=process.env.INVITATIONS_KV_REST_API_TOKEN;
 if(!url||!token)throw Error('Contact limiter unavailable');
 const now=Date.now(),hour=Math.floor(now/3600000),day=Math.floor(now/86400000);
 const ip=(request.headers.get('x-vercel-forwarded-for')||'unknown').split(',')[0].trim();
 const scope=process.env.VERCEL_ENV==='production'?'production':'nonproduction';
 const fingerprint=createHmac('sha256',secret).update(hour+':'+ip).digest('hex');
 const prefix='spoonful:contact:v1:'+scope;
 const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(['EVAL',reserveScript,2,prefix+':hour:'+hour+':'+fingerprint,prefix+':day:'+day]),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('Contact limiter unavailable');
 const data=await r.json();
 if(data.error||![0,1].includes(data.result))throw Error('Contact limiter unavailable');
 return data.result===1;
}
const reply = (status,body) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export default {
  async fetch(request){
    if(request.method!=='POST')return reply(405,{error:'POST required.'});
    const roleArn=process.env.AWS_ROLE_ARN, region=process.env.AWS_REGION, to=process.env.CONTACT_TO_EMAIL, from=process.env.CONTACT_FROM_EMAIL;
    const key=process.env.INVITATIONS_KV_REST_API_TOKEN;
    if(process.env.VERCEL_ENV!=='production'||!roleArn||!region||!key||!to||!from)return reply(503,{error:'Private contact requests are not available yet. Please ask your inviter to put you in touch.'});
    try {
      const raw=await request.text();
      if(raw.length>16000)return reply(413,{error:'Request is too long.'});
      const body=JSON.parse(raw);
      if(!body||typeof body!=='object'||body.consent!==true||typeof body.email!=='string'||typeof body.name!=='string'||typeof body.message!=='string')return reply(400,{error:'Enter your contact details and confirm consent.'});
      const email=body.email.trim(),name=body.name.trim(),message=body.message.trim();
      if(email.length>254||!/^[-a-zA-Z0-9.!#$%&'*+/=?^_`{|}~]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)||name.length>120||message.length>1500)return reply(400,{error:'Check your email address and message length.'});
      if(body.website)return reply(400,{error:'Unable to complete the request.'});
      let allowed;
      try{allowed=await reserveContact(request,key)}catch{return reply(503,{error:'Private contact requests are temporarily unavailable. Please ask your inviter to put you in touch.'})}
      if(!allowed)return reply(429,{error:'Private contact request limit reached. Please try again later or ask your inviter to put you in touch.'});
      let client;
      try{
        client=new SESv2Client({region,credentials:awsCredentialsProvider({roleArn,clientConfig:{region,maxAttempts:1}}),maxAttempts:1});
        const result=await client.send(new SendEmailCommand({
          FromEmailAddress:'A Spoonful of Poppinz <'+from+'>',
          Destination:{ToAddresses:[to]},
          Content:{Simple:{Subject:{Data:'A Spoonful of Poppinz — private discussion request',Charset:'UTF-8'},Body:{Text:{Data:'A participant requested an offline discussion.\n\nName: '+(name||'Not provided')+'\nContact email: '+email+'\n\nOptional note:\n'+(message||'No note provided')+'\n\nNo interview or testimonial data was attached.',Charset:'UTF-8'}}}}
        }),{abortSignal:AbortSignal.timeout(15000)});
        if(!result.MessageId)return reply(502,{error:'Unable to send the request. Please try again later or contact your inviter.'});
      }catch{return reply(502,{error:'Unable to send the request. Please try again later or contact your inviter.'})}
      finally{client?.destroy()}
      return reply(200,{ok:true});
    }catch{return reply(400,{error:'Unable to complete the request. Please try again.'})}
  }
};
