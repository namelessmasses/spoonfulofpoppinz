import {createHmac} from 'node:crypto';
import {SESv2Client,SendEmailCommand} from '@aws-sdk/client-sesv2';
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
function logDeliveryFailure(stage,error){
 const message=String(error?.message||'Unknown error')
  .replace(/[A-Z0-9.!#$%&'*+/=?^`_{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[email]')
  .replace(/arn:aws:[^\s'"]+/gi,'[aws-arn]')
  .replace(/Bearer\s+\S+/gi,'Bearer [redacted]')
  .slice(0,300);
 console.error('contact_delivery_failed',{
  stage,
  errorName:String(error?.name||'Error').slice(0,80),
  errorCode:String(error?.Code||error?.code||'').slice(0,100),
  httpStatusCode:error?.$metadata?.httpStatusCode||null,
  requestId:error?.$metadata?.requestId||null,
  message
 });
}
export default {
  async fetch(request){
    if(request.method!=='POST')return reply(405,{error:'POST required.'});
    const roleArn=process.env.AWS_ROLE_ARN;
    const region=process.env.AWS_REGION;
    const to=process.env.CONTACT_TO_EMAIL;
    const from=process.env.CONTACT_FROM_EMAIL;
    const rateSecret=process.env.INVITATION_ADMIN_CODE||'';
    if(!roleArn||!region||!to||!from||rateSecret.length<32)return reply(503,{error:'Private contact requests are not available yet. Please ask your inviter to put you in touch.'});
    try {
      const raw=await request.text();
      if(raw.length>16000)return reply(413,{error:'The private contact request is too large. Shorten your optional note and try again.'});
      const body=JSON.parse(raw);
      if(!body||typeof body!=='object'||body.consent!==true||typeof body.email!=='string'||typeof body.name!=='string'||typeof body.message!=='string')return reply(400,{error:'Enter an email address where the site creator can reply and confirm that you agree to share your contact details.'});
      const email=body.email.trim(),name=body.name.trim(),message=body.message.trim();
      if(email.length>254||!/^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)||name.length>120||message.length>1500)return reply(400,{error:'Check that your email address is valid, your name is no longer than 120 characters, and your optional note is no longer than 1,500 characters.'});
      if(body.website)return reply(400,{error:'Unable to complete the request.'});
      let allowed;
      try{allowed=await reserveContact(request,rateSecret)}catch{return reply(503,{error:'Private contact requests are temporarily unavailable. Please ask your inviter to put you in touch.'})}
      if(!allowed)return reply(429,{error:'Too many private contact requests have been made recently. Wait before sending another request, or ask your inviter to put you in touch.'});
      let client,stage='aws-oidc-credentials';
      try{
        const credentialsProvider=awsCredentialsProvider({roleArn});
        const credentials=await credentialsProvider();
        if(!credentials?.accessKeyId)throw new Error('AWS OIDC did not return temporary credentials');
        stage='ses-send';
        client=new SESv2Client({region,credentials:credentialsProvider,maxAttempts:1});
        await client.send(new SendEmailCommand({
          FromEmailAddress:from,
          Destination:{ToAddresses:[to]},
          ReplyToAddresses:[email],
          Content:{Simple:{
            Subject:{Data:'A Spoonful of Poppinz — private discussion request',Charset:'UTF-8'},
            Body:{Text:{Data:'A participant requested an offline discussion.\n\nName: '+(name||'Not provided')+'\nContact email: '+email+'\n\nOptional note:\n'+(message||'No note provided')+'\n\nNo interview or testimonial data was attached.',Charset:'UTF-8'}}
          }}
        }),{abortSignal:AbortSignal.timeout(15000)});
      }catch(error){logDeliveryFailure(stage,error);return reply(502,{error:'We could not confirm delivery of your private contact request. Your form has not been cleared. Try again later or ask your inviter to put you in touch.'})}
      finally{client?.destroy()}
      return reply(200,{ok:true});
    }catch{return reply(400,{error:'We could not process your private contact request. Check the details in the form and try again, or ask your inviter to put you in touch.'})}
  }
};
