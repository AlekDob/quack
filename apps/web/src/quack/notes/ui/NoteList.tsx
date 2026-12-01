// Adapted from Alek Notes, src/components/NoteList.tsx
import { useRouter } from "@tanstack/react-router";
import { useGT, useLocale } from "gt-react";
import type { MouseEvent } from "react";

import { useZoomNav } from "../hooks/useZoomNav.ts";
import { noteTarget } from "../lib/routes.ts";
import { nodeId } from "../lib/spatial.ts";
import { noteOwner } from "../lib/visibility.ts";
import type { VaultNote } from "../lib/vault.ts";
import { pageLabel, plainClick } from "../lib/zoom.ts";
import { NodeDot } from "./NodeDot.tsx";
import { useNotes } from "./NotesContext.ts";
import { SavedByBadge, VisibilityBadge } from "./PaperoBadges.tsx";

export interface NoteRow {
  readonly note: VaultNote;
  readonly snippet?: string | undefined;
}

interface Props {
  readonly rows: readonly NoteRow[];
  readonly empty?: string;
  /** True only inside a folder: the notes are its real children, so no "from …" origin. */
  readonly hierarchy?: boolean;
  /** Search shows who reads each note. */
  readonly showReaders?: boolean;
}

// Compact rows: the human title on the left, type and one useful detail in grey on the right.
export function NoteList({ rows, empty, hierarchy = false, showReaders = false }: Props) {
  const gt = useGT();
  const locale = useLocale();
  const zoom = useZoomNav();
  const router = useRouter();
  const { paperi } = useNotes();
  if (rows.length === 0)
    return empty === "" ? null : <div data-n="empty">{empty ?? gt("No notes.")}</div>;
  // The row's title becomes the note's title (zoom-in).
  const open = (event: MouseEvent<HTMLAnchorElement>, note: VaultNote) => {
    if (!plainClick(event)) return;
    event.preventDefault();
    const source = event.currentTarget.querySelector('[data-n~="row-title"]');
    zoom(
      noteTarget(note.path),
      hierarchy
        ? { dir: "in", source }
        : { dir: "in", source, arrive: "title", fromLabel: pageLabel() },
    );
  };
  return (
    <ul data-n="rows">
      {rows.map(({ note, snippet }) => {
        const owner = noteOwner(note.path, paperi);
        return (
          <li key={note.path} data-node={nodeId.note(note.path)}>
            <a
              href={router.buildLocation({ to: "/notes", search: noteTarget(note.path) }).href}
              data-n="row"
              onClick={(event) => open(event, note)}
            >
              {/* decorative: the type is already written as #Type in the row. */}
              <span data-n="row-title">
                <NodeDot type={note.supertag} decorative />
                {note.title}
              </span>
              <span data-n="row-side">
                {owner && <SavedByBadge papero={owner} />}
                {showReaders && <VisibilityBadge readers={note.agents} />}
                {note.supertag && <span data-n="tag">#{note.supertag}</span>}
                <span data-n="row-meta">
                  {note.folder || gt("root", { $context: "the vault's top folder" })}
                </span>
                <span data-n="row-date">
                  {new Date(note.updatedAt).toLocaleDateString(locale, {
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              </span>
              {snippet && <span data-n="row-snippet">{snippet}</span>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
