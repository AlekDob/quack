// Quack: the notes a Papero reads as its memory (its own folder and the notes naming it), opened
// from the Papero's page with "Memory in Notes".
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";

import { DuckImage, paperoDuckId } from "../../PaperoDuck";
import { useArrival } from "../hooks/useArrival.ts";
import { isPaperoMemory } from "../lib/visibility.ts";
import { NoteList } from "../ui/NoteList.tsx";
import { useNotes } from "../ui/NotesContext.ts";

export function PaperoMemoryPage({ paperoId }: { readonly paperoId: string }) {
  const gt = useGT();
  const navigate = useNavigate();
  const { vault, paperi } = useNotes();
  const papero = paperi.find((item) => item.id === paperoId);
  useArrival(true);
  if (!papero) return <p data-n="empty">{gt("This Papero no longer exists.")}</p>;
  const notes = vault.notes
    .filter((note) => isPaperoMemory(note, papero))
    .toSorted((a, b) => b.updatedAt - a.updatedAt);
  return (
    <div data-n="page">
      <h1 data-n="page-title papero-title">
        <DuckImage duck={paperoDuckId(papero)} className="size-8" />
        {gt("Memory of {name}", { name: papero.name, $context: "a note a Papero (agent) keeps" })}
      </h1>
      <p data-n="page-sub">
        {gt("Its own notes and the ones you let it read.")}{" "}
        <button
          type="button"
          data-n="btn-text"
          onClick={() => void navigate({ to: "/notes", search: { view: "search" } })}
        >
          {gt("All notes")}
        </button>
      </p>
      <NoteList
        showReaders
        rows={notes.map((note) => ({ note }))}
        empty={gt("{name} has no memory yet.", { name: papero.name })}
      />
    </div>
  );
}
