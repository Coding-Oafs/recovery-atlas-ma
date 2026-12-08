"use client";

import { useEffect, useMemo, useState } from "react";
import type { MeetingTimeFilters } from "@/lib/meeting-time";
import type { Resource } from "@/lib/types";
import {
  attendancePlanPrint,
  attendancePlanText,
  buildAttendancePlan,
  checkPlanSelection,
  type PlanSelection,
} from "@/lib/attendance-plan";
import { useLanguage } from "./language-provider";

export default function AttendancePlan({
  rows,
  filters,
}: {
  rows: Resource[];
  filters: Partial<MeetingTimeFilters>;
}) {
  const { t, language } = useLanguage();
  const [order, setOrder] = useState(() => rows.map((r) => r.id));
  const [attempt, setAttempt] = useState(0);
  const [checked, setChecked] = useState<{
    attempt: number;
    rows: Resource[];
    selections: PlanSelection[];
    preparedAt: Date;
  } | null>(null);
  const [status, setStatus] = useState("");
  const [manualCopy, setManualCopy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all(
      rows.map((row) => checkPlanSelection(row, controller.signal)),
    ).then((selections) => {
      if (!controller.signal.aborted)
        setChecked({ attempt, rows, selections, preparedAt: new Date() });
    });
    return () => controller.abort();
  }, [attempt, rows]);

  const result =
    checked?.attempt === attempt && checked.rows === rows ? checked : null;
  const plan = useMemo(() => {
    if (!result) return null;
    const sorted = order.flatMap((id) =>
      result.selections.filter(({ original }) => original.id === id),
    );
    return buildAttendancePlan(sorted, result.preparedAt, filters, language, t);
  }, [result, order, filters, language, t]);

  function moveOption(id: string, to: number) {
    setOrder((previous) => {
      const next = previous.filter((item) => item !== id);
      next.splice(to, 0, id);
      return next;
    });
    setStatus("");
  }

  async function copyPlan() {
    if (!plan) return;
    try {
      await navigator.clipboard.writeText(attendancePlanText(plan));
      setManualCopy(false);
      setStatus("Plan copied.");
    } catch {
      setManualCopy(true);
      setStatus("Select and copy the plan text below.");
    }
  }

  function openPrintView() {
    if (!plan) return;
    const file = new Blob(
      [attendancePlanPrint(plan, language, t("Print / Save PDF"))],
      { type: "text/html;charset=utf-8" },
    );
    const href = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 60000);
  }

  if (!plan || !result)
    return <p role="status">{t("Checking current listings…")}</p>;

  return (
    <div>
      <p>{plan.prepared}</p>
      <p className="small muted">{plan.notice}</p>
      {plan.entries.map((entry, index) => (
        <section className="peer-card" key={entry.id}>
          <h3>
            {entry.priority} · {entry.name}
          </h3>
          {plan.entries.length > 1 && (
            <label>
              {t("Position in plan")}
              <select
                aria-label={t("Position in plan") + " · " + entry.name}
                value={index}
                onChange={(e) => moveOption(entry.id, Number(e.target.value))}
              >
                {plan.entries.map((position, targetIndex) => (
                  <option key={position.id} value={targetIndex}>
                    {position.priority}
                  </option>
                ))}
              </select>
            </label>
          )}
          {entry.details.map((detail, i) => (
            <p key={i}>{detail}</p>
          ))}
          <a href={entry.href} target="_blank" rel="noopener noreferrer">
            {plan.listingLabel}
          </a>
        </section>
      ))}
      <div className="saved-tool-buttons">
        <button className="primary" onClick={copyPlan}>
          {t("Copy plan")}
        </button>
        <button className="secondary" onClick={openPrintView}>
          {t("Open print view")}
        </button>
        {result.selections.some(({ status }) => status === "unavailable") && (
          <button
            className="secondary"
            onClick={() => {
              setStatus("");
              setAttempt((n) => n + 1);
            }}
          >
            {t("Retry listing check")}
          </button>
        )}
      </div>
      <p role="status">{t(status)}</p>
      {manualCopy && (
        <textarea
          aria-label={t("Plan text")}
          value={attendancePlanText(plan)}
          rows={8}
          readOnly
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}
