// Adapted from Alek Notes, src/pages/JournalsPage.tsx
import type { QuackNote } from "@t3tools/contracts";
import { dailyNoteDay, dailyNotePath, romeDayId } from "@t3tools/shared/quackNotes";
import { Link } from "@tanstack/react-router";
import { useGT, useLocale } from "gt-react";
import { useEffect, useRef, useState } from "react";

import { useNoteSource } from "../data/notesData.ts";
import { useArrival } from "../hooks/useArrival.ts";
import { useNoteBody } from "../hooks/useNoteBody.ts";
import { useZoomNav } from "../hooks/useZoomNav.ts";
import { dailyTemplate, journalTitle } from "../lib/dates.ts";
import { noteTarget } from "../lib/routes.ts";
import type { VaultNote } from "../lib/vault.ts";
import { BlockEditor } from "../ui/BlockEditor.tsx";
import { useNotes } from "../ui/NotesContext.ts";
import { NoteSkeleton } from "./NotePage.tsx";

// Days shown at a time: the others arrive while scrolling, like Logseq.
const PAGE = 10;

/**
 * The journal is home and inbox at once, like Logseq: today on top, then the days before, all
 * editable in place. The date stays on top while you scroll its day.
 */
export function JournalsPage() {
  const { vault, actions } = useNotes();
  const days = vault.notes
    .filter((note) => dailyNoteDay(note.path) !== null)
    .toSorted((a, b) => b.path.localeCompare(a.path));
  const { count, setSentinel } = useLoadMore(days.length);
  useArrival(true);
  const hasToday = useRef(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- creates today's page on the server the first time the journal opens on a day without one
  useEffect(() => {
    const path = dailyNotePath(romeDayId(Date.now()));
    if (hasToday.current || vault.byPath.has(path)) return;
    hasToday.current = true;
    void actions.save(path, dailyTemplate(dailyNoteDay(path)!));
  }, [vault, actions]);
  return (
    <div data-n="journals">
      {days.slice(0, count).map((note) => (
        <JournalDay key={note.path} note={note} />
      ))}
      <div ref={setSentinel} aria-hidden="true" />
    </div>
  );
}

function JournalDay({ note }: { readonly note: VaultNote }) {
  const gt = useGT();
  const { environmentId } = useNotes();
  const source = useNoteSource(environmentId, note.path);
  if (!source) return <NoteSkeleton label={gt("Loading the day")} />;
  return <JournalDayEditor note={note} source={source} />;
}

function JournalDayEditor({
  note,
  source,
}: {
  readonly note: VaultNote;
  readonly source: QuackNote;
}) {
  const locale = useLocale();
  const { fm, updateContent } = useNoteBody(note.path, source);
  const zoomNav = useZoomNav();
  const date = journalTitle(note.path, locale) ?? note.title;
  return (
    <section data-n="journal" aria-label={date}>
      <h2 data-n="journal-head">
        <Link data-n="note-title journal-title" to="/notes" search={noteTarget(note.path)}>
          {date}
        </Link>
      </h2>
      <BlockEditor
        content={fm.content}
        title={note.title}
        onZoom={(address, source) => zoomNav(noteTarget(note.path, address), { dir: "in", source })}
        onChange={updateContent}
      />
    </section>
  );
}

/** Grows the visible slice by PAGE when the sentinel gets near the viewport. */
function useLoadMore(total: number) {
  const [count, setCount] = useState(PAGE);
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- an intersection observer on the sentinel loads more days near the end
  useEffect(() => {
    if (!sentinel || count >= total) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setCount((current) => current + PAGE);
      },
      { rootMargin: "800px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sentinel, count, total]);
  return { count, setSentinel };
}
