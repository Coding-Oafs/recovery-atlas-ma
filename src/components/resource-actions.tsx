"use client";
import { T, useLanguage } from "./language-provider";
import { useState } from "react";
import { resourceLink } from "@/lib/directory-navigation";
import { resourceActions } from "@/lib/resource-links";
import { publicSiteUrl } from "@/lib/site";
import type { Resource } from "@/lib/types";
export function ShareResource({ resource }: { resource: Resource }) {
  const { t } = useLanguage();

  const [status, setStatus] = useState("");
  return (
    <div className="share-resource">
      <button
        className="text-link"
        onClick={async () => {
          const url = publicSiteUrl + resourceLink(resource.id);
          try {
            await navigator.clipboard.writeText(url);
            setStatus("Listing link copied.");
          } catch {
            setStatus("Copy this listing link:");
          }
        }}
      >
        <T>Copy listing link</T>
      </button>
      <span role="status">{t(status)}</span>
      {status === "Copy this listing link:" ? (
        <a href={resourceLink(resource.id)}>
          {publicSiteUrl + resourceLink(resource.id)}
        </a>
      ) : null}
    </div>
  );
}

export default function ResourceActions({
  resource,
  detail = false,
}: {
  resource: Resource;
  detail?: boolean;
}) {
  const { t } = useLanguage();
  return (
    <div
      className={
        detail
          ? "detail-actions listing-actions"
          : "resource-quick-actions listing-actions"
      }
      role="group"
      aria-label={t("Listing actions")}
    >
      {resourceActions(resource).map((action, index) => (
        <a
          key={action.kind}
          className={
            detail ? (index === 0 ? "primary" : "secondary") : undefined
          }
          href={action.href}
          target={action.external ? "_blank" : undefined}
          rel={action.external ? "noopener noreferrer" : undefined}
        >
          {t(action.label)}
        </a>
      ))}
    </div>
  );
}
