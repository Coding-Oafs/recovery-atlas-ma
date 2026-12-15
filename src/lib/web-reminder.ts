// Server-only callers; kept independent of Next for protocol/lifecycle tests.
import { createCipheriv, createDecipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign } from "node:crypto";
const origin = "https://web.push.apple.com";
function key(label: string) {
  const seed = process.env.ATLAS_PUSH_SEED || "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(seed)) throw Error("Reminders not configured");
  return createHmac("sha256", Buffer.from(seed, "base64url")).update("RecoveryAtlas:v1:" + label).digest();
}
export function endpoint(value: unknown): string {
  if (typeof value !== "string" || value.length > 1800 || !/^https:\/\/web\.push\.apple\.com\/[A-Za-z0-9_./~%-]+$/.test(value)) throw Error("An iPhone Safari push subscription is required.");
  const u = new URL(value);
  if (u.origin !== origin || u.pathname.length < 8 || u.href !== value) throw Error("Invalid device endpoint.");
  return value;
}
export const opaque = (value: string) => createHmac("sha256",key("locator")).update(value).digest("hex");
export function seal(value: string) {
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key("storage"), iv);
  const data = Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]).toString("base64url");
}
export function unseal(value: string) {
  const bytes=Buffer.from(value,"base64url"), cipher=createDecipheriv("aes-256-gcm",key("storage"),bytes.subarray(0,12));
  cipher.setAuthTag(bytes.subarray(12,28));
  return Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString("utf8");
}
function pair() {
  const ec=createECDH("prime256v1");
  // Rejection sampling handles the P-256 scalar bound.
  for(let i=0;;i++){try{ec.setPrivateKey(key("vapid:"+i)); break;}catch(e){if(i>8)throw e;}}
  return ec;
}
export const publicKey = () => pair().getPublicKey().toString("base64url");
let tokenCache: {hour:number;pub:string;value:string}|undefined;
export function authorization(now=Date.now()) {
  const ec=pair(), p=ec.getPublicKey(), pub=p.toString("base64url"), hour=Math.floor(now/3600000);
  if(tokenCache?.hour===hour && tokenCache.pub===pub) return tokenCache.value;
  const json=(s:unknown)=>Buffer.from(JSON.stringify(s)).toString("base64url");
  const content=json({alg:"ES256",typ:"JWT"})+"."+json({aud:origin,exp:hour*3600+7200,sub:"https://recoveryatlas.vercel.app/"});
  const pk=createPrivateKey({format:"jwk",key:{kty:"EC",crv:"P-256",d:ec.getPrivateKey().toString("base64url"),x:p.subarray(1,33).toString("base64url"),y:p.subarray(33).toString("base64url")}});
  const signature=sign("sha256",Buffer.from(content),{key:pk,dsaEncoding:"ieee-p1363"}).toString("base64url");
  const value="vapid t="+content+"."+signature+", k="+pub;
  tokenCache={hour,pub,value};return value;
}
export function validDue(value:unknown,now=Date.now()){
  return typeof value==="number" && Number.isSafeInteger(value) && value>=now+60000 && value<=now+30*86400000;
}
export async function deliver(value:string, transport:typeof fetch=fetch) {
  const response=await transport(endpoint(value),{method:"POST",headers:{Authorization:authorization(),TTL:"120",Urgency:"normal",Topic:"atlas-personal-reminder"},body:new Uint8Array(0),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(6000)});
  return response.status;
}
