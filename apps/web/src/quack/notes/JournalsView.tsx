/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css: outliner surfaces, rendered markdown and pseudo-element dots Tailwind cannot express. */
// Ported from Alek Notes (pages/JournalsPage.tsx): the journal is home and inbox together, Logseq
// style. Today on top, then the days before, all editable in place; the date sticks while you scroll.
import type { Note, NoteSummary } from "@t3tools/contracts/quack/notes";
import { useLocale } from "gt-react";
import { useEffect, useRef, useState } from "react";

import { BlockEditor } from "./BlockEditor";
import { dailyPath, dailyTemplate, journalTitle } from "./lib/dates";
import { noteSearch } from "./lib/notesSearch";
import { notesHref } from "./Markdown";
import { useNote } from "./notesData";
import { useNotesContext } from "./notesContext";
import { JournalSkeleton } from "./Skeletons";
import { useNoteBody } from "./useNoteBody";
import { plainClick, useZoomNav } from "./zoom";

/** Days shown at a time; the others arrive as you scroll, as in Logseq. */
const PAGE = 10;

export function JournalsView() {
  const { notes } = useNotesContext();
  useEnsureDaily(notes);
  const days = notes.filter((n) => n.path.startsWith("Daily/") && journalTitle(n.path, "en"));
  days.sort((a, b) => b.path.localeCompare(a.path));
  const { count, ref } = useLoadMore(days.length);
  return (
    <div className="journals">
      {days.length === 0 ? <JournalSkeleton /> : null}
      {days.slice(0, count).map((note) => (
        <JournalDay key={note.path} summary={note} />
      ))}
      <div ref={ref} aria-hidden="true" />
    </div>
  );
}

/** Today's page exists as soon as the journal opens, once per day and tab. */
function useEnsureDaily(notes: ReadonlyArray<NoteSummary>) {
  const { actions } = useNotesContext();
  const asked = useRef("");
  const path = dailyPath();
  const missing = !notes.some((n) => n.path === path);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- creates today's note on the server when the vault has none
  useEffect(() => {
    if (!missing || asked.current === path) return;
    asked.current = path;
    void actions.create(path, dailyTemplate());
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the create command is a fresh closure; the path guard runs it once a day
  }, [missing, path]);
}

function JournalDay({ summary }: { readonly summary: NoteSummary }) {
  const { environmentId } = useNotesContext();
  const { note } = useNote(environmentId, summary.path);
  if (!note) return <JournalSkeleton />;
  return <JournalEditor note={note} />;
}

function JournalEditor({ note }: { readonly note: Note }) {
  const locale = useLocale();
  const { embed } = useNotesContext();
  const { content, updateContent } = useNoteBody(note.path, note);
  const zoom = useZoomNav();
  const date = journalTitle(note.path, locale) ?? note.title;
  const search = noteSearch(note.path, undefined, embed);
  return (
    <section className="journal" aria-label={date}>
      <h2 className="journal-head">
        <a
          className="note-title journal-title"
          href={notesHref(search)}
          onClick={(e) => {
            if (!plainClick(e)) return;
            e.preventDefault();
            zoom(search, { dir: "in", source: e.currentTarget });
          }}
        >
          {date}
        </a>
      </h2>
      <BlockEditor
        content={content}
        title={note.title}
        onZoom={(address, source) =>
          zoom(noteSearch(note.path, address, embed), { dir: "in", source })
        }
        onChange={updateContent}
      />
    </section>
  );
}

/** Grows the visible slice by PAGE when the sentinel nears the viewport. */
function useLoadMore(total: number) {
  const [count, setCount] = useState(PAGE);
  const ref = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- an IntersectionObserver on the sentinel grows the list
  useEffect(() => {
    const el = ref.current;
    if (!el || count >= total) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setCount((c) => c + PAGE);
      },
      { rootMargin: "800px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [count, total]);
  return { count, ref };
}
