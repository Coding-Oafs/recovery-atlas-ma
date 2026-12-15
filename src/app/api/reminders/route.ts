import { db } from "@/lib/db";
import { sameOrigin, rateLimit } from "@/lib/security";
import { deliver, endpoint, publicKey, validDue } from "@/lib/web-reminder";
import { cancel, save } from "@/lib/reminder-store";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const on=()=>!!(process.env.ATLAS_PUSH_SEED && process.env.DATABASE_URL && process.env.CRON_SECRET);
export async function GET(){
 if(!on())return reply({enabled:false});
 try{await db()`SELECT 1 FROM atlas_device_reminders LIMIT 0`;return reply({enabled:true,publicKey:publicKey()});}
 catch{return reply({enabled:false});}
}
export async function POST(req:Request){
 if(!on())return reply({error:"Reminders are not configured."},503);
 if(!await sameOrigin())return reply({error:"Open Recovery Atlas to use reminders."},403);
 if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Use JSON."},415);
 try{
  const raw=await req.text();if(raw.length>3000)return reply({error:"Request too large."},413);
  let data;let url:string;
  try{data=JSON.parse(raw);url=endpoint(data.endpoint);}catch{return reply({error:"Use an installed Safari web app on iPhone for these reminders."},400);}
  if(!["test","save","cancel"].includes(data.action)||typeof data.owner!=="string"||!/^[-a-zA-Z0-9_]{32,80}$/.test(data.owner))return reply({error:"Invalid reminder request."},400);
  if(!await rateLimit("device-reminder-"+data.action,data.action==="test"?4:30,10))return reply({error:"Please wait before trying again."},429);
  if(data.action==="cancel"){await cancel(url,data.owner);return reply({cancelled:true});}
  if(data.action==="test"){
    const status=await deliver(url);return status>=200&&status<300?reply({accepted:true}):reply({error:status===410?"Subscription expired. Turn off reminders, then enable them again.":"The notification service did not accept this test."},503);
  }
  if(!validDue(data.due))return reply({error:"Choose a time at least one minute and no more than 30 days from now."},400);
  return await save(url,data.owner,data.due)?reply({scheduled:true}):reply({error:"Remove this device subscription and enable it again."},409);
 }catch{return reply({error:"Reminders are temporarily unavailable. Please try again."},503);}
}
