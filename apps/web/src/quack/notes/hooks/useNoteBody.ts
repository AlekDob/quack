// Adapted from Alek Notes, src/hooks/useNoteBody.ts
import { joinFrontmatter, splitFrontmatter } from "@t3tools/shared/quackNotes";
import { useRef, useState } from "react";

import { parseFrontmatter } from "../lib/frontmatter.ts";
import { useNotes } from "../ui/NotesContext.ts";
import { useAutosave } from "./useAutosave.ts";

export type SaveStatus = "idle" | "saving" | "saved" | "failed";

/**
 * A note's text while it is edited, saved automatically. The note page and every journal day use
 * it: same logic, one place. The body starts from the server and then stays local, so the echo
 * of our own save never moves the caret.
 */
export function useNoteBody(path: string, initialBody: string) {
  const { actions } = useNotes();
  const [body, setBody] = useState(initialBody);
  const [status, setStatus] = useState<SaveStatus>("idle");
  // Latest body for callbacks fired before React re-renders (blur, type picker).
  const bodyRef = useRef(body);
  const autosave = useAutosave(async (next) => {
    setStatus((await actions.save(path, next)) ? "saved" : "failed");
  });
  const fm = parseFrontmatter(body);

  const update = (next: string) => {
    bodyRef.current = next;
    setBody(next);
    setStatus("saving");
    autosave.schedule(next);
  };

  /** Replace the content and keep the frontmatter as it is. */
  const updateContent = (content: string) => {
    const { lines } = splitFrontmatter(bodyRef.current);
    update(lines.length > 0 ? joinFrontmatter(lines, content) : content);
  };

  /** Apply a change to the latest body (frontmatter edits from pickers). */
  const edit = (change: (body: string) => string) => update(change(bodyRef.current));

  return { body, fm, status, setStatus, autosave, update, updateContent, edit };
}
