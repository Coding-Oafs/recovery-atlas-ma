import { test } from "node:test";
import assert from "node:assert/strict";
import data from "../data/resources.json";
import {
  attendancePlanPrint,
  attendancePlanText,
  buildAttendancePlan,
  checkPlanSelection,
} from "../src/lib/attendance-plan";
import { resourceSchema } from "../src/lib/types";

const resources = data.map((r) => resourceSchema.parse(r));
const meeting = resources.find((r) => r.meeting)!;
const provider = resources.find((r) => r.kind === "provider")!;
const now = new Date("2026-12-08T22:00:00Z");
const identity = (value: string) => value;

function planOptions() {
  return {
    ...meeting,
    name: "<script>Untrusted title</script>",
    address: "",
    city: "Online",
    state: "US",
    phone: "",
    formats: ["online"] as const,
    lat: null,
    lng: null,
    meeting: {
      ...meeting.meeting!,
      timezone: "America/New_York",
      days: [2],
      time: "19:00",
      notes: "Private code 12345",
      joinUrl: "https://meet.example.test/?password=privacy-token",
    },
  };
}

test("plans carry the chosen occurrence, selected zone, ordered backups and only public listing links", () => {
  const online = resourceSchema.parse({
    ...planOptions(),
    formats: ["online"],
  });
  const plan = buildAttendancePlan(
    [
      { original: online, status: "published", resource: online },
      { original: provider, status: "published", resource: provider },
    ],
    now,
    { meetingWindow: "today", timeZone: "America/Los_Angeles" },
    "en",
    identity,
  );
  const text = attendancePlanText(plan);
  assert.match(text, /First choice: <script>Untrusted title<\/script>/);
  assert.match(text, /Backup 1:/);
  assert.match(text, /Dec 8, 2026, 4:00 PM PST \(America\/Los_Angeles\)/);
  assert.match(text, /Open the listing for public joining instructions/);
  assert.match(text, /Phone not reported/);
  assert.match(text, /https:\/\/recoveryatlas\.vercel\.app\/\?resource=/);
  assert.doesNotMatch(text, /12345|privacy-token|meet.example.test/);
  const print = attendancePlanPrint(plan, "en", "Print");
  assert.ok(print.includes("&lt;script&gt;Untrusted title&lt;/script&gt;"));
  assert.doesNotMatch(print, /<script>Untrusted title|12345|privacy-token/);
});

test("a cancelled selected occurrence and an unavailable listing appear as explicit status", () => {
  const online = resourceSchema.parse({
    ...planOptions(),
    formats: ["online"],
  });
  const cancelled = {
    ...online,
    meeting: {
      ...online.meeting!,
      exceptions: [
        { date: "2026-12-08", cancelled: true, note: "Private note" },
      ],
    },
  };
  const plan = buildAttendancePlan(
    [
      { original: online, status: "published", resource: cancelled },
      { original: provider, status: "removed" },
    ],
    now,
    { meetingWindow: "today", timeZone: "America/New_York" },
    "en",
    identity,
  );
  const text = attendancePlanText(plan);
  assert.match(text, /No upcoming occurrence matches this plan/);
  assert.match(text, /previously shown occurrence changed/);
  assert.match(text, /no longer available/);
  assert.doesNotMatch(text, /Scheduled meeting:|Private note/);
});

test("listing checks preserve genuine HTTP failures for retry and distinguish withdrawn listings", async (t) => {
  const controller = new AbortController();
  const fetchMock = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 503 }),
  );
  assert.equal(
    (await checkPlanSelection(meeting, controller.signal)).status,
    "unavailable",
  );
  fetchMock.mock.mockImplementation(
    async () => new Response(null, { status: 404 }),
  );
  assert.equal(
    (await checkPlanSelection(meeting, controller.signal)).status,
    "removed",
  );
  fetchMock.mock.mockImplementation(async () => Response.json(meeting));
  assert.equal(
    (await checkPlanSelection(meeting, controller.signal)).status,
    "published",
  );
});
