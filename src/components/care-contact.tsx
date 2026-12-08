"use client";
import type { Resource } from "@/lib/types";
import { useLanguage } from "./language-provider";
import { SourceDate } from "./resource-time";
import {
  insuranceQuestion,
  intakeQuestions,
  resourceQuestions,
} from "@/lib/resource-quality";

function paymentPlans(resource: Resource, payment?: string) {
  if (!payment) return resource.insurance;
  const value = payment.toLowerCase();
  const matches = (plan: Resource["insurance"][number]) =>
    plan.name.toLowerCase() === value || plan.plan.toLowerCase() === value;
  return [
    ...resource.insurance.filter(matches),
    ...resource.insurance.filter((plan) => !matches(plan)),
  ];
}

export function PaymentEvidence({
  resource: r,
  payment,
  compact = false,
}: {
  resource: Resource;
  payment?: string;
  compact?: boolean;
}) {
  const { t } = useLanguage();
  const plans = paymentPlans(r, payment);
  const displayed = compact ? plans.slice(0, 1) : plans;
  const selectedPayment = payment && r.payment.includes(payment);

  return (
    <div className={compact ? "result-payment" : "stack"}>
      {r.payment.length > 0 && (
        <p>
          <strong>{t("Reported payment options")} </strong>
          {(compact && selectedPayment ? [payment] : r.payment).join(", ")}
        </p>
      )}
      {displayed.map((plan, index) => (
        <div className={compact ? "" : "insurance-row"} key={index}>
          <p>
            <strong>{plan.name}</strong>
            {plan.plan ? ` · ${plan.plan}` : ""}
            {" · "}
            {t(
              plan.status === "confirmed"
                ? "Confirmed on date"
                : plan.status === "published"
                  ? "Published policy"
                  : "Facility-reported",
            )}
          </p>
          {plan.note &&
            (compact && plan.note.length > 160 ? (
              <p>{t("Read plan restrictions in listing details.")}</p>
            ) : (
              <p lang="en">{plan.note}</p>
            ))}
          <p className="small muted">
            {t("Source reviewed")}{" "}
            <a
              className="text-link"
              href={plan.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <SourceDate value={plan.checkedAt} />
            </a>
          </p>
        </div>
      ))}
      {!compact && r.paymentNote && <p lang="en">{r.paymentNote}</p>}
      {!r.payment.length && !plans.length && (
        <p>{t("Payment details not reported")}</p>
      )}
      <p className="small">
        {t(
          plans.length || r.payment.length
            ? "Confirm payment for this service, location and insurance plan."
            : "Ask the provider about payment and insurance.",
        )}
      </p>
    </div>
  );
}

export function CareContactDetails({
  resource: r,
  payment,
}: {
  resource: Resource;
  payment?: string;
}) {
  const { t } = useLanguage();
  const intake = r.practical?.intakePhone;
  return (
    <section className="detail-section stack">
      {intake && (
        <p>
          <strong>{t("Published intake number")} </strong>
          {intake.number}
          {" · "}
          <a
            className="text-link"
            href={intake.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Source reviewed")} <SourceDate value={intake.checkedAt} />
          </a>
        </p>
      )}
      <h3>{t("Insurance & payment")}</h3>
      <PaymentEvidence resource={r} payment={payment} />
      <h4>{t("Questions to ask when you call")}</h4>
      <ul>
        <li>
          {t(
            r.kind === "provider"
              ? resourceQuestions(r)[0]
              : intakeQuestions[1],
          )}
        </li>
        <li>{t(insuranceQuestion)}</li>
      </ul>
    </section>
  );
}
