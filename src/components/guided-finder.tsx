"use client";
import { useEffect, useRef, useState } from "react";
import type { Filters } from "@/lib/types";
import { regionStates, stateNames } from "@/lib/region";
import {
  resolveDirectoryLocation,
  type DirectoryLocation,
} from "@/lib/directory-location";
import { useLanguage } from "./language-provider";
export default function GuidedFinder({
  filters,
  onApply,
}: {
  filters: Filters;
  onApply: (f: Filters, place?: DirectoryLocation, query?: string) => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false),
    [step, setStep] = useState(0);
  const [category, setCategory] = useState(
    filters.category === "all" ? "meetings" : filters.category,
  );
  const [state, setState] = useState(filters.state ?? ""),
    [format, setFormat] = useState(filters.format);
  const [when, setWhen] = useState<Filters["meetingWindow"]>(""),
    [audience, setAudience] = useState("self");
  const [query, setQuery] = useState("");
  const [place, setPlace] = useState<DirectoryLocation>();
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const lookup = useRef<AbortController | null>(null);
  const nearby = format !== "online" && format !== "telehealth";

  useEffect(() => () => lookup.current?.abort(), []);

  function close() {
    lookup.current?.abort();
    setOpen(false);
    setLocating(false);
  }

  async function advance(event: React.FormEvent) {
    event.preventDefault();
    if (step === 2) {
      onApply(
        {
          ...filters,
          category,
          state,
          format,
          bounds: null,
          center:
            nearby && state === (filters.state ?? "") ? filters.center : null,
          countyFips:
            nearby && state === (filters.state ?? "") ? filters.countyFips : "",
          city: nearby && state === (filters.state ?? "") ? filters.city : "",
          soon: false,
          day: "",
          startAfter: "",
          startBefore: "",
          meetingDate: "",
          meetingWindow: category === "meetings" ? when : "",
        },
        nearby ? place : undefined,
        query.trim(),
      );
      close();
      return;
    }

    if (step === 1 && nearby && query.trim()) {
      const request = new AbortController();
      lookup.current?.abort();
      lookup.current = request;
      setLocating(true);
      setError("");
      try {
        const location = await resolveDirectoryLocation(
          query,
          state,
          request.signal,
        );
        if (request.signal.aborted) return;
        setPlace(location);
      } catch (err) {
        if (!request.signal.aborted)
          setError(
            err instanceof Error ? err.message : "Location unavailable.",
          );
        return;
      } finally {
        if (!request.signal.aborted) setLocating(false);
      }
    } else {
      setPlace(undefined);
    }
    setStep(step + 1);
  }

  return (
    <div className="guided-finder">
      <button
        className="secondary"
        aria-expanded={open}
        onClick={() => {
          if (open) {
            close();
            return;
          }
          const nextCategory =
            filters.category === "all" ? "meetings" : filters.category;
          setCategory(nextCategory);
          setOpen(true);
          setStep(0);
          setState(filters.state ?? "");
          setFormat(filters.format === "hybrid" ? "in-person" : filters.format);
          setQuery("");
          setError("");
        }}
      >
        {t("Help me choose")}
      </button>
      {open && (
        <form
          className="peer-card stack"
          aria-label={t("Guided resource finder")}
          onSubmit={advance}
        >
          <p className="small" role="status">
            {t("Step")} {step + 1} / 3
          </p>
          {step === 0 && (
            <>
              <label>
                {t("Who are you looking for?")}
                <select
                  aria-label={t("Who are you looking for?")}
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                >
                  <option value="self">{t("Myself")}</option>
                  <option value="other">{t("I'm helping someone else")}</option>
                </select>
              </label>
              <label>
                {t("What are you looking for?")}
                <select
                  aria-label={t("What are you looking for?")}
                  value={category}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (next === "meetings" && format === "telehealth")
                      setFormat("online");
                    if (next !== "meetings" && format === "online")
                      setFormat("telehealth");
                    setCategory(next);
                  }}
                >
                  <option value="meetings">{t("Meetings")}</option>
                  <option value="treatment">{t("Treatment & detox")}</option>
                  <option value="counseling">
                    {t("Therapy & counseling")}
                  </option>
                  <option value="mental-health">{t("Mental health")}</option>
                  <option value="support">{t("Recovery support")}</option>
                </select>
              </label>
              {audience === "other" && (
                <p>
                  {t(
                    "You can explore options together without sharing personal information.",
                  )}
                </p>
              )}
            </>
          )}
          {step === 1 && (
            <>
              <label>
                {t("Online or nearby?")}
                <select
                  aria-label={t("Online or nearby?")}
                  value={format}
                  disabled={locating}
                  onChange={(e) => {
                    setFormat(e.target.value);
                    setError("");
                  }}
                >
                  <option value="">{t("Any format")}</option>
                  <option value="in-person">{t("In person")}</option>
                  <option
                    value={category === "meetings" ? "online" : "telehealth"}
                  >
                    {t(
                      category === "meetings"
                        ? "Online meetings"
                        : "Telehealth care",
                    )}
                  </option>
                </select>
              </label>
              <label>
                {t("State or territory")}
                <select
                  aria-label={t("State or territory")}
                  value={state}
                  disabled={locating}
                  onChange={(e) => {
                    setState(e.target.value);
                    setError("");
                  }}
                >
                  <option value="">{t("All states & territories")}</option>
                  {regionStates.map((s) => (
                    <option key={s} value={s}>
                      {stateNames[s]}
                    </option>
                  ))}
                </select>
              </label>
              {nearby && (
                <label>
                  {t("City and state or ZIP code")} ({t("optional")})
                  <input
                    value={query}
                    maxLength={200}
                    disabled={locating}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setError("");
                    }}
                  />
                </label>
              )}
              {error && (
                <p className="form-error" role="alert">
                  {t(error)}
                </p>
              )}
            </>
          )}
          {step === 2 && (
            <>
              {category === "meetings" && (
                <label>
                  {t("When would you like to go?")}
                  <select
                    aria-label={t("When would you like to go?")}
                    value={when}
                    onChange={(e) =>
                      setWhen(e.target.value as Filters["meetingWindow"])
                    }
                  >
                    <option value="">{t("Any time")}</option>
                    <option value="today">{t("Today")}</option>
                    <option value="tonight">{t("Tonight")}</option>
                    <option value="tomorrow">{t("Tomorrow")}</option>
                    <option value="7days">{t("Next seven days")}</option>
                  </select>
                </label>
              )}
              <p>
                {t(
                  "Your preferences will appear in the search filters. You can change them at any time.",
                )}
              </p>
              {category !== "meetings" && (
                <p>
                  {t(
                    "Contact each provider to confirm appointments, eligibility and payment details.",
                  )}
                </p>
              )}
            </>
          )}
          <div className="saved-tool-buttons">
            {step > 0 && (
              <button
                type="button"
                className="secondary"
                disabled={locating}
                onClick={() => setStep(step - 1)}
              >
                {t("Back")}
              </button>
            )}
            <button className="primary" disabled={locating}>
              {t(
                locating
                  ? "Locating…"
                  : step === 2
                    ? "Show matching resources"
                    : "Continue",
              )}
            </button>
            <button type="button" className="text-link" onClick={close}>
              {t("Close")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
