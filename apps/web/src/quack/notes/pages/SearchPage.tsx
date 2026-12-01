// Adapted from Alek Notes, src/pages/SearchPage.tsx
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { useEffect, useState } from "react";

import { Skeleton } from "~/components/ui/skeleton";
import { useAtomCommand } from "~/state/use-atom-command";
import { quackEnvironment } from "../../state";
import { useArrival } from "../hooks/useArrival.ts";
import { makeSnippet, parseQuery, scoreHit } from "../lib/search.ts";
import { collectTopics } from "../lib/topics.ts";
import { topicStyle } from "../lib/typeColors.ts";
import type { Vault } from "../lib/vault.ts";
import { NoteList, type NoteRow } from "../ui/NoteList.tsx";
import { useNotes } from "../ui/NotesContext.ts";

// Quick filters = tokens of the same syntax one can type by hand.
const FILTERS = ["#Tool", "#Human", "#Project", "#Bookmark", "#Info"];
/** Most used topics shown as filters; the others are still searchable by typing #topic. */
const TOPIC_FILTERS = 12;
const SEARCH_LIMIT = 100;

export function SearchPage({ q }: { readonly q: string }) {
  const gt = useGT();
  const navigate = useNavigate();
  const { vault } = useNotes();
  const rows = useSearchRows(q);
  const topics = collectTopics(vault.notes).slice(0, TOPIC_FILTERS);
  const tokens = q.split(/\s+/).filter(Boolean);
  useArrival(rows !== null);
  const setQ = (value: string) =>
    void navigate({
      to: "/notes",
      search: value ? { view: "search", q: value } : { view: "search" },
      replace: true,
    });
  // One supertag filter at a time; topics (AND) combine with it.
  const toggle = (filter: string) => {
    const isType = (token: string) => FILTERS.includes(token);
    const rest = tokens.filter((token) => token !== filter && !(isType(filter) && isType(token)));
    setQ((tokens.includes(filter) ? rest : [...rest, filter]).join(" "));
  };
  return (
    <div data-n="page">
      <h1 data-n="page-title">{gt("Search", { $context: "page title" })}</h1>
      <input
        data-n="search-input"
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder={gt("Search…")}
        aria-label={gt("Search", { $context: "search field" })}
        autoFocus
      />
      <div data-n="filters">
        {FILTERS.map((filter) => (
          <button
            key={filter}
            type="button"
            data-n={`search-filter${tokens.includes(filter) ? " active" : ""}`}
            aria-pressed={tokens.includes(filter)}
            onClick={() => toggle(filter)}
          >
            {filter}
          </button>
        ))}
      </div>
      {topics.length > 0 && (
        <div data-n="filters topic-filters" role="group" aria-label={gt("Topics")}>
          {topics.map(({ topic, count }) => (
            <button
              key={topic}
              type="button"
              data-n={`topic${tokens.includes(`#${topic}`) ? " active" : ""}`}
              style={topicStyle(topic)}
              aria-pressed={tokens.includes(`#${topic}`)}
              onClick={() => toggle(`#${topic}`)}
            >
              #{topic} <span data-n="topic-count">{count}</span>
            </button>
          ))}
        </div>
      )}
      <h2 data-n="section-label">
        {q.trim()
          ? gt("{count, plural, =1 {1 result} other {{count} results}}", {
              count: rows?.length ?? 0,
            })
          : gt("All notes")}
      </h2>
      {rows === null ? (
        <ResultsSkeleton label={gt("Searching the notes")} />
      ) : (
        <NoteList
          showReaders
          rows={rows}
          empty={gt("No results. Try fewer words or remove a filter.")}
        />
      )}
    </div>
  );
}

/** Every note newest first without a query; the server's matches, ranked like Alek Notes, with one. */
function useSearchRows(q: string): readonly NoteRow[] | null {
  const { environmentId, vault } = useNotes();
  const search = useAtomCommand(quackEnvironment.searchNotes);
  const [found, setFound] = useState<{
    readonly q: string;
    readonly rows: readonly NoteRow[];
  } | null>(null);
  const query = q.trim();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- runs the server search for the query in the URL; bodies live on the server only
  useEffect(() => {
    if (!query) return;
    let current = true;
    const parsed = parseQuery(query);
    void search({
      environmentId,
      input: {
        query: parsed.terms.join(" "),
        ...(parsed.tipo ? { type: parsed.tipo } : {}),
        ...(parsed.topics[0] ? { topic: parsed.topics[0] } : {}),
        limit: SEARCH_LIMIT,
      },
    }).then((result) => {
      if (current && result._tag === "Success")
        setFound({ q: query, rows: rankRows(result.value.notes, vault, query) });
    });
    return () => {
      current = false;
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a vault update must not rerun the search on every keystroke save
  }, [query, environmentId]);
  if (!query)
    return vault.notes.toSorted((a, b) => b.updatedAt - a.updatedAt).map((note) => ({ note }));
  // While the next answer travels, the previous results stay instead of flashing empty.
  return found?.rows ?? null;
}

function rankRows(
  hits: ReadonlyArray<{
    readonly path: string;
    readonly excerpt: string;
    readonly updatedAt: number;
  }>,
  vault: Vault,
  q: string,
): NoteRow[] {
  const { terms, topics } = parseQuery(q);
  return hits
    .flatMap((hit) => {
      const note = vault.byPath.get(hit.path);
      // The server already matched the first topic, inline #tags included (bodies live there).
      if (!note || !topics.slice(1).every((topic) => note.topics.includes(topic))) return [];
      return [
        {
          note,
          snippet: makeSnippet(hit.excerpt, terms[0]),
          score: scoreHit(note.title, hit.excerpt, terms),
        },
      ];
    })
    .toSorted((a, b) => b.score - a.score || b.note.updatedAt - a.note.updatedAt);
}

function ResultsSkeleton({ label }: { readonly label: string }) {
  return (
    <div role="status" aria-label={label}>
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="mb-1 h-10" />
      ))}
    </div>
  );
}
