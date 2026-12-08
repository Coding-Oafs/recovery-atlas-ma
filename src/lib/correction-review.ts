import "server-only";
import { db } from "./db";
import type { CorrectionIssue } from "./corrections";
import type { Resource } from "./types";

export type CorrectionGroup = {
  resource_id: string | null;
  issue: CorrectionIssue | null;
  report_count: number;
  first_reported: string;
  queue_size: number;
  listing: Resource | null;
  reports: {
    id: string;
    kind: "new" | "correction";
    message: string;
    source_url: string;
  }[];
};

export async function pendingCorrectionGroups() {
  const groups = await db()`
    WITH grouped AS (
      SELECT resource_id, issue, CASE WHEN issue IS NULL THEN id END AS single_id,
        count(*)::int AS report_count, min(created_at) AS first_reported
      FROM submissions
      WHERE status = 'pending'
      GROUP BY 1, 2, 3
    ), visible AS (
      SELECT grouped.*, count(*) OVER()::int AS queue_size
      FROM grouped
      ORDER BY (issue IS NOT NULL) DESC, first_reported, resource_id, issue, single_id
      LIMIT 50
    )
    SELECT visible.*, r.data AS listing, evidence.reports
    FROM visible
    LEFT JOIN resources r ON r.id = visible.resource_id
    CROSS JOIN LATERAL (
      SELECT jsonb_agg(to_jsonb(report) ORDER BY report.created_at, report.id) AS reports
      FROM (
        SELECT id, kind, message, source_url, created_at
        FROM submissions s
        WHERE s.status = 'pending'
          AND (s.id = visible.single_id OR
            (s.resource_id = visible.resource_id AND s.issue = visible.issue))
        ORDER BY s.created_at, s.id
        LIMIT 10
      ) report
    ) evidence
    ORDER BY (visible.issue IS NOT NULL) DESC, visible.first_reported, visible.resource_id, visible.issue, visible.single_id
  `;
  return groups as CorrectionGroup[];
}

export async function resolveCorrectionGroup(
  throughId: string,
  status: "reviewed" | "dismissed",
) {
  await db()`
    WITH boundary AS (
      SELECT id, resource_id, issue, created_at
      FROM submissions WHERE id = ${throughId}::uuid AND status = 'pending'
    ), changed AS (
      UPDATE submissions s SET status = ${status}, reviewed_at = now()
      FROM boundary b
      WHERE s.status = 'pending'
        AND (s.id = b.id OR
          (s.resource_id = b.resource_id AND s.issue = b.issue
            AND (s.created_at, s.id) < (b.created_at, b.id)))
      RETURNING s.id, s.resource_id, s.issue
    )
    INSERT INTO audit_events(action, resource_id, after_data)
    SELECT 'review-submission', min(resource_id),
      jsonb_build_object('status', ${status}::text, 'issue', min(issue),
        'submissionIds', jsonb_agg(id ORDER BY id))
    FROM changed
    HAVING count(*) > 0
  `;
}
