// Adapted from Alek Notes, src/components/NewNotePrompt.tsx
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";

import { freePath, recordBody, SUPERTAGS, TYPE_PRIORITY, type Supertag } from "../lib/records.ts";
import { noteTarget } from "../lib/routes.ts";
import { findNoteByTitle } from "../lib/vault.ts";
import { useNotes } from "../ui/NotesContext.ts";
import { NotePage } from "./NotePage.tsx";

/** A [[link]] to a note that does not exist yet: pick what to create there, Tana-style. */
export function NewNotePage({ title }: { readonly title: string }) {
  const gt = useGT();
  const navigate = useNavigate();
  const { vault, actions } = useNotes();
  const existing = findNoteByTitle(vault, title);
  if (existing) return <NotePage path={existing.path} />;
  const create = async (type: Supertag | null) => {
    const taken = new Set(vault.notes.map((note) => note.path.toLowerCase()));
    const folder = type ? SUPERTAGS[type].folder : "Cose";
    const path = freePath(folder, title, taken, title);
    const body = type ? recordBody(type, { ambito: "personale" }) : `# ${title}\n\n`;
    if (await actions.save(path, body))
      void navigate({ to: "/notes", search: noteTarget(path), replace: true });
  };
  return (
    <div>
      <h1 data-n="page-title">{title}</h1>
      <p data-n="page-sub">{gt("This note does not exist yet. What do you want to create?")}</p>
      <div data-n="row-actions">
        <button type="button" data-n="btn btn-primary" onClick={() => void create(null)}>
          {gt("Plain note")}
        </button>
        {TYPE_PRIORITY.map((type) => (
          <button key={type} type="button" data-n="btn btn-ghost" onClick={() => void create(type)}>
            {type}
          </button>
        ))}
      </div>
    </div>
  );
}
