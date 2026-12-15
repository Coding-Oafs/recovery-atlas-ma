import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, verify, createPublicKey } from "node:crypto";
import { endpoint, seal, unseal, publicKey, authorization, deliver, validDue } from "../src/lib/web-reminder";
test("reminders restrict destinations, sign payload-free requests and protect stored endpoints",async()=>{
 const before=process.env.ATLAS_PUSH_SEED;
 try {
  process.env.ATLAS_PUSH_SEED=randomBytes(32).toString("base64url");
  const url="https://web.push.apple.com/sample-test-only";
  assert.equal(endpoint(url),url);
  for(const v of ["http://web.push.apple.com/sample-test","https://example.com/token","https://web.push.apple.com:8888/test-token","https://web.push.apple.com/a?b=c"]) assert.throws(()=>endpoint(v));
  const boxed=seal(url);assert.notEqual(boxed,seal(url));assert.equal(unseal(boxed),url);
  const bytes=Buffer.from(boxed,"base64url");bytes[15]^=1;assert.throws(()=>unseal(bytes.toString("base64url")));
  const pub=Buffer.from(publicKey(),"base64url");assert.equal(pub.length,65);
  const token=authorization().split(",")[0].slice(8),[h,p,s]=token.split(".");
  assert.equal(JSON.parse(Buffer.from(p,"base64url").toString()).aud,"https://web.push.apple.com");
  const pk=createPublicKey({key:{kty:"EC",crv:"P-256",x:pub.subarray(1,33).toString("base64url"),y:pub.subarray(33).toString("base64url")},format:"jwk"});
  assert.ok(verify("sha256",Buffer.from(h+"."+p),{key:pk,dsaEncoding:"ieee-p1363"},Buffer.from(s,"base64url")));
  assert.equal(await deliver(url,async(input,opts)=>{assert.equal(input,url);assert.equal(opts?.method,"POST");assert.equal(opts?.redirect,"error");assert.equal((opts?.body as Uint8Array).length,0);return new Response(null,{status:201});}),201);
  assert.ok(validDue(100000,0));assert.ok(!validDue(100,0));assert.ok(!validDue(31*86400000,0));
 }finally{if(before)process.env.ATLAS_PUSH_SEED=before;else delete process.env.ATLAS_PUSH_SEED;}
});
