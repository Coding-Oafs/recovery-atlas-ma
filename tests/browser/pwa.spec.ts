import { test, expect } from "@playwright/test";

test("manifest, icons, Apple metadata and mobile install instructions", async ({ page, request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBeTruthy();
  const manifest = await response.json();
  expect(manifest).toMatchObject({ id: "/", scope: "/", start_url: "/", display: "standalone", name: "Recovery Atlas" });
  for (const [url, size] of [["/pwa/icon-192-v2.png", 192], ["/pwa/icon-512-v2.png", 512], ["/pwa/maskable-512-v2.png", 512], ["/pwa/apple-touch-icon-v2.png", 180]] as const) {
    const image = await request.get(url);
    expect(image.ok()).toBeTruthy();
    const bytes = await image.body();
    expect(bytes.readUInt32BE(16)).toBe(size);
    expect(bytes.readUInt32BE(20)).toBe(size);
  }
  await page.goto("/");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/pwa/apple-touch-icon-v2.png");
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
  // On iPhone, where the native install prompt is unavailable, show instructions.
  if (test.info().project.name === "mobile-webkit") {
    await page.getByRole("button", { name: "Install app" }).click();
    await expect(page.getByRole("heading", { name: "Add to your Home Screen" })).toBeVisible();
    await expect(page.getByText(/Add to Home Screen, enable Open as Web App/)).toBeVisible();
    await expect(page.locator(".pwa-actions a", { hasText: "Offline resources" })).toBeVisible();
    await page.getByRole("button", { name: "Close instructions" }).click();
    await expect(page.getByRole("heading", { name: "Add to your Home Screen" })).toBeHidden();
  }
});

test("offline launch displays explicit snapshot, removes it and reconnects without caching private requests", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Service worker offline simulation requires Chromium in this CI suite.");
  await page.goto("/");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.evaluate(async () => {
    await caches.open("atlas-test-unrelated");
    localStorage.setItem("atlas:offline:resources", JSON.stringify({
      exportedAt: "2026-01-15T12:00:00Z",
      resources: [{ id: "test", name: "Sample saved meeting", address: "Sample address", sourceUrl: "https://example.com/", meeting: { days: [1], time: "19:00", timezone: "America/New_York" } }],
    }));
    await fetch("/api/health");
  });
  await context.setOffline(true);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Your offline resources" })).toBeVisible();
  await expect(page.getByText(/not live/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sample saved meeting" })).toBeVisible();
  await expect(page.getByText(/Saved schedule: Monday/)).toBeVisible();
  const keys = await page.evaluate(async () => (await (await caches.open("atlas-public-v3")).keys()).map(r => new URL(r.url).pathname));
  expect(keys.sort()).toEqual(["/pwa/apple-touch-icon-v2.png", "/pwa/icon-192-v2.png", "/pwa/icon-512-v2.png", "/pwa/maskable-512-v2.png", "/pwa/offline.css", "/pwa/offline.html", "/pwa/offline.js"].sort());
  await page.getByRole("button", { name: "Remove offline copy from this device" }).click();
  await expect(page.getByText(/No offline copy is stored/)).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("link", { name: "Try online directory" }).click();
  await expect(page.getByRole("button", { name: "Install app" })).toBeVisible();
});

