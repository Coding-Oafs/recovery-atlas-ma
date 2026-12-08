import type { Resource } from "./types";

export type ResourceAction = {
  kind:
    | "join"
    | "joining-details"
    | "directions"
    | "intake-phone"
    | "phone"
    | "website"
    | "source";
  label: string;
  href: string;
  external?: boolean;
  display?: string;
};

export function meetingAttendance(r: Resource) {
  const hybrid = r.formats.includes("hybrid");
  return {
    online: hybrid || r.formats.includes("online"),
    inPerson: hybrid || r.formats.includes("in-person"),
  };
}

export function attendanceLabel(r: Resource) {
  const { online, inPerson } = meetingAttendance(r);
  if (online && inPerson) return "Hybrid";
  if (online) return "Online";
  if (inPerson) return "In person";
  return "Attendance format not reported";
}

export function publishedAddress(r: Resource) {
  const address = r.address.trim();
  if (!address) return "";

  // Imports include both street-only and fully formatted addresses.
  const normalize = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const postalCode = r.postalCode?.trim() || r.zip;
  const locality = normalize([r.city, r.state, postalCode].join(" "));
  const normalizedAddress = normalize(address);
  if (locality && normalizedAddress.endsWith(" " + locality)) return address;

  const [, ...addressParts] = address.split(",");
  const existingLocality = " " + normalize(addressParts.join(" ")) + " ";
  const missing = (part: string) =>
    part && !existingLocality.includes(" " + normalize(part) + " ");
  return [
    address,
    missing(r.city) && r.city,
    [missing(r.state) && r.state, missing(postalCode) && postalCode]
      .filter(Boolean)
      .join(" "),
  ]
    .filter(Boolean)
    .join(", ");
}

function phoneDestination(value: string) {
  const number = value
    .trim()
    .match(/^([+0-9(). -]+)(?:\s*(?:ext\.?|x|#)\s*(\d+))?$/i);
  if (!number) return null;
  const digits = number[1].replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  const prefix = number[1].startsWith("+") ? "+" : "";
  return "tel:" + prefix + digits + (number[2] ? ";ext=" + number[2] : "");
}

export function resourceActions(r: Resource): ResourceAction[] {
  const actions: ResourceAction[] = [];
  const attendance = meetingAttendance(r);
  const onlineOnly = Boolean(
    r.meeting && attendance.online && !attendance.inPerson,
  );
  const address = publishedAddress(r);
  const intakePhone = r.meeting ? undefined : r.practical?.intakePhone;
  const intakeHref = intakePhone ? phoneDestination(intakePhone.number) : null;
  const phoneHref = phoneDestination(r.phone);
  const publisherAction: ResourceAction =
    r.website === r.sourceUrl || r.sourceName.startsWith("NPPES")
      ? {
          kind: "source",
          label: "Official listing",
          href: r.sourceUrl,
          external: true,
        }
      : {
          kind: "website",
          label: r.meeting ? "Official website" : "Visit provider website",
          href: r.website,
          external: true,
        };
  const pushDirections = () => {
    if (!address || onlineOnly) return;
    actions.push({
      kind: "directions",
      label: "Get directions",
      href:
        "https://www.google.com/maps/dir/?api=1&destination=" +
        encodeURIComponent(address),
      external: true,
    });
  };
  if (r.meeting && attendance.online) {
    actions.push({
      kind: r.meeting.joinUrl ? "join" : "joining-details",
      label: r.meeting.joinUrl ? "Join online" : "Check joining instructions",
      href: r.meeting.joinUrl || r.website,
      external: true,
    });
  }
  if (r.meeting) pushDirections();
  if (intakeHref && intakePhone)
    actions.push({
      kind: "intake-phone",
      label: "Call intake",
      href: intakeHref,
      display: intakePhone.number,
    });
  if (phoneHref && phoneHref !== intakeHref)
    actions.push({
      kind: "phone",
      label: r.meeting ? "Call listed contact" : "Call listed number",
      href: phoneHref,
      display: r.phone,
    });

  if (
    (!r.meeting || !actions.length) &&
    !actions.some((a) => a.href === publisherAction.href)
  )
    actions.push(publisherAction);
  if (!r.meeting) pushDirections();
  return actions;
}
