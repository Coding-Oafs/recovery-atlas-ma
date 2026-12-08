import { expect, test } from "@playwright/test";
import seed from "../../data/resources.json";

test.use({ timezoneId: "America/New_York", serviceWorkers: "block" });

test.beforeEach(async ({ page }) => {
  await page.route("**/api/auth/**", (route) => route.fulfill({ json: null }));
  await page.route("**/sw.js", (route) => route.abort());
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    route.abort(),
  );
  await page.clock.setFixedTime(new Date("2026-12-12T20:30:00Z"));
});

test("a guest can look up a ZIP and reach directions for tonight's meeting", async ({
  page,
}) => {
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => Boolean(history.state?.atlasDirectory)))
    .toBe(true);
  await page.getByRole("button", { name: "Find a meeting tonight" }).click();
  await page
    .getByRole("textbox", { name: "City and state or ZIP code", exact: true })
    .fill("02215");
  await page.getByRole("button", { name: "Search nearby tonight" }).click();

  await expect(page.locator(".location-status")).toContainText(
    "Boston, MA 02215",
    { timeout: 15000 },
  );
  await expect(page.locator(".meeting-search-summary")).toContainText(
    "Tonight",
  );
  const card = page.locator('[data-resource-id="aa-fireside"]');
  await expect(card).toContainText(/Tonight.+7:30/);
  await expect(card.getByRole("link", { name: /directions/i })).toHaveAttribute(
    "href",
    /destination=.+Boston.+MA.+02215/,
  );
  await expect(
    page.getByRole("heading", { name: /Find your people/ }),
  ).toBeFocused();
});

test("late search offers tomorrow and online without requesting location for online", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-13T03:30:00Z"));
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_, reject) => {
      reject?.({
        code: 1,
        message: "Denied",
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      });
    };
  });
  let locationLookups = 0;
  await page.route("**/api/location", (route) => {
    locationLookups++;
    return route.continue();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Find a meeting tonight" }).click();
  await expect(
    page.getByText("Tonight’s search window has passed."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Search nearby tomorrow morning" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Use my current location" })
    .first()
    .click();
  await expect(
    page.getByRole("region", { name: "Meeting finder" }).getByRole("alert"),
  ).toContainText("Enter a city or ZIP instead.");

  const requested = page.waitForRequest(
    (req) =>
      req.url().endsWith("/api/search") &&
      req.postDataJSON().filters?.format === "online",
  );
  await page
    .getByRole("button", { name: "Find online in the next 24 hours" })
    .click();
  const { filters } = (await requested).postDataJSON();
  expect(filters).toMatchObject({
    format: "online",
    category: "meetings",
    meetingWindow: "24h",
    center: null,
  });
  expect(locationLookups).toBe(0);
});

test("a search retry preserves the second page and Back restores its selected card", async ({
  page,
  context,
}) => {
  const resource = seed.find((entry) => entry.id === "aa-fireside")!;
  let failures = 0;
  const secondPageClocks: string[] = [];
  const rows = Array.from({ length: 21 }, (_, index) => ({
    ...resource,
    name: `Test meeting ${index + 1}`,
    id: `finder-fixture-${index + 1}`,
  }));
  await context.route("**/api/search", async (route) => {
    const { offset, limit, asOf, filters } = route.request().postDataJSON();
    if (filters.meetingWindow === "tonight" && offset === 20) {
      secondPageClocks.push(asOf);
      if (failures++ === 0) {
        await route.fulfill({
          status: 503,
          json: {
            error: "Search is temporarily unavailable. Please try again.",
          },
        });
        return;
      }
    }
    await route.fulfill({
      json: {
        resources: rows.slice(offset, offset + limit),
        total: rows.length,
        mapped: rows.length,
        online_or_unmapped: 0,
      },
    });
  });
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => Boolean(history.state?.atlasDirectory)))
    .toBe(true);
  await page.getByRole("button", { name: "Find a meeting tonight" }).click();
  const firstPage = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/search") &&
      response.request().postDataJSON().filters?.meetingWindow === "tonight",
  );
  await page.getByRole("button", { name: "Find online tonight" }).click();
  await expect((await firstPage).json()).resolves.toMatchObject({ total: 21 });
  await expect(page.locator(".meeting-search-summary")).toContainText(
    "Online meetings",
  );
  const nextPage = page.getByRole("button", {
    name: "Next resources",
    exact: true,
  });
  await expect(nextPage).toBeEnabled();
  await nextPage.click();
  await page.getByRole("button", { name: "Retry search", exact: true }).click();
  await expect(page.locator(".resource-card")).toHaveCount(1);
  expect(secondPageClocks).toHaveLength(2);
  expect(secondPageClocks[0]).toBe(secondPageClocks[1]);
  const target = page.locator('[data-resource-id="finder-fixture-21"]');
  await target.getByRole("button", { name: "View details" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(target.locator(".card-open")).toBeFocused();
  const viewSwitch = page.locator(".mobile-view-switch");
  if (await viewSwitch.isVisible()) {
    await viewSwitch.getByRole("button", { name: "Map", exact: true }).click();
    await viewSwitch.getByRole("button", { name: "List", exact: true }).click();
  }
  await expect(target).toBeVisible();
  await expect(page.locator(".meeting-search-summary")).toContainText(
    "Tonight",
  );
});
