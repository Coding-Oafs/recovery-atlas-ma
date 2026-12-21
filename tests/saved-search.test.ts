import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultFilters } from "../src/lib/search";
import { meetingTimeBounds } from "../src/lib/meeting-time";
import {
  savedSearchChangeSchema,
  savedSearchCriteriaSchema,
  savedSearchIdFromHash,
  savedSearchLink,
  savedSearchListSchema,
  savedSearchLimit,
} from "../src/lib/saved-search";

const id = "f78c34c1-302a-4b68-bf37-3a5df970ac49";
const criteria = {
  version: 1,
  filters: {
    ...defaultFilters,
    query: "evening",
    category: "meetings",
    fellowship: "AA",
    format: "hybrid",
    state: "MA",
    center: { lat: 42.3, lng: -71.1 },
    radius: 10,
    meetingWindow: "today",
    startAfter: "17:00",
    timeZone: "America/New_York",
    savedOnly: true,
  },
  locationLabel: "Boston, MA",
} as const;

test("saved searches round trip all criteria but exclude transient search/session state", () => {
  const saved = savedSearchChangeSchema.parse({
    action: "create",
    name: "  Evening AA  ",
    criteria: {
      ...criteria,
      asOf: "2026-12-20",
      offset: 40,
      saved: ["resource"],
      user_id: "other",
    },
    user_id: "other",
  });
  assert.deepEqual(saved, {
    action: "create",
    name: "Evening AA",
    criteria: {
      ...criteria,
      filters: { ...criteria.filters, uncertainOnly: false },
    },
  });
  assert.equal(
    savedSearchCriteriaSchema.parse(JSON.parse(JSON.stringify(criteria)))
      .filters.radius,
    10,
  );
});

test("relative windows advance while a fixed meeting date remains fixed", () => {
  const parsed = savedSearchCriteriaSchema.parse(criteria);
  const day1 = new Date("2026-12-20T15:00:00Z"),
    day2 = new Date("2026-12-21T15:00:00Z");
  const first = meetingTimeBounds(parsed.filters, day1),
    second = meetingTimeBounds(parsed.filters, day2);
  assert.ok(second.start > first.start);
  const fixed = {
    ...parsed.filters,
    meetingWindow: "date" as const,
    meetingDate: "2026-12-28",
  };
  assert.equal(
    meetingTimeBounds(fixed, day1).start.toISOString(),
    meetingTimeBounds(fixed, day2).start.toISOString(),
  );
});

test("invalid IDs, blank or long names, bounds, filter values and versions are rejected", () => {
  for (const invalid of [
    { action: "create", name: " ", criteria },
    { action: "create", name: "a".repeat(61), criteria },
    {
      action: "create",
      name: "Example",
      criteria: { ...criteria, version: 2 },
    },
    {
      action: "create",
      name: "Example",
      criteria: { ...criteria, filters: { ...criteria.filters, radius: -10 } },
    },
    {
      action: "replace",
      id,
      criteria: {
        ...criteria,
        filters: { ...criteria.filters, bounds: [10, 10, 0, 0] },
      },
    },
    { action: "rename", id: "not-a-uuid", name: "Example" },
    { action: "delete", id: "not-a-uuid" },
  ])
    assert.equal(savedSearchChangeSchema.safeParse(invalid).success, false);
  const searches = Array.from({ length: savedSearchLimit + 1 }, () => ({
    id,
    name: "Example",
    criteria,
  }));
  assert.equal(savedSearchListSchema.safeParse({ searches }).success, false);
});

test("opening a profile search uses an opaque UUID fragment only", () => {
  assert.equal(
    savedSearchIdFromHash(
      new URL(savedSearchLink(id), "https://example.com").hash,
    ),
    id,
  );
  assert.equal(savedSearchIdFromHash("#saved-search=private+keyword"), null);
  assert.equal(savedSearchIdFromHash("#results"), null);
  assert.ok(!savedSearchLink(id).includes(criteria.filters.query));
});
