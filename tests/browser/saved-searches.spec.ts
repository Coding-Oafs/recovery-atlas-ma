import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
  savedSearchChangeSchema,
  type SavedSearch,
} from "../../src/lib/saved-search";

// These tests deliberately mock the account API. Keep the PWA worker out of
// this suite so WebKit cannot bypass the interception after it claims the page.
// The worker itself is covered separately by the PWA browser tests.
test.use({ serviceWorkers: "block" });

const id = "f78c34c1-302a-4b68-bf37-3a5df970ac49";

async function setup(page: Page, signedIn = true) {
  const searches: SavedSearch[] = [];
  const requests: Array<{
    filters: Record<string, unknown>;
    offset: number;
    asOf: string;
  }> = [];
  let fail = false;
  await page.route("**/sw.js", (route) => route.abort());
  await page.route("**/api/auth/**", (route) =>
    route.fulfill({
      json: signedIn
        ? {
            user: {
              id: "account-a",
              name: "Atlas tester",
              email: "test@accounts.invalid",
              emailVerified: false,
            },
            session: {
              id: "session-a",
              userId: "account-a",
              expiresAt: new Date(Date.now() + 86400000).toISOString(),
            },
          }
        : null,
    }),
  );
  await page.route("**/api/me/saved", (route) =>
    route.fulfill({ json: { ids: [] } }),
  );
  await page.route("**/api/me/collections", (route) =>
    route.fulfill({ json: { collections: [], items: [] } }),
  );
  await page.route("**/api/me/searches", async (route) => {
    if (!signedIn)
      return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (route.request().method() === "GET")
      return route.fulfill({ json: { searches } });
    if (fail)
      return route.fulfill({ status: 503, json: { error: "Unavailable" } });
    const body = savedSearchChangeSchema.parse(route.request().postDataJSON());
    if (body.action === "create") {
      const search = { id, name: body.name, criteria: body.criteria };
      searches.push(search);
      return route.fulfill({ status: 201, json: { search } });
    }
    const index = searches.findIndex((s) => s.id === body.id);
    if (index === -1)
      return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (body.action === "delete") {
      searches.splice(index, 1);
      return route.fulfill({ json: { ok: true } });
    }
    const search = (searches[index] =
      body.action === "rename"
        ? { ...searches[index], name: body.name }
        : { ...searches[index], criteria: body.criteria });
    return route.fulfill({ json: { search } });
  });
  await page.route("**/api/search", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({
      json: { resources: [], total: 100, mapped: 0, online_or_unmapped: 100 },
    });
  });
  await page.route("**/api/map", (route) =>
    route.fulfill({ json: { pins: [], represented: 0 } }),
  );
  await page.route("**/api/facets", (route) => route.fulfill({ json: {} }));
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    route.abort(),
  );
  return {
    searches,
    requests,
    failChanges: () => {
      fail = true;
    },
  };
}

test("save, reopen from profile, replace, rename and remove an account search", async ({
  page,
}) => {
  const { searches, requests } = await setup(page);
  await page.goto("/");
  const keywords = page.getByRole("textbox", { name: "Search keywords" });
  await expect(keywords).toBeEnabled();
  await keywords.fill("evening fellowship");
  await page.getByLabel("Attendance format").selectOption("online");
  await page
    .getByRole("button", { name: "Saved searches", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Saved searches" });
  await dialog.getByLabel("Name this search").fill("My evening meetings");
  await dialog.getByRole("button", { name: "Save current search" }).click();
  await expect(dialog.getByText("Search saved to your account.")).toBeVisible();
  expect(searches[0].criteria.filters.query).toBe("evening fellowship");
  expect(searches[0].criteria.filters.format).toBe("online");
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await keywords.fill("different");
  await expect.poll(() => requests.at(-1)?.filters.query).toBe("different");
  await page.goto("/saved");
  await expect(
    page.getByRole("heading", { name: "My evening meetings" }),
  ).toBeVisible();
  const oldClock = requests.at(-1)?.asOf;
  await page.getByRole("link", { name: "Run search" }).click();
  await expect(keywords).toHaveValue("evening fellowship");
  await expect(page.getByLabel("Attendance format")).toHaveValue("online");
  await expect
    .poll(() => requests.at(-1)?.filters.query)
    .toBe("evening fellowship");
  expect(requests.at(-1)?.offset).toBe(0);
  await expect.poll(() => requests.at(-1)?.asOf).not.toBe(oldClock);
  expect(page.url()).not.toContain("evening");
  expect(page.url()).not.toContain("saved-search=");
  await keywords.fill("new filters");
  await page
    .getByRole("button", { name: "Saved searches", exact: true })
    .click();
  await dialog.getByRole("button", { name: "Update filters" }).click();
  await dialog.getByRole("button", { name: "Replace filters" }).click();
  await expect(dialog.getByText("Saved search updated.")).toBeVisible();
  expect(searches[0].criteria.filters.query).toBe("new filters");
  await dialog.getByRole("button", { name: "Rename" }).click();
  await dialog.getByLabel("New search name").fill("Updated search");
  await dialog.getByRole("button", { name: "Save name" }).click();
  await expect(
    dialog.getByRole("heading", { name: "Updated search" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Remove", exact: true }).click();
  await dialog.getByRole("button", { name: "Remove search" }).click();
  await expect(dialog.getByText("Search removed.")).toBeVisible();
  expect(searches).toHaveLength(0);
});

test("guests are prompted to sign in and inaccessible search IDs do not restore filters", async ({
  page,
}) => {
  await setup(page, false);
  await page.goto("/#saved-search=" + id);
  const dialog = page.getByRole("dialog", { name: "Saved searches" });
  await expect(dialog.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Save current search" }),
  ).toHaveCount(0);
});

test("failed saves do not appear in the account and inaccessible IDs give a clear error", async ({
  page,
}) => {
  const { searches, failChanges } = await setup(page);
  await page.goto("/#saved-search=" + id);
  const dialog = page.getByRole("dialog", { name: "Saved searches" });
  await expect(
    dialog.getByText("That saved search is unavailable in this account."),
  ).toBeVisible();
  failChanges();
  await dialog.getByLabel("Name this search").fill("Unavailable test");
  await dialog.getByRole("button", { name: "Save current search" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Unavailable");
  expect(searches).toHaveLength(0);
  await expect(
    dialog.getByText("No saved searches yet.", { exact: false }),
  ).toBeVisible();
});
