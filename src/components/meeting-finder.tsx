"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Clock, Navigation, Video } from "lucide-react";
import {
  deviceDirectoryLocation,
  resolveDirectoryLocation,
  type DirectoryLocation,
} from "@/lib/directory-location";
import { meetingPresetBounds, type FinderWindow } from "@/lib/meeting-time";
import { usTimeZones } from "@/lib/region";
import { useLanguage } from "./language-provider";
import "./meeting-finder.css";

export type MeetingFinderChoice = {
  window: FinderWindow;
  timeZone: string;
  query: string;
  place: DirectoryLocation | null;
};

export function meetingFinderHours(
  window: Exclude<FinderWindow, "24h">,
  now: Date,
  timeZone: string,
  language: string,
) {
  const { start, end } = meetingPresetBounds(window, now, timeZone);
  return new Intl.DateTimeFormat(language === "es" ? "es-US" : "en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  }).formatRange(start, end);
}

export default function MeetingFinder({
  now,
  timeZone,
  onApply,
}: {
  now: Date;
  timeZone: string;
  onApply: (choice: MeetingFinderChoice) => void;
}) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [zone, setZone] = useState(timeZone);
  const [pending, setPending] = useState<"lookup" | "device" | null>(null);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const lookup = useRef<AbortController | null>(null);
  const apply = useRef(onApply);
  apply.current = onApply;

  useEffect(() => {
    if (open) input.current?.focus();
    return () => lookup.current?.abort();
  }, [open]);

  const eveningPassed = now >= meetingPresetBounds("tonight", now, zone).end;
  const localWindow = eveningPassed ? "tomorrow-morning" : "tonight";

  function choose(
    window: FinderWindow,
    place: DirectoryLocation | null,
    locationQuery: string,
  ) {
    lookup.current?.abort();
    setPending(null);
    setOpen(false);
    apply.current({ window, place, query: locationQuery, timeZone: zone });
  }

  async function findNearby(usingDevice = false) {
    if (!usingDevice && !query.trim()) {
      setError("Enter a city or ZIP code.");
      input.current?.focus();
      return;
    }
    lookup.current?.abort();
    const request = new AbortController();
    lookup.current = request;
    setPending(usingDevice ? "device" : "lookup");
    setError("");
    try {
      const place = usingDevice
        ? await deviceDirectoryLocation()
        : await resolveDirectoryLocation(query, "", request.signal);
      if (!request.signal.aborted)
        choose(localWindow, place, usingDevice ? "" : query.trim());
    } catch (err) {
      if (!request.signal.aborted)
        setError(err instanceof Error ? err.message : "Location unavailable.");
    } finally {
      if (!request.signal.aborted) setPending(null);
    }
  }

  function close() {
    lookup.current?.abort();
    setPending(null);
    setOpen(false);
    toggle.current?.focus();
  }

  return (
    <section className="meeting-finder" aria-label={t("Meeting finder")}>
      <button
        className="primary"
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={open ? "meeting-finder-options" : undefined}
        onClick={() => {
          if (open) {
            close();
          } else {
            setZone(timeZone);
            setError("");
            setOpen(true);
          }
        }}
      >
        <Clock size={17} aria-hidden="true" /> {t("Find a meeting tonight")}
      </button>
      {open && (
        <form
          className="meeting-finder-form stack"
          id="meeting-finder-options"
          onSubmit={(event) => {
            event.preventDefault();
            void findNearby();
          }}
        >
          <div role="status" className="meeting-finder-hours">
            {eveningPassed && <p>{t("Tonight’s search window has passed.")}</p>}
            <strong>{t(eveningPassed ? "Tomorrow morning" : "Tonight")}</strong>
            {" · "}
            {meetingFinderHours(localWindow, now, zone, language)}
          </div>
          <div className="meeting-finder-fields">
            <label>
              {t("City and state or ZIP code")}
              <input
                ref={input}
                value={query}
                maxLength={200}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("City and state or ZIP code")}
                disabled={!!pending}
              />
            </label>
            <label>
              {t("Filter time zone")}
              <select
                value={zone}
                onChange={(event) => setZone(event.target.value)}
                disabled={!!pending}
              >
                {[...new Set([timeZone, ...usTimeZones])].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="meeting-finder-actions">
            <button type="submit" className="primary" disabled={!!pending}>
              {t(
                pending === "lookup"
                  ? "Locating…"
                  : eveningPassed
                    ? "Search nearby tomorrow morning"
                    : "Search nearby tonight",
              )}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button
              className="secondary"
              type="button"
              onClick={() =>
                choose(eveningPassed ? "24h" : "tonight", null, "")
              }
            >
              <Video size={17} aria-hidden="true" />
              {t(
                eveningPassed
                  ? "Find online in the next 24 hours"
                  : "Find online tonight",
              )}
            </button>
          </div>
          <div className="meeting-finder-footer">
            <button
              className="secondary"
              type="button"
              disabled={!!pending}
              onClick={() => void findNearby(true)}
            >
              <Navigation size={16} aria-hidden="true" />
              {t(
                pending === "device" ? "Locating…" : "Use my current location",
              )}
            </button>
            <button className="text-link" type="button" onClick={close}>
              {t("Close")}
            </button>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {t(error)}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
