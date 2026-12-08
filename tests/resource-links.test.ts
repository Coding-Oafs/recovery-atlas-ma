import assert from "node:assert/strict";
import test from "node:test";
import listings from "../data/resources.json";
import {
  attendanceLabel,
  publishedAddress,
  resourceActions,
} from "../src/lib/resource-links";
import { resourceSchema } from "../src/lib/types";
import { translate } from "../src/lib/i18n";

const clinic = resourceSchema.parse(listings.find((r) => r.kind === "clinic"));
const meeting = resourceSchema.parse(
  listings.find((r) => r.kind === "meeting"),
);

test("directions include complete locality without duplicating published addresses", () => {
  const place = {
    ...clinic,
    address: "1094 Worcester Road",
    city: "Framingham",
    state: "MA",
    zip: "01702",
    postalCode: undefined,
  };
  const fullAddress = "1094 Worcester Road, Framingham, MA 01702";
  assert.equal(publishedAddress(place), fullAddress);
  assert.equal(
    publishedAddress({ ...place, address: fullAddress }),
    fullAddress,
  );
  assert.equal(
    publishedAddress({ ...place, address: "1 Framingham Road" }),
    "1 Framingham Road, Framingham, MA 01702",
  );
  const directions = resourceActions(place).find(
    (a) => a.kind === "directions",
  );
  assert.ok(directions);
  assert.equal(
    new URL(directions.href).searchParams.get("destination"),
    fullAddress,
  );
});

test("meeting actions follow listed attendance and distinguish a direct join from instructions", () => {
  assert.ok(meeting.meeting);
  const joinUrl = "https://example.org/join";
  const schedule = { ...meeting.meeting, joinUrl };
  const hybrid = {
    ...meeting,
    address: "10 Main Street",
    meeting: schedule,
    formats: ["hybrid" as const],
  };
  assert.equal(attendanceLabel(hybrid), "Hybrid");
  assert.deepEqual(
    resourceActions(hybrid)
      .slice(0, 2)
      .map((a) => a.kind),
    ["join", "directions"],
  );
  assert.equal(resourceActions(hybrid)[0].href, joinUrl);
  const online = {
    ...hybrid,
    formats: ["online" as const],
    meeting: { ...schedule, joinUrl: null },
  };
  assert.equal(attendanceLabel(online), "Online");
  assert.equal(resourceActions(online)[0].kind, "joining-details");
  assert.equal(resourceActions(online)[0].href, online.website);
  assert.equal(
    resourceActions(online).some((a) => a.kind === "directions"),
    false,
  );

  const noAddress = { ...hybrid, address: "", formats: ["in-person" as const] };
  assert.equal(attendanceLabel(noAddress), "In person");
  assert.equal(publishedAddress(noAddress), "");
  assert.equal(
    resourceActions(noAddress).some(
      (a) => a.kind === "join" || a.kind === "directions",
    ),
    false,
  );
});

test("care listings only label structured, sourced numbers as intake", () => {
  const registry = {
    ...clinic,
    kind: "provider" as const,
    sourceName: "NPPES public provider registry",
    formats: [],
    address: "",
    phone: "(617) 555-0101 x123",
  };
  assert.equal(resourceActions(registry)[0].label, "Call listed number");
  assert.equal(resourceActions(registry)[0].href, "tel:6175550101;ext=123");
  assert.equal(resourceActions(registry)[1].href, registry.sourceUrl);

  const practical = {
    walkIn: "unknown",
    referral: "unknown",
    minimumAge: null,
    maximumAge: null,
    transit: "",
    entrance: "",
    childcare: "unknown",
    newcomers: "",
    notes: "",
    intakePhone: {
      number: "617-555-0142",
      sourceUrl: "https://example.org/intake",
      checkedAt: "2026-12-08",
    },
  };
  assert.equal(
    resourceSchema.safeParse({
      ...clinic,
      practical: { ...practical, intakePhone: { number: "617-555-0142" } },
    }).success,
    false,
  );
  const program = resourceSchema.parse({
    ...clinic,
    phone: "617-555-0101",
    practical,
  });
  assert.equal(resourceActions(program)[0].label, "Call intake");
  assert.equal(resourceActions(program)[1].label, "Call listed number");
  assert.equal(
    resourceActions({ ...program, phone: "6175550142" }).some(
      (a) => a.kind === "phone",
    ),
    false,
  );
});

test("Spanish primary labels describe the same destinations", () => {
  assert.equal(translate("Get directions", "es"), "Cómo llegar");
  assert.equal(
    translate("Check joining instructions", "es"),
    "Consultar cómo participar",
  );
  assert.equal(translate("Call intake", "es"), "Llamar a admisiones");
  assert.equal(
    translate("Call listed number", "es"),
    "Llamar al número indicado",
  );
});
