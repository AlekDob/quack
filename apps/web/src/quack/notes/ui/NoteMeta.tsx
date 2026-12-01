// Adapted from Alek Notes, src/components/NoteMeta.tsx
import { useGT } from "gt-react";

import type { SaveStatus } from "../hooks/useNoteBody.ts";
import { asSupertag } from "../lib/records.ts";

/** The line under the title, Tana-style: #Type · state (tap for details), then the whole url. */
export function NoteMeta({
  props,
  status,
  onOpen,
}: {
  readonly props: Readonly<Record<string, string>>;
  readonly status: SaveStatus;
  readonly onOpen: () => void;
}) {
  const gt = useGT();
  const type = asSupertag(props.tipo);
  const url = /^https?:/.test(props.url ?? "") ? props.url : "";
  const parts = [type && `#${type}`, props.stato].filter(Boolean);
  const details = gt("Details", { $context: "a note's properties panel" });
  const statusText = {
    idle: "",
    saving: "…",
    saved: gt("Saved"),
    failed: gt("Not saved on the server: try again"),
  }[status];
  return (
    <div data-n="note-meta">
      <button
        type="button"
        data-n="meta-btn"
        onClick={onOpen}
        aria-label={
          parts.length > 0 ? gt("Details: {parts}", { parts: parts.join(", ") }) : details
        }
      >
        {parts.join(" · ") || details}
      </button>
      {url && (
        <a data-n="meta-url" href={url} target="_blank" rel="noopener noreferrer">
          {url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
        </a>
      )}
      <span data-n={`status${status === "failed" ? " err" : ""}`} aria-live="polite">
        {statusText}
      </span>
    </div>
  );
}
