// Adapted from Alek Notes, src/components/Backlinks.tsx
import { useRouter } from "@tanstack/react-router";
import { useGT } from "gt-react";
import type { MouseEvent } from "react";

import { useNoteSource } from "../data/notesData.ts";
import { useLinkClick } from "../hooks/useLinkClick.ts";
import { useZoomNav } from "../hooks/useZoomNav.ts";
import { renderInline } from "../lib/markdown.ts";
import { noteTarget } from "../lib/routes.ts";
import { citingAddress, citingLines, nodeId } from "../lib/spatial.ts";
import { plainClick } from "../lib/zoom.ts";
import { backlinksOf, type VaultNote } from "../lib/vault.ts";
import { NodeDot } from "./NodeDot.tsx";
import { useNotes } from "./NotesContext.ts";

/** Backlinks with the line that cites this note, to see why it is linked. */
export function Backlinks({ note }: { readonly note: VaultNote }) {
  const gt = useGT();
  const { vault } = useNotes();
  const citing = backlinksOf(vault, note);
  // No links = no noise on the sheet.
  if (citing.length === 0) return null;
  return (
    <section data-n="backlinks-section" aria-label={gt("Incoming links")}>
      <h2 data-n="section-label">
        {gt("{count, plural, =1 {Cited in 1 note} other {Cited in {count} notes}}", {
          count: citing.length,
        })}
      </h2>
      {citing.map((from) => (
        <Backlink key={from.path} from={from} target={note} />
      ))}
    </section>
  );
}

function Backlink({ from, target }: { readonly from: VaultNote; readonly target: VaultNote }) {
  const { environmentId, vault } = useNotes();
  const router = useRouter();
  const source = useNoteSource(environmentId, from.path);
  const onLink = useLinkClick();
  const zoom = useZoomNav();
  const body = source?.body ?? "";
  // You land in the citing note, with the block that holds the link highlighted.
  const open = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!plainClick(event)) return;
    event.preventDefault();
    const at = citingAddress(body, target.title);
    zoom(noteTarget(from.path), {
      dir: "in",
      source: event.currentTarget,
      arrive: at ? nodeId.block(at) : "title",
      fromLabel: target.title,
    });
  };
  return (
    <div data-n="backlink">
      <a
        href={router.buildLocation({ to: "/notes", search: noteTarget(from.path) }).href}
        data-n="backlink-title"
        onClick={open}
      >
        <span>
          <NodeDot type={from.supertag} />
          {from.title}
        </span>
      </a>
      {citingLines(body, target.title)
        .slice(0, 3)
        .map((line, i) => (
          <div
            // oxlint-disable-next-line react/no-array-index-key -- lines of one note body have no identity of their own
            key={i}
            data-n="backlink-line"
            onClick={onLink}
            // Safe: renderInline escapes raw HTML and unsafe hrefs.
            dangerouslySetInnerHTML={{ __html: renderInline(line, vault) }}
          />
        ))}
    </div>
  );
}
