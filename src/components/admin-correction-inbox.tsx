import Link from "next/link";
import { reviewSubmission } from "@/app/admin/actions";
import type { CorrectionGroup } from "@/lib/correction-review";
import { correctionLabels, correctionSource } from "@/lib/corrections";

const date = (timestamp: string) =>
  new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(timestamp));

export default function AdminCorrectionInbox({
  groups,
}: {
  groups: CorrectionGroup[];
}) {
  return (
    <section className="admin-box">
      <h2>Review inbox</h2>
      {!groups.length && <p className="muted">No pending submissions.</p>}
      {groups.map((group) => {
        const through = group.reports.at(-1)!;
        const details = group.listing
          ? correctionSource(group.listing, group.issue)
          : null;
        return (
          <div className="admin-review" key={through.id}>
            <strong>
              {group.listing?.name ?? group.resource_id ?? "New resource"}
            </strong>
            <p>
              {group.issue
                ? correctionLabels[group.issue]
                : through.kind === "new"
                  ? "New resource"
                  : "General correction"}{" "}
              · {group.report_count}{" "}
              {group.report_count === 1 ? "report" : "reports"}
              <br />
              First reported {date(group.first_reported)}
            </p>
            {details && (
              <p>
                <a
                  href={details.sourceUrl}
                  className="text-link"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Listing evidence ↗
                </a>
                {" · "}
                {details.label} {details.checkedAt}
                {" · "}
                <Link
                  className="text-link"
                  href={`/admin/resource/${group.resource_id}`}
                >
                  Edit listing
                </Link>
              </p>
            )}
            {group.report_count > group.reports.length && (
              <p className="muted">
                Showing the oldest {group.reports.length} reports. Remaining
                reports stay pending.
              </p>
            )}
            <ul>
              {group.reports.map((report) => (
                <li key={report.id}>
                  {report.message || "No note provided"}
                  {report.source_url.startsWith("https://") && (
                    <>
                      {" · "}
                      <a
                        className="text-link"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={report.source_url}
                      >
                        Submitted source ↗
                      </a>
                    </>
                  )}
                </li>
              ))}
            </ul>
            <p className="muted">
              Check the evidence, edit the listing if warranted, then resolve
              the reports shown here.
            </p>
            <form action={reviewSubmission} className="saved-tool-buttons">
              <input type="hidden" name="id" value={through.id} />
              <button className="secondary" name="status" value="reviewed">
                Mark shown as reviewed
              </button>
              <button className="secondary" name="status" value="dismissed">
                Dismiss shown reports
              </button>
            </form>
          </div>
        );
      })}
    </section>
  );
}
