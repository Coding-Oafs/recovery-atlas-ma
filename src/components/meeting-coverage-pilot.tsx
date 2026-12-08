import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import {
  meetingCoveragePilots,
  meetingCoverageSql,
  nationalMeetingCoverageSql,
  type MeetingCoverageRow,
} from "@/lib/meeting-coverage-pilot";

type OnlineCoverage = {
  meetings: number;
  withJoin: number;
  oldestReview: string | null;
  newestReview: string | null;
};

const readCoverage = unstable_cache(
  async () => {
    const sql = db();
    const [counties, online] = await Promise.all([
      sql.query(meetingCoverageSql, [
        meetingCoveragePilots.flatMap((pilot) => [...pilot.counties]),
      ]),
      sql.query(nationalMeetingCoverageSql),
    ]);
    return { counties: counties as MeetingCoverageRow[], online: online[0] as OnlineCoverage };
  },
  ["meeting-attendance-coverage-pilot"],
  { revalidate: 1800, tags: ["resources"] },
);

function dateRange(first: string | null, last: string | null) {
  if (!first || !last) return "Not recorded";
  return first === last ? first : `${first} to ${last}`;
}

function availability(count: number, total: number) {
  if (!total) return "—";
  const format = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });
  return `${count.toLocaleString()} of ${total.toLocaleString()} (${format.format(count / total)})`;
}

export default async function MeetingCoveragePilot() {
  const report = process.env.DATABASE_URL ? await readCoverage().catch(() => null) : null;
  return (
    <section aria-labelledby="meeting-coverage-heading">
      <h2 id="meeting-coverage-heading">Meeting attendance coverage pilot</h2>
      <p>
        These counts use published meeting IDs. A shared venue can hold several
        meetings. County assignment uses address-level points inside the 2025
        Census boundaries. Approximate points, unmatched locations and points on
        the boundary are excluded. Use the local finder for current schedules.
      </p>
      {meetingCoveragePilots.map((pilot) => (
        <p key={pilot.label}>
          <strong>{pilot.label}</strong> · {pilot.area} ·{" "}
          <a href={pilot.url} target="_blank" rel="noopener noreferrer">
            {pilot.publisher}
          </a>
        </p>
      ))}
      {report ? (
        <div className="coverage-scroll" tabIndex={0} aria-label="Meeting coverage counts">
          <table className="coverage-table">
            <caption>Published meetings with a street address or direct online joining link</caption>
            <thead>
              <tr>
                <th scope="col">Area and fellowship</th>
                <th scope="col">Meetings</th>
                <th scope="col">Address or join link</th>
                <th scope="col">Listing source review dates</th>
                <th scope="col">Boundary edition</th>
              </tr>
            </thead>
            <tbody>
              {meetingCoveragePilots.flatMap((pilot) =>
                pilot.counties.flatMap((fips) => {
                  const rows = report.counties.filter((row) => row.fips === fips);
                  return rows.length
                    ? rows.map((row) => (
                        <tr key={row.fips + (row.fellowship ?? "")}>
                          <th scope="row">{row.county}{row.fellowship ? ` · ${row.fellowship}` : ""}</th>
                          <td>{row.available ? row.meetings.toLocaleString() : "Pending"}</td>
                          <td>{availability(row.withAddress, row.meetings)}</td>
                          <td>{dateRange(row.oldestReview, row.newestReview)}</td>
                          <td>{row.available ? row.boundaryDate.slice(0, 4) : "Pending"}</td>
                        </tr>
                      ))
                    : [
                        <tr key={fips}>
                          <th scope="row">{pilot.label} · {fips}</th>
                          <td colSpan={4}>Boundary data pending</td>
                        </tr>,
                      ];
                }),
              )}
              <tr>
                <th scope="row">National online meetings</th>
                <td>{report.online.meetings.toLocaleString()}</td>
                <td>{availability(report.online.withJoin, report.online.meetings)}</td>
                <td>{dateRange(report.online.oldestReview, report.online.newestReview)}</td>
                <td>Online</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <p role="status">Live attendance coverage is temporarily unavailable. The local finders above are available.</p>
      )}
    </section>
  );
}
