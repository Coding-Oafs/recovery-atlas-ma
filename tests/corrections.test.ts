import assert from "node:assert/strict";
import { test } from "node:test";
import raw from "../data/resources.json";
import {
  correctionIssues,
  correctionSource,
  correctionSubmissionSchema,
} from "../src/lib/corrections";
import { resourceSchema } from "../src/lib/types";

const submission = {
  kind: "correction",
  resourceId: "sample-meeting",
  issue: "wrong-time",
  message: "",
  sourceUrl: "",
  website: "",
};
const resources = raw.map((row) => resourceSchema.parse(row));
const meeting = resources.find((row) => row.meeting)!;

test("a selected correction issue is sufficient and identifies an existing listing", () => {
  assert.ok(correctionSubmissionSchema.safeParse(submission).success);
  for (const fields of [
    { issue: "unsupported" },
    { resourceId: "" },
    { resourceId: "../admin" },
    { website: "bot" },
    { sourceUrl: "http://example.org" },
    { kind: "new", resourceId: "" },
    { issue: undefined },
  ]) {
    assert.equal(
      correctionSubmissionSchema.safeParse({ ...submission, ...fields })
        .success,
      false,
    );
  }
  assert.ok(
    correctionSubmissionSchema.safeParse({
      ...submission,
      kind: "new",
      resourceId: "",
      issue: undefined,
      message: "A factual new listing.",
    }).success,
  );
});

test("report controls match supported attendance and contact options", () => {
  assert.deepEqual(
    correctionIssues({ ...meeting, formats: ["online"], phone: "" }),
    ["wrong-time", "joining-link"],
  );
  assert.deepEqual(
    correctionIssues({
      ...meeting,
      formats: ["hybrid"],
      phone: "555-555-5555",
    }),
    ["wrong-time", "joining-link", "wrong-address", "contact-changed"],
  );
  assert.deepEqual(
    correctionIssues({ ...meeting, meeting: null, formats: [], phone: "" }),
    ["wrong-address", "contact-changed"],
  );
});

test("review inbox distinguishes relevant dated evidence from whole-listing review", () => {
  assert.equal(
    correctionSource(meeting, "wrong-time").label,
    "Listing source reviewed",
  );
  const withEvidence = {
    ...meeting,
    evidence: [
      {
        field: "schedule" as const,
        sourceUrl: "https://example.org/time",
        checkedAt: "2026-11-12",
        note: "Published schedule",
        expiresAt: null,
      },
      {
        field: "contact" as const,
        sourceUrl: "https://example.org/contact",
        checkedAt: "2026-12-04",
        note: "Published contact",
        expiresAt: null,
      },
    ],
  };
  assert.equal(
    correctionSource(withEvidence, "wrong-time").sourceUrl,
    "https://example.org/time",
  );
  assert.equal(
    correctionSource(withEvidence, "contact-changed").checkedAt,
    "2026-12-04",
  );
});
