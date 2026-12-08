import { test, expect } from "@playwright/test";
import seed from "../../data/resources.json";

test.use({ serviceWorkers: "block" });

test("a guest can reorder, copy and print a two-resource plan", async ({
  page,
  context,
}) => {
  const meeting = {
    ...seed.find((r) => r.meeting)!,
    id: "fixture-meeting",
    name: "Fixture evening meeting",
    address: "",
    lat: null,
    lng: null,
    formats: ["online"],
    phone: "",
    meeting: {
      ...seed.find((r) => r.meeting)!.meeting!,
      joinUrl: "https://meet.example.test/?password=fixture-secret",
      notes: "Private instructions fixture-secret",
    },
  };
  const care = {
    ...seed.find((r) => r.kind === "provider")!,
    id: "fixture-care",
    name: "Fixture care practice",
  };
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error("Fixture clipboard blocked");
        },
      },
    });
  });
  await page.route("**/api/auth/**", (route) => route.fulfill({ json: null }));
  await page.route("**/sw.js", (route) => route.abort());
  await page.route("**/api/facets", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/map", (route) =>
    route.fulfill({ json: { pins: [], represented: 0 } }),
  );
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    route.abort(),
  );
  await context.route("**/api/search", (route) =>
    route.fulfill({
      json: {
        resources: [meeting, care],
        total: 2,
        mapped: 1,
        online_or_unmapped: 1,
      },
    }),
  );
  await context.route("**/api/resources/fixture-meeting", (route) =>
    route.fulfill({ json: meeting }),
  );
  await context.route("**/api/resources/fixture-care", (route) =>
    route.fulfill({ json: care }),
  );
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => Boolean(history.state?.atlasDirectory)))
    .toBe(true);
  for (const listing of [meeting, care]) {
    await page
      .locator('.resource-card[data-resource-id="' + listing.id + '"]')
      .getByRole("button", { name: "Compare", exact: true })
      .click();
  }
  await page.getByRole("button", { name: "Make a plan", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Make a plan" });
  await expect(
    dialog.getByRole("heading", {
      name: "First choice · Fixture evening meeting",
    }),
  ).toBeVisible();
  await dialog
    .getByRole("combobox", { name: /Fixture care practice/ })
    .selectOption("0");
  await expect(
    dialog.getByRole("heading", { name: "Backup 1 · Fixture evening meeting" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Copy plan", exact: true }).click();
  const text = await dialog
    .getByRole("textbox", { name: "Plan text" })
    .inputValue();
  expect(text).toContain("First choice: Fixture care practice");
  expect(text).toContain("Backup 1: Fixture evening meeting");
  expect(text).toContain("Open the listing for public joining instructions");
  expect(text).not.toContain("fixture-secret");

  const printWindow = page.waitForEvent("popup");
  await dialog
    .getByRole("button", { name: "Open print view", exact: true })
    .click();
  const print = await printWindow;
  await expect(
    print.getByRole("heading", { name: "Recovery Atlas attendance plan" }),
  ).toBeVisible();
  await expect(
    print.getByRole("heading", { name: "First choice: Fixture care practice" }),
  ).toBeVisible();
  await expect(
    print.getByRole("link", { name: /resource=fixture-meeting/ }),
  ).toHaveAttribute(
    "href",
    "https://recoveryatlas.vercel.app/?resource=fixture-meeting",
  );
  await expect(print.locator("body")).not.toContainText("fixture-secret");
});
