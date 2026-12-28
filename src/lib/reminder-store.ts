import "server-only";
import { db } from "./db";
import { randomUUID } from "node:crypto";
import { deliver, opaque, seal, unseal } from "./web-reminder";
// Only the secret-authenticated cron initializes the schema on a fresh deployment.
export async function initialize() {
  await db()`CREATE TABLE IF NOT EXISTS atlas_device_reminders (device text PRIMARY KEY, owner_hash text NOT NULL, sealed_endpoint text NOT NULL,revision uuid NOT NULL,due_at timestamptz NOT NULL,available_at timestamptz NOT NULL,attempts integer NOT NULL DEFAULT 0)`;
  await db()`CREATE INDEX IF NOT EXISTS atlas_reminder_due ON atlas_device_reminders(available_at)`;
}
export async function save(url:string, owner:string, due:number){
 const date=new Date(due).toISOString();
 const rows=await db()`INSERT INTO atlas_device_reminders(device,owner_hash,sealed_endpoint,revision,due_at,available_at) VALUES(${opaque(url)},${opaque(owner)},${seal(url)},${randomUUID()},${date},${date}) ON CONFLICT(device) DO UPDATE SET sealed_endpoint=excluded.sealed_endpoint,revision=excluded.revision,due_at=excluded.due_at,available_at=excluded.available_at,attempts=0 WHERE atlas_device_reminders.owner_hash=excluded.owner_hash RETURNING revision`;
 return rows.length===1;
}
export async function cancel(url:string,owner:string){
 await db()`DELETE FROM atlas_device_reminders WHERE device=${opaque(url)} AND owner_hash=${opaque(owner)}`;
}
export async function dispatch(){
 const sql=db();
 async function claim(){return sql`WITH due AS (SELECT device FROM atlas_device_reminders WHERE available_at<=now() AND due_at>=now()-interval '3 minutes' AND attempts<3 ORDER BY available_at LIMIT 24 FOR UPDATE SKIP LOCKED) UPDATE atlas_device_reminders r SET available_at=now()+interval '90 seconds',attempts=attempts+1 FROM due WHERE r.device=due.device RETURNING r.device,r.revision,r.sealed_endpoint,r.attempts`;}
 let rows;
 try{rows=await claim();}catch(e){if((e as {code?:string}).code!=="42P01")throw e;await initialize();rows=await claim();}
 await sql`DELETE FROM atlas_device_reminders WHERE due_at<now()-interval '3 minutes'`;
 let accepted=0;
 await Promise.all(rows.map(async row=>{
   let status=503;
   try{status=await deliver(unseal(row.sealed_endpoint));}catch{}
   if(status>=200&&status<300)accepted++;
   if((status!==429 && status<500) || row.attempts>=3) await sql`DELETE FROM atlas_device_reminders WHERE device=${row.device} AND revision=${row.revision}`;
 }));
 return {claimed:rows.length,accepted};
}
