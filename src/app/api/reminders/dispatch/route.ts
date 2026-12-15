import { authorizeCron } from "@/lib/security";
import { dispatch } from "@/lib/reminder-store";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
 if(!authorizeCron(req))return reply({error:"Unauthorized"},401);
 if(!process.env.ATLAS_PUSH_SEED)return reply({enabled:false});
 try{return reply(await dispatch());}catch{return reply({error:"Reminder dispatch unavailable"},503);}
}
