import type { MeetingTimeFilters } from "./meeting-time";
import type { Resource } from "./types";
import { escapePrint, printDocument } from "./print-layout";
import { resourceLink } from "./directory-navigation";
import {
  meetingAttendance,
  publishedAddress,
  resourceActions,
} from "./resource-links";
import { nextMeeting } from "./search";
import { publicSiteUrl } from "./site";

export type PlanSelection = {
  original: Resource;
} & (
  | { status: "published"; resource: Resource }
  | { status: "removed" }
  | { status: "unavailable" }
);

type PlanEntry = {
  id: string;
  name: string;
  priority: string;
  details: string[];
  href: string;
};

type AttendancePlan = {
  title: string;
  prepared: string;
  notice: string;
  listingLabel: string;
  entries: PlanEntry[];
};

export async function checkPlanSelection(
  original: Resource,
  signal: AbortSignal,
): Promise<PlanSelection> {
  try {
    const response = await fetch(
      "/api/resources/" + encodeURIComponent(original.id),
      { signal, cache: "no-store" },
    );
    if (response.status === 404) return { original, status: "removed" };
    if (response.ok) {
      const resource: Resource = await response.json();
      if (resource.id === original.id)
        return { original, resource, status: "published" };
    }
  } catch {
    // Preserve the selected name and the public listing link for retry.
  }
  return { original, status: "unavailable" };
}

function publicAccessDetail(
  resource: Resource,
  directions: boolean,
  t: (s: string) => string,
) {
  const entrance = resource.practical?.entrance.trim();
  // The plan is designed for sharing. Skip free-text instructions that may contain a code or link.
  if (
    directions &&
    entrance &&
    !/\b(?:pass[\s-]*(?:code|word)|(?:access|door|entry|meeting|lockbox)[\s-]*(?:code|id)|pin)\b|https?:\/\//i.test(
      entrance,
    )
  )
    return t("Entrance") + ": " + entrance;
  if (
    resource.accessibility.some((value) =>
      /^wheelchair[- ]accessible$/i.test(value),
    )
  )
    return t("Wheelchair accessible");
  if (resource.practical?.referral === "yes")
    return t("Referral reported as required");
  if (resource.practical?.walkIn === "yes") return t("Walk-in access reported");
  if (resource.practical?.childcare === "yes") return t("Childcare reported");
  return null;
}

export function buildAttendancePlan(
  selections: PlanSelection[],
  preparedAt: Date,
  timeFilters: Partial<MeetingTimeFilters>,
  language: string,
  t: (s: string) => string,
): AttendancePlan {
  const locale = language === "es" ? "es-US" : "en-US";
  const prepared = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: timeFilters.timeZone,
  }).format(preparedAt);
  const entries = selections.map((selection, index): PlanEntry => {
    const { original } = selection;
    const entry = {
      id: original.id,
      name: original.name,
      priority: index === 0 ? t("First choice") : t("Backup") + " " + index,
      details: [] as string[],
      href: publicSiteUrl + resourceLink(original.id),
    };
    if (selection.status === "removed") {
      entry.details.push(t("This listing is no longer available."));
      return entry;
    }
    if (selection.status === "unavailable") {
      entry.details.push(
        t("Could not check this listing. Use the listing link to try again."),
      );
      return entry;
    }
    const { resource } = selection;
    entry.name = resource.name;
    const typeAndFormat = [
      resource.fellowship ??
        (resource.meeting ? t("Meeting") : resource.services[0]),
      resource.formats.map(t).join(", "),
    ]
      .filter(Boolean)
      .join(" · ");
    if (typeAndFormat) entry.details.push(typeAndFormat);

    if (resource.meeting) {
      const occurrence = nextMeeting(resource, preparedAt, timeFilters);
      const previous = nextMeeting(original, preparedAt, timeFilters);
      if (occurrence) {
        const timeZone = timeFilters.timeZone || resource.meeting.timezone;
        const time = new Intl.DateTimeFormat(locale, {
          weekday: "short",
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          timeZone,
          timeZoneName: "short",
        }).format(occurrence);
        entry.details.push(
          t("Scheduled meeting") + ": " + time + " (" + timeZone + ")",
        );
      } else {
        entry.details.push(
          t(
            "No upcoming occurrence matches this plan. Check the current schedule.",
          ),
        );
      }
      if (previous && previous.getTime() !== occurrence?.getTime())
        entry.details.push(
          t(
            "The previously shown occurrence changed. Check the current schedule.",
          ),
        );
    }

    const actions = resourceActions(resource);
    const directions = actions.some((a) => a.kind === "directions");
    const attendance = meetingAttendance(resource);
    if (directions) {
      entry.details.push(t("Address") + ": " + publishedAddress(resource));
    } else if (
      attendance.inPerson ||
      (!resource.meeting && !resource.formats.includes("telehealth"))
    ) {
      entry.details.push(t("Address not reported"));
    }
    if (attendance.online)
      entry.details.push(
        t("Open the listing for public joining instructions."),
      );
    const phone = actions.find(
      (a) => a.kind === "intake-phone" || a.kind === "phone",
    );
    if (phone) {
      entry.details.push(
        t(phone.label) + ": " + (phone.display ?? phone.href.slice(4)),
      );
    } else if (resource.meeting) {
      entry.details.push(t("Phone not reported"));
      if (attendance.inPerson && !directions)
        entry.details.push(
          t("Open the listing to check with the group before traveling."),
        );
    } else {
      entry.details.push(
        t("Phone not reported. Open the listing for contact options."),
      );
    }
    const access = publicAccessDetail(resource, directions, t);
    if (access) entry.details.push(access);
    return entry;
  });
  return {
    title: t("Recovery Atlas attendance plan"),
    prepared: t("Prepared") + ": " + prepared,
    notice: t("Check the current listing before traveling or joining."),
    listingLabel: t("Public listing"),
    entries,
  };
}

export function attendancePlanText(plan: AttendancePlan) {
  return [
    [plan.title, plan.prepared, plan.notice].join("\n"),
    ...plan.entries.map((entry) =>
      [
        entry.priority + ": " + entry.name,
        ...entry.details,
        plan.listingLabel + ": " + entry.href,
      ].join("\n"),
    ),
  ].join("\n\n");
}

export function attendancePlanPrint(
  plan: AttendancePlan,
  language: string,
  printLabel: string,
) {
  return printDocument({
    language,
    title: plan.title,
    printLabel,
    content:
      "<p>" +
      escapePrint(plan.prepared) +
      "</p>" +
      '<p class="small">' +
      escapePrint(plan.notice) +
      "</p>" +
      plan.entries
        .map(
          (entry) =>
            "<article><h2>" +
            escapePrint(entry.priority + ": " + entry.name) +
            "</h2>" +
            entry.details
              .map((detail) => "<p>" + escapePrint(detail) + "</p>")
              .join("") +
            "<p>" +
            escapePrint(plan.listingLabel) +
            ': <a rel="noreferrer" href="' +
            escapePrint(entry.href) +
            '">' +
            escapePrint(entry.href) +
            "</a></p></article>",
        )
        .join(""),
  });
}
