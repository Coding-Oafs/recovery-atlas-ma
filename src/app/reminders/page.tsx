"use client";
import { useEffect, useState } from "react";

const ownerKey="atlas:push:owner", dateKey="atlas:push:due";
function owner() {
  let value=localStorage.getItem(ownerKey);
  if(!value){value=crypto.randomUUID();localStorage.setItem(ownerKey,value);}
  return value;
}
function localInput(ms:number){const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
export default function Reminders(){
 const [mode,setMode]=useState("loading"),[key,setKey]=useState(""),[sub,setSub]=useState<PushSubscription|null>(null);
 const [date,setDate]=useState(""),[pending,setPending]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 useEffect(()=>{let mounted=true;
  (async()=>{
   const nav=navigator as Navigator & {standalone?:boolean};
   const time=Number(new URLSearchParams(location.hash.slice(1)).get("at"));
   if(time && (time<Date.now()+60000 || time>Date.now()+30*86400000)){setDate("");setNotice("The proposed reminder is outside the scheduling window. Choose a new time.");} else setDate(localInput(time || Date.now()+15*60000));
   if(!("serviceWorker" in nav)||!("PushManager" in window)||!("Notification" in window)){setMode("unsupported");return;}
   if(!nav.standalone&&!matchMedia("(display-mode: standalone)").matches){setMode("install");return;}
   const r=await fetch("/api/reminders",{cache:"no-store"}),config=await r.json();
   if(!mounted)return;
   if(!config.enabled){setMode("unavailable");return;}
   const reg=await navigator.serviceWorker.register("/sw.js",{updateViaCache:"none"});
   const previous=await reg.pushManager.getSubscription();
   if(!mounted)return;
   setKey(config.publicKey);setSub(previous);setMode("ready");
   const stored=Number(localStorage.getItem(dateKey));if(stored>Date.now())setPending(new Date(stored).toLocaleString());
  })().catch(()=>{if(mounted)setMode("unavailable");});return()=>{mounted=false;};
 },[]);
 async function api(action:string, s:PushSubscription, due?:number){
  const r=await fetch("/api/reminders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,endpoint:s.endpoint,owner:owner(),due})});
  const d=await r.json();if(!r.ok)throw Error(d.error||"Request failed.");
 }
 async function run(fn:()=>Promise<void>){setBusy(true);setNotice("");try{await fn();}catch(e){setNotice(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}}
 async function enable(){
  if(await Notification.requestPermission()!=="granted")throw Error("Notifications are off. You can change this in iPhone Settings.");
  const reg=await navigator.serviceWorker.ready;
  const bytes=Uint8Array.from(atob(key.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
  const s=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
  if(new URL(s.endpoint).hostname!=="web.push.apple.com"){await s.unsubscribe();throw Error("This version supports Safari on Apple devices.");}
  setSub(s);setNotice("Notifications enabled. Send a test or choose a reminder time.");
 }
 return <main className="community-page">
  <a className="text-link" href="/">← Directory</a><h1>Personal reminders</h1>
  <p>Optional, one-time alerts for this device. The Lock Screen may show the Recovery Atlas name and icon, but not a meeting name, location, or message. Delivery can be delayed or missed.</p>
  {mode==="loading"&&<p role="status">Checking this device…</p>}
  {(mode==="install"||mode==="unsupported")&&<p className="notice">On iPhone, open Recovery Atlas in Safari, add it to your Home Screen, and open it from the icon. If push is unavailable, meeting calendar downloads also support reminders.</p>}
  {mode==="unavailable"&&<p className="notice">The reminder service is unavailable. Try again later or use a calendar reminder.</p>}
  {mode==="ready"&&(!sub?<button className="primary" disabled={busy} onClick={()=>void run(enable)}>Enable notifications on this device</button>:<>
   <button className="secondary" disabled={busy} onClick={()=>void run(async()=>{await api("test",sub);setNotice("Apple accepted the test. Check Notification Center; Focus settings can silence alerts.");})}>Send test notification</button>
   <section className="peer-card"><h2>Schedule an alert</h2>
   <p>Choose a time in your device’s time zone. Scheduling replaces your previous alert. Only the delivery address and time are retained for delivery; no account or listing is attached.</p>
   <label>Reminder time<input type="datetime-local" value={date} onChange={e=>setDate(e.target.value)}/></label>
   <button className="primary" disabled={busy||!date} onClick={()=>void run(async()=>{const ms=new Date(date).getTime();await api("save",sub,ms);localStorage.setItem(dateKey,String(ms));setPending(new Date(ms).toLocaleString());setNotice("Reminder scheduled.");})}>Schedule reminder</button>
   {pending&&<p>Last scheduled on this device: {pending}</p>}
   <button className="secondary" disabled={busy} onClick={()=>void run(async()=>{await api("cancel",sub);localStorage.removeItem(dateKey);setPending("");setNotice("Pending reminder cancelled. An alert already in transit cannot be recalled.");})}>Cancel pending reminder</button></section>
   <button className="secondary" disabled={busy} onClick={()=>void run(async()=>{
     let cancelled=true;try{await api("cancel",sub);}catch{cancelled=false;}
     if(!await sub.unsubscribe())throw Error("Could not turn off notifications. Check iPhone Settings.");
     localStorage.removeItem(dateKey);localStorage.removeItem(ownerKey);setSub(null);setPending("");
     setNotice(cancelled?"Notifications turned off and pending reminder cancelled.":"This device unsubscribed. The server could not confirm deletion; the pending record expires after its due time.");
   })}>Turn off notifications</button></>)}
  {notice&&<p role="status" className="notice">{notice}</p>}
 </main>;
}
