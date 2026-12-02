import { createFileRoute } from "@tanstack/react-router";

import { validateNotesSearch } from "../quack/notes/lib/notesSearch";
import { NotesPage } from "../quack/notes/NotesPage";

export const Route = createFileRoute("/_chat/notes")({
  validateSearch: validateNotesSearch,
  component: NotesPage,
});
