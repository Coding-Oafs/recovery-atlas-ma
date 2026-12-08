"use client";
import { useId, useState } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import { submitCorrection } from "@/app/actions";
import { correctionLabels, type CorrectionIssue } from "@/lib/corrections";
import type { Resource } from "@/lib/types";
import { useLanguage } from "./language-provider";

const unavailable =
  "The review inbox is temporarily unavailable. Please try again later.";

export default function CorrectionForm({
  resource,
  issue,
  onDone,
}: {
  resource?: Resource;
  issue?: CorrectionIssue;
  onDone?: () => void;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [success, setSuccess] = useState(false);
  return success ? (
    <div className="success-box" role="status">
      <Check aria-hidden="true" />
      <h3>{t("Thank you for helping.")}</h3>
      <p>
        {t(
          "Your submission is in the review inbox. It will be checked before anything is published.",
        )}
      </p>
      {onDone && (
        <button type="button" className="secondary" onClick={onDone}>
          {t("Done")}
        </button>
      )}
    </div>
  ) : (
    <form
      className="stack"
      aria-label={t(
        issue
          ? correctionLabels[issue]
          : resource
            ? "Suggest a correction"
            : "Suggest a new resource",
      )}
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setResult("");
        const fields = new FormData(event.currentTarget);
        try {
          const response = await submitCorrection({
            kind: resource ? "correction" : "new",
            resourceId: resource?.id ?? "",
            issue,
            message: fields.get("message"),
            sourceUrl: fields.get("sourceUrl"),
            website: fields.get("website"),
          });
          if (response.success) setSuccess(true);
          else setResult(response.error ?? unavailable);
        } catch {
          setResult(unavailable);
        } finally {
          setBusy(false);
        }
      }}
    >
      {issue && <strong>{t(correctionLabels[issue])}</strong>}
      <p className="notice">
        {t(
          "Include public listing details only. Please don't submit medical histories, insurance member numbers, or other private information.",
        )}
      </p>
      <label>
        {t(
          issue
            ? "Public note (optional)"
            : resource
              ? "What needs to change?"
              : "Resource name, address and details",
        )}
        <textarea
          name="message"
          minLength={issue ? undefined : 15}
          maxLength={2500}
          rows={issue ? 2 : 5}
          required={!issue}
          placeholder={
            issue ? undefined : t("Tell us what should be added or corrected…")
          }
        />
      </label>
      <label>
        {t("Official source link")}{" "}
        <span className="muted">{t("(optional)")}</span>
        <input
          name="sourceUrl"
          type="url"
          placeholder="https://"
          maxLength={600}
        />
      </label>
      <label className="honeypot" aria-hidden="true">
        {t("Website")}
        <input
          name="website"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
      </label>
      {result && (
        <p role="alert" className="form-error">
          {t(result)}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {t(busy ? "Sending…" : "Submit for review")}
        <ArrowUpRight size={17} aria-hidden="true" />
      </button>
    </form>
  );
}

export function CorrectionButtons({
  resource,
  issues,
}: {
  resource: Resource;
  issues: CorrectionIssue[];
}) {
  const { t } = useLanguage();
  const [issue, setIssue] = useState<CorrectionIssue | null>(null);
  const formId = useId();
  if (!issues.length) return null;
  return (
    <div>
      <div
        className="saved-tool-buttons"
        role="group"
        aria-label={t("Report a listing issue")}
      >
        {issues.map((reason) => (
          <button
            key={reason}
            className="text-link"
            type="button"
            aria-expanded={issue === reason}
            aria-controls={formId}
            onClick={() => setIssue(issue === reason ? null : reason)}
          >
            {t(correctionLabels[reason])}
          </button>
        ))}
      </div>
      <div id={formId}>
        {issue && (
          <CorrectionForm key={issue} resource={resource} issue={issue} />
        )}
      </div>
    </div>
  );
}
