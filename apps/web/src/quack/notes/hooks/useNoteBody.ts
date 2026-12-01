// Adapted from Alek Notes, src/hooks/useNoteBody.ts
import type { QuackNote } from "@t3tools/contracts";
import { joinFrontmatter, splitFrontmatter } from "@t3tools/shared/quackNotes";
import { useEffect, useRef, useState } from "react";

import { parseFrontmatter } from "../lib/frontmatter.ts";
import { rebaseBody } from "../lib/rebase.ts";
import { useNotes } from "../ui/NotesContext.ts";
import { useAutosave } from "./useAutosave.ts";

export type SaveStatus = "idle" | "saving" | "saved" | "failed";

/**
 * A note's text while it is edited, saved automatically. The note page and every journal day use
 * it: same logic, one place. The body stays local, so the echo of our own save never moves the
 * caret; what the server rewrote (#task markers) or changed elsewhere (the planner) is merged in.
 */
export function useNoteBody(path: string, server: QuackNote) {
  const { actions } = useNotes();
  const [body, setBody] = useState(server.body);
  const [status, setStatus] = useState<SaveStatus>("idle");
  // Latest body for callbacks fired before React re-renders (blur, type picker).
  const bodyRef = useRef(body);
  // The server's copy our local edits sit on, the last body sent, and saves still on the wire.
  const baseRef = useRef({ body: server.body, at: server.updatedAt });
  const sentRef = useRef(server.body);
  const inFlightRef = useRef(0);
  const adopt = (next: QuackNote, local: string) => {
    const merged = rebaseBody(baseRef.current.body, next.body, local);
    baseRef.current = { body: next.body, at: next.updatedAt };
    bodyRef.current = merged;
    setBody(merged);
    return merged;
  };
  const autosave = useAutosave(async (next) => {
    inFlightRef.current++;
    sentRef.current = next;
    baseRef.current = { ...baseRef.current, body: next };
    const saved = await actions.save(path, next);
    inFlightRef.current--;
    setStatus(saved ? "saved" : "failed");
    // Edits typed meanwhile go out with the next save; the server rewrites them again then.
    if (saved === null || inFlightRef.current > 0) return;
    if (bodyRef.current === next) sentRef.current = adopt(saved, next);
    else baseRef.current = { body: saved.body, at: saved.updatedAt };
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- merges changes made elsewhere (planner, task notes) into the local copy
  useEffect(() => {
    if (server.updatedAt <= baseRef.current.at || inFlightRef.current > 0) return;
    const unsent = bodyRef.current !== sentRef.current;
    const merged = adopt(server, bodyRef.current);
    if (unsent) autosave.schedule(merged);
    else sentRef.current = merged;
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
