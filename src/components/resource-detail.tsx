"use client";
import { useState } from "react";
import { useLanguage, T } from "./language-provider";
import { CompareButton, NextStepChecklist } from "./shortlist-tools";
import { ListingSummary, MeetingSchedule } from "./listing-content";
import { MapPin, ArrowUpRight, Bookmark, Check, Flag } from "lucide-react";
import Modal from "./modal";
import PracticalDetails from "./practical-details";
import ResourceActions, { ShareResource } from "./resource-actions";
import { CareContactDetails } from "./care-contact";
import { meetingAttendance, publishedAddress } from "@/lib/resource-links";
import { useSaved } from "./saved-provider";
import type { Resource, Filters } from "@/lib/types";
import CorrectionForm, { CorrectionButtons } from "./correction-form";
import { correctionIssues } from "@/lib/corrections";
export { SourceDate, NextTime } from "./resource-time";
import { SourceDate } from "./resource-time";
export { CorrectionForm };
export default function ResourceDetail({
  resource: r,
  onClose,
  onShowMap,
  saved,
  onSave,
  now,
  timeFilters,
}: {
  resource: Resource;
  onClose: () => void;
  onShowMap?: () => void;
  saved: boolean;
  onSave: () => void;
  now: Date | null;
  timeFilters?: Filters;
}) {
  const [correction, setCorrection] = useState(false),
    { loading: savesLoading } = useSaved(),
    { t, language } = useLanguage();
  const attendance = meetingAttendance(r);
  const onlineOnly = r.meeting && attendance.online && !attendance.inPerson;
  const address = publishedAddress(r);
  const issues = correctionIssues(r);
  return (
    <Modal
      open
      onClose={onClose}
      title={r.name}
      description={[
        r.fellowship ||
          t(
            r.meeting
              ? "Meeting"
              : r.kind === "provider"
                ? "Care provider"
                : "Treatment & support",
          ),
        ...(onlineOnly
          ? [t("Online only")]
          : [r.city, r.state].filter(Boolean)),
      ].join(" · ")}
      wide
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        document
          .querySelector<HTMLElement>(`[data-resource-id="${r.id}"] .card-open`)
          ?.focus({ preventScroll: true });
      }}
    >
      <ListingSummary resource={r} now={now} timeFilters={timeFilters} />
      <ResourceActions resource={r} detail />
      <CorrectionButtons
        resource={r}
        issues={issues.filter((issue) => issue === "contact-changed")}
      />
      {!r.meeting && (
        <CareContactDetails resource={r} payment={timeFilters?.payment} />
      )}
      <div className="detail-actions">
        <button
          className="secondary"
          aria-pressed={saved}
          disabled={savesLoading}
          onClick={onSave}
        >
          {saved ? <Check size={16} /> : <Bookmark size={16} />}{" "}
          {t(saved ? "Saved" : "Save")}
        </button>
        {onShowMap && (
          <button className="secondary" onClick={onShowMap}>
            <MapPin size={16} />
            {t("Show on map")}
          </button>
        )}
        <CompareButton resource={r} />
      </div>
      <ShareResource resource={r} />
      {language === "es" && (
        <p lang="es" className="notice">
          {""}
          <T>
            Los nombres, descripciones y datos publicados conservan el idioma de
            la fuente. No se han traducido automáticamente.
          </T>
          {""}
        </p>
      )}
      {r.meeting && (
        <>
          <MeetingSchedule resource={r} now={now} timeFilters={timeFilters} />
          <CorrectionButtons
            resource={r}
            issues={issues.filter(
              (issue) => issue === "wrong-time" || issue === "joining-link",
            )}
          />
        </>
      )}
      <PracticalDetails resource={r} />
      <NextStepChecklist resource={r} />
      <section className="detail-section">
        <h3>{t("Location & access")}</h3>
        {onlineOnly ? (
          <p>{t("Online only - no physical meeting location.")}</p>
        ) : address ? (
          <>
            <p>{address}</p>
            {r.coordinateAccuracy === "approximate" && (
              <p className="notice">
                {t(
                  "Map pin is approximate. Use the published address and confirm the venue before traveling.",
                )}
              </p>
            )}
          </>
        ) : (
          <p>{t("Address not reported")}</p>
        )}
        <CorrectionButtons
          resource={r}
          issues={issues.filter((issue) => issue === "wrong-address")}
        />
        {!r.meeting && (
          <>
            <h4>
              {t(
                r.kind === "provider"
                  ? "Appointments & eligibility"
                  : "Intake & eligibility",
              )}
            </h4>
            {r.locationEvidence?.method === "census-street-range" && (
              <p className="notice">
                {t(
                  "Map location estimated from a Census street address range. Confirm the building and entrance before traveling.",
                )}
              </p>
            )}
            <p lang="en">{r.intake}</p>
            <p>
              {t(
                r.kind === "provider"
                  ? "New-patient appointments"
                  : "Program availability",
              )}
              : {r.availability || t("Not reported")}. {t("Call to confirm.")}
            </p>
            {r.hours && (
              <>
                <h4>{t("Published hours")}</h4>
                <p lang="en">{r.hours}</p>
              </>
            )}
          </>
        )}
      </section>
      <details className="detail-section">
        <summary>{t("Services & preferences")}</summary>
        <p lang="en">{r.description}</p>
        <div className="detail-tags">
          {r.services.map((x) => (
            <span className="tag neutral" key={x}>
              {x}
            </span>
          ))}
        </div>
        <p>
          <strong>{t("Languages")}: </strong>
          {r.languages.join(", ") || t("Not reported")}
        </p>
        <p>
          <strong>{t("Accessibility")}: </strong>
          {r.accessibility.join(", ") || t("Not reported")}
        </p>
        <p>
          <strong>{t("Participants")}: </strong>
          {r.populations.join(", ") || t("Not reported")}
        </p>
      </details>
      {r.meeting && (
        <details className="detail-section">
          <summary>{t("Meeting costs & contributions")}</summary>
          <p lang={r.paymentNote ? "en" : undefined}>
            {r.paymentNote || t("Not reported")}
          </p>
        </details>
      )}
      <details className="detail-section source-section">
        <summary>{t("Where this information comes from")}</summary>
        <a
          className="text-link"
          href={r.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {r.sourceName}
        </a>
        <p>
          {t("Source reviewed")}: <SourceDate value={r.sourceCheckedAt} />
          <br />
          {t("Source's own update date")}:{" "}
          <SourceDate value={r.sourceUpdatedAt} />
          <br />
          {t("Directly verified with provider/group")}:{" "}
          <SourceDate value={r.verifiedAt} />
        </p>
        <p className="muted">
          {t(
            "A source review checks published information. It does not confirm that a service or meeting is operating today.",
          )}
        </p>
      </details>
      <button className="text-link" onClick={() => setCorrection(!correction)}>
        <Flag size={15} />
        {t(correction ? "Hide correction form" : "Suggest a correction")}
      </button>
      {correction && <CorrectionForm resource={r} />}
    </Modal>
  );
}
