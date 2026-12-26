/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css: outliner surfaces, rendered markdown and pseudo-element dots Tailwind cannot express. */
// Ported from Alek Notes (pages/SearchPage.tsx, NoteList.tsx). The server searches: every word must
// match a word start, accents ignored; the supertag filters narrow to one tag.
import type { NoteSearchHit } from "@t3tools/contracts/quack/notes";
import { useNavigate } from "@tanstack/react-router";
import { part, plural, useGT, useLocale } from "gt-react";
import { useEffect, useState, type MouseEvent } from "react";

import { noteType, SUPERTAGS } from "./lib/nodeType";
import { noteSearch, type NotesSearch } from "./lib/notesSearch";
import { nodeId } from "./lib/spatial";
import { notesHref } from "./Markdown";
import { NodeDot } from "./NodeParts";
import { useNotesContext } from "./notesContext";
import { NoteListSkeleton } from "./Skeletons";
import { pageLabel, plainClick, useZoomNav } from "./zoom";

const RESULTS = 100;

export function SearchView({ search }: { readonly search: NotesSearch }) {
  const gt = useGT();
  const navigate = useNavigate();
  const q = search.q ?? "";
  const tokens = q.split(/\s+/).filter(Boolean);
  // Any "#word" filters by that tag (a chip click lands here), the supertags just have buttons.
  const tag = tokens.find((t) => /^#\p{L}/u.test(t));
  const words = tokens.filter((t) => t !== tag).join(" ");
  const hits = useSearchHits(words, tag?.slice(1));
  const setQ = (value: string) => {
    const { q: _old, ...rest } = search;
    void navigate({ to: "/notes", search: value ? { ...rest, q: value } : rest, replace: true });
  };
  // One supertag filter at a time, as in Alek Notes.
  const toggle = (filter: string) =>
    setQ(
      [
        ...tokens.filter((t) => t !== filter && t !== tag),
        ...(tag === filter ? [] : [filter]),
      ].join(" "),
    );
  return (
    <div className="page">
      <h1 className="page-title">{gt`Search`}</h1>
      <input
        className="search-input"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={gt`Search…`}
        aria-label={gt`Search`}
      />
      <div className="filters">
        {SUPERTAGS.map((type) => (
          <button
            key={type}
            type="button"
            className={`filter${tag === `#${type}` ? " active" : ""}`}
            aria-pressed={tag === `#${type}`}
            onClick={() => toggle(`#${type}`)}
          >
            #{type}
          </button>
        ))}
      </div>
      <h2 className="section-label">
        {q.trim()
          ? gt`${plural({ count: hits?.length ?? 0 }, { one: part`${{ count: hits?.length ?? 0 }} result`, other: part`${{ count: hits?.length ?? 0 }} results` })}`
          : gt`All notes`}
      </h2>
      {hits === null ? (
        <NoteListSkeleton label={gt`Searching the notes`} />
      ) : (
        <NoteRows hits={hits} showSnippet={!!q.trim()} />
      )}
    </div>
  );
}

/** Asked again on every change of the query or of the vault; a newer answer wins. */
function useSearchHits(query: string, tag: string | undefined) {
  const { actions, notes } = useNotesContext();
  const [hits, setHits] = useState<readonly NoteSearchHit[] | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- searches on the server again whenever the vault list changes; the commands are fresh closures
  useEffect(() => {
    let live = true;
    const input = { limit: RESULTS, ...(query ? { query } : {}), ...(tag ? { tag } : {}) };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- searches again whenever the vault list changes; the command is a fresh closure
    void actions.search(input).then((result) => {
      if (live) setHits(result?.hits ?? []);
    });
    return () => {
      live = false;
    };
  }, [query, tag, notes]);
  return hits;
}

function NoteRows({
  hits,
  showSnippet,
}: {
  readonly hits: readonly NoteSearchHit[];
  readonly showSnippet: boolean;
}) {
  const gt = useGT();
  const locale = useLocale();
  const zoom = useZoomNav();
  const { embed } = useNotesContext();
  if (hits.length === 0) {
    return <div className="empty">{gt`No results. Try fewer words or drop a filter.`}</div>;
  }
  // The row's title becomes the note's title (zoom in).
  function open(e: MouseEvent<HTMLAnchorElement>, path: string) {
    if (!plainClick(e)) return;
    e.preventDefault();
    const source = e.currentTarget.querySelector(".row-title");
    const fromLabel = pageLabel(gt`Search`);
    zoom(noteSearch(path, undefined, embed), { dir: "in", source, arrive: "title", fromLabel });
  }
  const shortDate = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });
  return (
    <ul className="rows">
      {hits.map((hit) => (
        <li key={hit.path} data-node={nodeId.note(hit.path)}>
          <a
            href={notesHref(noteSearch(hit.path, undefined, embed))}
            className="row"
            onClick={(e) => open(e, hit.path)}
          >
            <span className="row-title">
              <NodeDot type={noteType(hit)} />
              {hit.title}
            </span>
            <span className="row-side">
              <span className="row-meta">
                {hit.path.includes("/") ? hit.path.split("/")[0] : ""}
              </span>
              <span className="row-date">{shortDate(hit.updatedAt)}</span>
            </span>
            {showSnippet && hit.snippet ? <Snippet text={hit.snippet} /> : null}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The server marks hits as [word]; they show highlighted. */
function Snippet({ text }: { readonly text: string }) {
  return (
    <span className="row-snippet">
      {text.split(/(\[[^\]]*\])/).map((part, i) =>
        // oxlint-disable-next-line react/no-array-index-key -- the parts of one fixed snippet
        /^\[.*\]$/.test(part) ? <mark key={i}>{part.slice(1, -1)}</mark> : part,
      )}
    </span>
  );
}
