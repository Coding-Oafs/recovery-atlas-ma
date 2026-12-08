import { z } from "zod";
import type { Resource } from "./types";
import { meetingAttendance } from "./resource-links";

export const correctionLabels = {
  "wrong-time": "Wrong time",
  "wrong-address": "Wrong address",
  "joining-link": "Joining link failed",
  "contact-changed": "Contact changed",
} as const;

const issueSchema = z.enum([
  "wrong-time",
  "wrong-address",
  "joining-link",
  "contact-changed",
]);
export type CorrectionIssue = z.infer<typeof issueSchema>;

export const correctionSubmissionSchema = z
  .object({
    resourceId: z.string().max(150),
    kind: z.enum(["correction", "new"]),
    issue: issueSchema.optional(),
    message: z.string().trim().max(2500),
    sourceUrl: z.union([
      z.literal(""),
      z
        .string()
        .max(600)
        .url()
        .regex(/^https:\/\//i),
    ]),
    website: z.literal(""),
  })
  .refine((report) =>
    report.kind === "new"
      ? !report.resourceId && !report.issue && report.message.length >= 15
      : /^[a-z0-9-]+$/.test(report.resourceId) &&
        (report.issue || report.message.length >= 15),
  );

export function correctionIssues(resource: Resource): CorrectionIssue[] {
  const issues: CorrectionIssue[] = [];
  const { online, inPerson } = meetingAttendance(resource);
  if (resource.meeting) {
    issues.push("wrong-time");
    if (online) issues.push("joining-link");
  }
  if (!resource.meeting || !online || inPerson) issues.push("wrong-address");
  if (resource.phone || !resource.meeting) issues.push("contact-changed");
  return issues;
}

export function correctionSource(
  resource: Resource,
  issue: CorrectionIssue | null,
) {
  if (issue === "wrong-address" && resource.locationEvidence) {
    return {
      sourceUrl: resource.locationEvidence.sourceUrl,
      checkedAt: resource.locationEvidence.checkedAt,
      label: "Location source checked",
    };
  }
  const evidenceField = issue === "contact-changed" ? "contact" : "schedule";
  const evidence =
    issue === "wrong-time" ||
    issue === "joining-link" ||
    issue === "contact-changed"
      ? (resource.evidence ?? [])
          .filter((entry) => entry.field === evidenceField)
          .sort((a, b) => b.checkedAt.localeCompare(a.checkedAt))[0]
      : undefined;
  return evidence
    ? { ...evidence, label: "Field evidence checked" }
    : {
        sourceUrl: resource.sourceUrl,
        checkedAt: resource.sourceCheckedAt,
        label: "Listing source reviewed",
      };
}
