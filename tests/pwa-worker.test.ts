import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const worker = readFileSync("public/sw.js", "utf8");
const origin = "https://atlas.test";
const shell = "/pwa/offline.html";
const assets = [shell, "/pwa/offline.js", "/pwa/offline.css", "/pwa/icon-192-v2.png", "/pwa/icon-512-v2.png", "/pwa/maskable-512-v2.png", "/pwa/apple-touch-icon-v2.png"];
type TestEvent = {
  request?: { url: string; method: string; mode: string };
  waitUntil: (promise: Promise<unknown>) => void;
  respondWith: (promise: Promise<Response>) => void;
};
function fixture(failInstall = false) {
  const handlers = new Map<string, (event: TestEvent) => void>();
  const names = new Set(["atlas-public-v1", "unrelated"]);
  const contents = new Map<string, Response>();
  let claimed = false, skipped = false, failedNetwork = false, httpStatus = 200;
  const fetchCalls: string[] = [];
  runInNewContext(worker, {
    self: {
      location: { origin },
      addEventListener: (event: string, handler: (event: TestEvent) => void) => handlers.set(event, handler),
      skipWaiting: async () => { skipped = true; },
      clients: { claim: async () => { claimed = true; } }
    },
    Request: class { path: string; constructor(path: string) { this.path = path; } },
    URL, Response,
    caches: {
      open: async (name: string) => {
        names.add(name);
        return {
          addAll: async (requests: { path: string }[]) => {
            if (failInstall) throw Error("missing shell");
            for (const r of requests) contents.set(r.path, new Response("cached " + r.path));
          },
          match: async (path: string) => contents.get(path)?.clone(),
        };
      },
      keys: async () => [...names],
      delete: async (name: string) => names.delete(name)
    },
    fetch: async (request: { url: string }) => {
      fetchCalls.push(request.url);
      if (failedNetwork) throw Error("offline");
      return new Response("network", { status: httpStatus });
    }
  });
  async function lifecycle(name: string) {
    let promise: Promise<unknown> | undefined;
    handlers.get(name)!({ waitUntil: p => { promise = p; }, respondWith: () => {} });
    await promise;
  }
  function request(path: string, mode = "navigate", method = "GET") {
    let promise: Promise<Response> | undefined;
    handlers.get("fetch")!({
      request: { url: new URL(path, origin).href, method, mode },
      waitUntil: () => {},
      respondWith: p => { promise = p; }
    });
    return promise;
  }
  return { lifecycle, request, names, contents, fetchCalls,
    get claimed() { return claimed; }, get skipped() { return skipped; },
    offline() { failedNetwork = true; }, status(value: number) { httpStatus = value; }
  };
}

test("precache is atomic; activation removes only old Atlas caches", async () => {
  const f = fixture();
  await f.lifecycle("install");
  assert.deepEqual([...f.contents.keys()].sort(), [...assets].sort());
  assert.equal(f.skipped, true);
  await f.lifecycle("activate");
  assert.deepEqual([...f.names].sort(), ["atlas-public-v3", "unrelated"]);
  assert.equal(f.claimed, true);
  const failure = fixture(true);
  await assert.rejects(failure.lifecycle("install"), /missing shell/);
  assert.equal(failure.skipped, false);
});

test("public navigation is network-first, with explicit shell fallback", async () => {
  const f = fixture();
  await f.lifecycle("install");
  assert.equal(await (await f.request("/?resource=123"))!.text(), "network");
  f.status(503);
  assert.equal(await (await f.request("/"))!.text(), "cached " + shell);
  f.status(404);
  assert.equal((await f.request("/"))!.status, 404);
  f.offline();
  for (const path of ["/", "/saved", "/offline", "/support", "/coverage", "/coverage/cities"]) {
    assert.equal(await (await f.request(path))!.text(), "cached " + shell);
  }
  assert.deepEqual([...f.contents.keys()].sort(), [...assets].sort());
});

test("private, API, search, non-navigation, external and mutation traffic is untouched", async () => {
  const f = fixture();
  await f.lifecycle("install");
  for (const path of ["/account", "/admin", "/community", "/moderation", "/api/search?q=location", "/api/me/saved", "/api/community/conversations", "/_next/static/chunks/x.js", "https://other.test/pwa/offline.js"]) {
    assert.equal(f.request(path), undefined, path);
  }
  assert.equal(f.request("/", "cors"), undefined);
  assert.equal(f.request("/api/saved/export", "cors", "POST"), undefined);
  assert.equal(f.request("/pwa/offline.js?private=query", "cors"), undefined);
  assert.equal(await (await f.request("/pwa/offline.js", "cors"))!.text(), "cached /pwa/offline.js");
  assert.equal(f.fetchCalls.length, 0);
});

