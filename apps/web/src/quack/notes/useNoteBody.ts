// Ported from Alek Notes (useNoteBody.ts, useAutosave.ts): the text of a note being edited, saved
// 500 ms after the last keystroke. The note page and every journal day share it.
import type { Note } from "@t3tools/contracts/quack/notes";
import { useGT } from "gt-react";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

import { parseFrontmatter, withContent } from "./lib/frontmatter";
import { rebaseBody } from "./lib/rebase";
import { useNotesContext } from "./notesContext";

const SAVE_DELAY_MS = 500;

/**
 * The body stays local, so the echo of our own save never moves the caret; what the server
 * rewrote (#task markers) or changed elsewhere (the planner ticked a task) is merged in.
 */
export function useNoteBody(path: string, server: Note) {
  const gt = useGT();
  const { actions } = useNotesContext();
  const [body, setBody] = useState(server.body);
  const [status, setStatus] = useState("");
  // The latest body for callbacks that run before React re-renders (blur, rename).
  const bodyRef = useRef(body);
  const merge = useServerMerge(server, bodyRef, setBody);
  const autosave = useAutosave(async (next) => {
    const saved = await merge.save(next, () => actions.save(path, next));
    setStatus(saved ? gt`Saved` : gt`Not saved. Your text is still here.`);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- merges the server's newer copy (planner, task notes) into the local one
  useEffect(() => {
    if (!merge.isNewer(server)) return;
    const unsent = merge.hasUnsent();
    const merged = merge.adopt(server, bodyRef.current);
    if (unsent) autosave.schedule(merged);
    else merge.markSent(merged);
  });

  function update(next: string) {
    bodyRef.current = next;
    setBody(next);
    setStatus("…");
    autosave.schedule(next);
  }

  /** Replaces the content and keeps the frontmatter as it is. */
  const updateContent = (content: string) => update(withContent(bodyRef.current, content));

  return { body, content: parseFrontmatter(body).content, status, autosave, update, updateContent };
}

type ServerCopy = Pick<Note, "body" | "updatedAt">;

/** The server copy the local edits sit on, the last body sent, and the saves still on the wire. */
function useServerMerge(
  server: ServerCopy,
  bodyRef: RefObject<string>,
  setBody: (body: string) => void,
) {
  const baseRef = useRef({ body: server.body, at: server.updatedAt });
  const sentRef = useRef(server.body);
  const inFlightRef = useRef(0);
  const adopt = (next: ServerCopy, local: string) => {
    const merged = rebaseBody(baseRef.current.body, next.body, local);
    baseRef.current = { body: next.body, at: next.updatedAt };
    bodyRef.current = merged;
    setBody(merged);
    return merged;
  };
  const save = async (next: string, write: () => Promise<Note | null>) => {
    inFlightRef.current++;
    sentRef.current = next;
    baseRef.current = { ...baseRef.current, body: next };
    const saved = await write();
    inFlightRef.current--;
    // Edits typed meanwhile go out with the next save; the server rewrites them again then.
    if (saved === null || inFlightRef.current > 0) return saved;
    if (bodyRef.current === next) sentRef.current = adopt(saved, next);
    else baseRef.current = { body: saved.body, at: saved.updatedAt };
    return saved;
  };
  return {
    adopt,
    save,
    isNewer: (copy: ServerCopy) => copy.updatedAt > baseRef.current.at && inFlightRef.current === 0,
    hasUnsent: () => bodyRef.current !== sentRef.current,
    markSent: (sent: string) => {
      sentRef.current = sent;
    },
  };
}

/** flush() writes now (before a rename), cancel() drops the pending write (after a delete). */
function useAutosave(save: (body: string) => Promise<void>) {
  const pending = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const saveRef = useRef(save);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the latest save callback for the timer
  useLayoutEffect(() => {
    saveRef.current = save;
  });
  const flush = async () => {
    window.clearTimeout(timer.current);
    const body = pending.current;
    pending.current = null;
    if (body !== null) await saveRef.current(body);
  };
  const flushRef = useRef(flush);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- leaving the page must never lose the last keystrokes
  useEffect(() => () => void flushRef.current(), []);
  return {
    flush,
    schedule(body: string) {
      pending.current = body;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    cancel() {
      window.clearTimeout(timer.current);
      pending.current = null;
    },
  };
}
