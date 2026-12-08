"use client";
import type { Resource, Filters } from "@/lib/types";
import { useLanguage } from "./language-provider";
import { NextTime, SourceDate } from "./resource-time";
import AddCalendar from "./add-calendar";
import { attendanceLabel, meetingAttendance } from "@/lib/resource-links";
export function ListingSummary({
  resource: r,
  now,
  timeFilters,
}: {
  resource: Resource;
  now: Date | null;
  timeFilters?: Filters;
}) {
  const { t } = useLanguage();
  const attendance = meetingAttendance(r);
  const place = [r.city, r.state].filter(Boolean).join(", ");
  const onlineOnly = r.meeting && attendance.online && !attendance.inPerson;
  return (
    <section className="listing-summary stack" aria-label={t("At a glance")}>
      <h3>{t("At a glance")}</h3>
      <p>
        {r.meeting ? (
          <>
            {t("Next scheduled meeting")}:{" "}
            <NextTime resource={r} now={now} timeFilters={timeFilters} />
          </>
        ) : (
          r.services.slice(0, 3).join(" · ") || t("Services not reported")
        )}
      </p>
      <p>
        {[
          r.meeting ? t(attendanceLabel(r)) : r.formats.map(t).join(" · "),
          onlineOnly ? "" : place,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {r.meeting && !onlineOnly && r.practical?.entrance && (
        <p>{r.practical.entrance}</p>
      )}
      <p className="small muted">
        {t("Source reviewed")}: <SourceDate value={r.sourceCheckedAt} />.{" "}
        {t("Confirm current details before attending.")}
      </p>
    </section>
  );
}
export function MeetingSchedule({
  resource: r,
  now,
  timeFilters,
}: {
  resource: Resource;
  now: Date | null;
  timeFilters?: Filters;
}) {
  const { t, language } = useLanguage();
  if (!r.meeting) return null;
  return (
    <section className="detail-section">
      <h3>{t("Meeting schedule & joining")}</h3>
      <p className="schedule-next">
        {t("Next matching schedule")}:{" "}
        <NextTime resource={r} now={now} timeFilters={timeFilters} />
      </p>
      <p>
        {r.meeting.days
          .map((d) =>
            new Intl.DateTimeFormat(language === "es" ? "es-US" : "en-US", {
              weekday: "long",
              timeZone: "UTC",
            }).format(new Date(Date.UTC(2026, 10, 15 + d))),
          )
          .join(", ")}{" "}
        · {r.meeting.time} · {r.meeting.timezone} ·{" "}
        {r.meeting.duration === null
          ? t("Duration not reported")
          : `${r.meeting.duration} ${t("minutes")}`}
      </p>
      <p className="muted">
        {t(
          "The next occurrence uses your selected search time zone, or your device time zone. The recurring schedule uses the group's source time zone. Confirm schedule changes with the group.",
        )}
      </p>
      <p lang="en">
        {r.meeting.notes ||
          t(
            "Participation rules are not reported. Check whether visitors can attend and ask the group what to expect.",
          )}
      </p>
      {(r.meeting.exceptions ?? [])
        .filter((e) => e.cancelled)
        .map((e) => (
          <p className="notice" key={e.date}>
            {t("Cancelled")}: {e.date} · {e.note}
          </p>
        ))}
      <AddCalendar resource={r} timeFilters={timeFilters} />
    </section>
  );
}
