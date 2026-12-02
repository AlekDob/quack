/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css: outliner surfaces, rendered markdown and pseudo-element dots Tailwind cannot express. */
// Ported from Alek Notes (Backlinks.tsx): the notes that cite this one, each with the lines that
// cite it, so the "why" of the link shows. The server finds them; no list when there are none.
import type { NoteBacklinksResult, NoteSummary } from "@t3tools/contracts";
import { part, plural, useGT } from "gt-react";
import { useEffect, useState, type MouseEvent } from "react";

import { asSupertag } from "./lib/nodeType";
import { noteSearch } from "./lib/notesSearch";
import { InlineMarkdown, notesHref, useLinkClick } from "./Markdown";
import { NodeDot } from "./NodeParts";
import { useNotesContext } from "./notesContext";
import { plainClick, useZoomNav } from "./zoom";

type Backlink = NoteBacklinksResult["backlinks"][number];

export function Backlinks({ note }: { readonly note: NoteSummary }) {
  const gt = useGT();
  const { notes, embed } = useNotesContext();
  const backlinks = useBacklinks(note.path, notes);
  const onLink = useLinkClick();
  const zoom = useZoomNav();
  if (backlinks.length === 0) return null;
  function open(e: MouseEvent<HTMLAnchorElement>, from: Backlink) {
    if (!plainClick(e)) return;
    e.preventDefault();
    const search = noteSearch(from.path, undefined, embed);
    zoom(search, { dir: "in", source: e.currentTarget, arrive: "title", fromLabel: note.title });
  }
  const tagsOf = (path: string) => notes.find((n) => n.path === path)?.tags ?? [];
  return (
    <section className="backlinks-section" aria-label={gt`Incoming links`}>
      <h2 className="section-label">
        {gt`${plural({ count: backlinks.length }, { one: part`Cited in ${{ count: backlinks.length }} note`, other: part`Cited in ${{ count: backlinks.length }} notes` })}`}
      </h2>
      {backlinks.map((from) => (
        <div key={from.path} className="backlink">
          <a
            href={notesHref(noteSearch(from.path, undefined, embed))}
            className="backlink-title"
            onClick={(e) => open(e, from)}
          >
            <span>
              <NodeDot type={asSupertag(tagsOf(from.path))} />
              {from.title}
            </span>
          </a>
          {from.lines.slice(0, 3).map((line, i) => (
            // oxlint-disable-next-line react/no-array-index-key -- the same line can cite twice; order is fixed
            <div key={i} className="backlink-line" onClick={onLink}>
              <InlineMarkdown text={line} />
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

/** Asked again whenever the vault list changes, so a new citation shows without a reload. */
function useBacklinks(path: string, notes: ReadonlyArray<NoteSummary>): readonly Backlink[] {
  const { actions } = useNotesContext();
  const [backlinks, setBacklinks] = useState<readonly Backlink[]>([]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- fetches from the server again whenever the vault list changes; the commands are fresh closures
  useEffect(() => {
    let live = true;
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- asks again whenever the vault list changes; the command is a fresh closure
    void actions.backlinks(path).then((result) => {
      if (live && result) setBacklinks(result.backlinks);
    });
    return () => {
      live = false;
    };
  }, [path, notes]);
  return backlinks;
}
