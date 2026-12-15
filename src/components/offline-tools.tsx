"use client";
import { useEffect, useState } from "react";
import { useSaved } from "./saved-provider";
import { useLanguage } from "./language-provider";

const CACHE = "atlas-public-v2";
const OFFLINE_ASSETS = ["/pwa/offline.html", "/pwa/offline.js", "/pwa/offline.css"];
async function ensureOfflineReady() {
  if (!("serviceWorker" in navigator) || !("caches" in window)) throw Error("Offline storage is unavailable in this browser. Download a file instead.");
  const registration = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  if (registration.active) void registration.update().catch(() => {});
  // Wait for the versioned shell rather than reporting success for a broken or old worker.
  for (let attempt = 0; attempt < 32; attempt++) {
    const available = await Promise.all(OFFLINE_ASSETS.map(path => caches.match(path, { cacheName: CACHE })));
    if (available.every(Boolean) && registration.active && navigator.serviceWorker.controller) return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw Error("Offline mode is still preparing. Try again while connected, or download a file instead.");
}
export function OfflineSetup() {
  const [offline, setOffline] = useState(false);
  const { language } = useLanguage();
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    if ("serviceWorker" in navigator)
      void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  if (!offline) return null;
  return (
    <div className="pwa-offline-notice" role="status">
      {language === "es" ? "Sin conexión. Los recursos en vivo no están disponibles." : "You’re offline. Live results may be unavailable."}{" "}
      <a href="/offline">{language === "es" ? "Abrir copia guardada" : "Open offline resources"}</a>
    </div>
  );
}
export function OfflineSave({ resourceIds }: { resourceIds?: string[] } = {}) {
  const { saved: allSaved, loading, syncing } = useSaved(),
    saved = resourceIds ?? allSaved,
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <details className="offline-save">
      <summary>Keep an optional offline copy</summary>
      <p>
        This stores your chosen public listings on this device so you can open
        them without a connection. Anyone using this browser can read the
        offline copy, even after sign-out. Messages and profiles are never
        stored offline.
      </p>
      <button
        className="secondary"
        disabled={busy || loading || syncing || !saved.length}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await fetch("/api/saved/export", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ids: saved, format: "json" }),
              }),
              d = await r.json();
            if (!r.ok) throw Error(d.error);
            if (!Array.isArray(d.resources) || !d.resources.length || Number.isNaN(Date.parse(d.exportedAt)))
              throw Error("No valid resources were returned. Try again while connected.");
            await ensureOfflineReady();
            localStorage.setItem("atlas:offline:resources", JSON.stringify(d));
            setNotice(
              "Offline copy saved on this device. Open Offline resources to check it. If you install the app, create a new copy inside it.",
            );
          } catch (e) {
            setNotice(
              e instanceof Error
                ? e.message
                : "Could not store this copy. Download a file instead.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        Save these resources offline
      </button>
      <a className="text-link" href="/offline">
        Open offline resources
      </a>
      {notice ? <p role="status">{notice}</p> : null}
    </details>
  );
}

