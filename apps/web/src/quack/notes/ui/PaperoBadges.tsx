// Quack: who wrote a note and who reads it, next to where it is listed or linked.
import type { Papero, QuackNoteAgents } from "@t3tools/contracts";
import { useGT } from "gt-react";

import { DuckImage, paperoDuckId } from "../../PaperoDuck";
import { visibilityOf } from "../lib/visibility.ts";
import { useNotes } from "./NotesContext.ts";

/** A Papero's duck and name, the way the sidebar shows it. */
export function PaperoFace({ papero }: { readonly papero: Papero }) {
  return (
    <>
      <DuckImage duck={paperoDuckId(papero)} className="size-4.5" />
      <span>{papero.name}</span>
    </>
  );
}

/** "saved by <Papero>": the note is in that Papero's memory folder. */
export function SavedByBadge({ papero }: { readonly papero: Papero }) {
  const gt = useGT();
  return (
    <span data-n="papero-badge" aria-label={gt("Saved by {name}", { name: papero.name })}>
      <DuckImage duck={paperoDuckId(papero)} className="size-4.5" />
      <span aria-hidden="true">
        {gt("saved by {name}", { name: papero.name, $context: "a note a Papero (agent) saved" })}
      </span>
    </span>
  );
}

/** Who reads a note: every agent, these Paperi, or only you. */
export function VisibilityBadge({ readers }: { readonly readers: QuackNoteAgents }) {
  const gt = useGT();
  const { paperi } = useNotes();
  const visibility = visibilityOf(readers, paperi);
  const text =
    visibility.kind === "all"
      ? gt("all agents", { $context: "who can read a note" })
      : visibility.kind === "none"
        ? gt("only you", { $context: "who can read a note" })
        : visibility.names.join(", ");
  return <span data-n={`readers-badge is-${visibility.kind}`}>{text}</span>;
}
