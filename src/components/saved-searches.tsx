"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookmarkPlus, Search } from "lucide-react";
import type { Filters } from "@/lib/types";
import { categories } from "@/lib/types";
import { useSaved } from "./saved-provider";
import Modal from "./modal";
import {
  savedSearchCriteriaSchema,
  savedSearchSchema,
  savedSearchListSchema,
  savedSearchLink,
  savedSearchIdFromHash,
  savedSearchLimit,
  type SavedSearch,
  type SavedSearchChange,
  type SavedSearchCriteria,
} from "@/lib/saved-search";

type CurrentSearch = { version: 1; filters: Filters; locationLabel: string };
type Props = {
  current?: CurrentSearch;
  onApply?: (criteria: SavedSearchCriteria) => void;
  requestedId?: string | null;
  onMissing?: () => void;
};

function summary(criteria: SavedSearchCriteria) {
  const f = criteria.filters;
  return [
    categories.find((c) => c.id === f.category)?.label,
    f.query ? "“" + f.query + "”" : "",
    f.fellowship,
    f.format,
    f.bounds
      ? "Selected map area"
      : criteria.locationLabel ||
        f.city ||
        (f.countyFips ? "County " + f.countyFips : f.state),
    f.center ? f.radius + " mi radius" : "",
    f.meetingWindow === "date"
      ? f.meetingDate
      : f.meetingWindow.replaceAll("-", " "),
    f.day !== ""
      ? [
          "Sunday",
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
        ][Number(f.day)]
      : "",
    f.soon ? "Starting soon" : "",
    f.startAfter ? "After " + f.startAfter : "",
    f.startBefore ? "Before " + f.startBefore : "",
    f.payment,
    f.language,
    f.service,
    f.population,
    f.accessibility ? "Wheelchair access" : "",
    f.uncertainOnly ? "Unreported details" : "",
    f.savedOnly ? "Saved resources only" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function AccountSearches({
  current,
  onApply,
  requestedId,
  onMissing,
  ownerId,
}: Props & { ownerId: string }) {
  const [searches, setSearches] = useState<SavedSearch[] | null>(null);
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState("");
  const [editName, setEditName] = useState("");
  const [confirm, setConfirm] = useState<{
    id: string;
    action: "delete" | "replace";
  } | null>(null);
  const active = useRef(true);
  const applying = useRef<string | null>(null);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    void fetch("/api/me/searches", {
      cache: "no-store",
      headers: { "X-Atlas-Account": ownerId },
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw Error(data.error || "Saved searches could not be loaded.");
        if (!controller.signal.aborted)
          setSearches(savedSearchListSchema.parse(data).searches);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            "Saved searches could not be loaded. Reconnect and try again.",
          );
      });
    return () => controller.abort();
  }, [attempt, ownerId]);

  useEffect(() => {
    if (
      !requestedId ||
      !searches ||
      !onApply ||
      applying.current === requestedId
    )
      return;
    applying.current = requestedId;
    const selected = searches.find((s) => s.id === requestedId);
    if (selected) onApply(selected.criteria);
    else {
      setError("That saved search is unavailable in this account.");
      onMissing?.();
    }
  }, [requestedId, searches, onApply, onMissing]);

  async function change(body: SavedSearchChange) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/me/searches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Atlas-Account": ownerId,
        },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok)
        throw Error(data.error || "Could not update saved searches.");
      if (!active.current) return;
      if (body.action === "delete") {
        setSearches((list) => list?.filter((s) => s.id !== body.id) ?? []);
        setNotice("Search removed.");
      } else {
        const search = savedSearchSchema.parse(data.search);
        setSearches((list) => [
          search,
          ...(list ?? []).filter((s) => s.id !== search.id),
        ]);
        setNotice(
          body.action === "create"
            ? "Search saved to your account."
            : "Saved search updated.",
        );
      }
      setName("");
      setEditing("");
      setConfirm(null);
    } catch (e) {
      if (active.current)
        setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      if (active.current) setBusy(false);
    }
  }

  function saveCurrent(action: "create" | "replace", id = "") {
    const parsed = savedSearchCriteriaSchema.safeParse(current);
    if (!parsed.success) {
      setError(
        "These filters could not be saved. Check the search fields and try again.",
      );
      return;
    }
    void change(
      action === "create"
        ? { action, name, criteria: parsed.data }
        : { action, id, criteria: parsed.data },
    );
  }

  return (
    <div className="saved-search-panel stack">
      <p className="small muted">
        Saved searches are private to your account and available on your other
        signed-in devices. They store your keywords and filters, including the
        selected location, not the result list. Relative meeting windows run
        again when opened.
      </p>
      {!searches ? (
        error ? (
          <button
            className="secondary"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Retry loading searches
          </button>
        ) : (
          <p role="status">Loading saved searches…</p>
        )
      ) : (
        <>
          {current && (
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                saveCurrent("create");
              }}
            >
              <label>
                Name this search
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={60}
                  required
                  placeholder="e.g. Evening meetings near home"
                />
              </label>
              <button
                className="primary"
                disabled={
                  busy || !name.trim() || searches.length >= savedSearchLimit
                }
              >
                <BookmarkPlus size={15} /> Save current search
              </button>
            </form>
          )}
          <p className="small muted">
            {searches.length} of {savedSearchLimit} saved searches
          </p>
          {searches.length === 0 && (
            <p>
              No saved searches yet.{" "}
              {current
                ? "Name the current search above to save it."
                : "Explore resources and save a search from the filters."}
            </p>
          )}
          {searches.map((s) => (
            <article key={s.id} className="saved-search-card peer-card">
              <h3>{s.name}</h3>
              <p className="small muted">{summary(s.criteria)}</p>
              <div className="saved-search-actions">
                {onApply ? (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => onApply(s.criteria)}
                  >
                    <Search size={15} /> Run search
                  </button>
                ) : (
                  <a className="secondary" href={savedSearchLink(s.id)}>
                    <Search size={15} /> Run search
                  </a>
                )}
                <button
                  className="text-link"
                  disabled={busy}
                  onClick={() => {
                    setConfirm(null);
                    setEditing(s.id);
                    setEditName(s.name);
                  }}
                >
                  Rename
                </button>
                {current && (
                  <button
                    className="text-link"
                    disabled={busy}
                    onClick={() => {
                      setEditing("");
                      setConfirm({ id: s.id, action: "replace" });
                    }}
                  >
                    Update filters
                  </button>
                )}
                <button
                  className="text-link"
                  disabled={busy}
                  onClick={() => {
                    setEditing("");
                    setConfirm({ id: s.id, action: "delete" });
                  }}
                >
                  Remove
                </button>
              </div>
              {editing === s.id && (
                <form
                  className="inline-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void change({ action: "rename", id: s.id, name: editName });
                  }}
                >
                  <label>
                    New search name
                    <input
                      required
                      maxLength={60}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                    />
                  </label>
                  <button
                    className="secondary"
                    disabled={busy || !editName.trim()}
                  >
                    Save name
                  </button>
                  <button
                    type="button"
                    className="text-link"
                    disabled={busy}
                    onClick={() => setEditing("")}
                  >
                    Cancel
                  </button>
                </form>
              )}
              {confirm?.id === s.id && (
                <div className="saved-search-actions">
                  <p>
                    {confirm.action === "delete"
                      ? "Remove this saved search?"
                      : "Replace its saved filters with the current search?"}
                  </p>
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      confirm.action === "delete"
                        ? void change({ action: "delete", id: s.id })
                        : saveCurrent("replace", s.id)
                    }
                  >
                    {confirm.action === "delete"
                      ? "Remove search"
                      : "Replace filters"}
                  </button>
                  <button
                    className="text-link"
                    disabled={busy}
                    onClick={() => setConfirm(null)}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </article>
          ))}
        </>
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}

export function SavedSearches(props: Props) {
  const { user, loading } = useSaved();
  if (user)
    return <AccountSearches key={user.id} ownerId={user.id} {...props} />;
  if (loading) return <p role="status">Checking account…</p>;
  return (
    <div className="stack">
      <p>Sign in to save and reuse private searches across devices.</p>
      <Link className="primary" href="/account">
        Sign in
      </Link>
    </div>
  );
}

export function SavedSearchControls({
  current,
  onApply,
  disabled,
}: {
  current: CurrentSearch;
  onApply: (criteria: SavedSearchCriteria) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [requestedId, setRequestedId] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      const id = savedSearchIdFromHash(location.hash);
      if (id) {
        setRequestedId(id);
        setOpen(true);
      }
    };
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  function clearRequest() {
    if (savedSearchIdFromHash(location.hash))
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
    setRequestedId(null);
  }
  function close() {
    clearRequest();
    setOpen(false);
  }
  return (
    <>
      <button
        className="more-filter"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <BookmarkPlus size={15} /> Saved searches
      </button>
      {open && (
        <Modal
          open={open}
          onClose={close}
          title="Saved searches"
          description="Save the current filters or run an existing search."
        >
          <SavedSearches
            current={current}
            requestedId={requestedId}
            onMissing={clearRequest}
            onApply={(criteria) => {
              close();
              onApply(criteria);
            }}
          />
        </Modal>
      )}
    </>
  );
}
