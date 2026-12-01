// @effect-diagnostics-next-line nodeBuiltinImport:off -- a one-shot import reads one small file on this machine.
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- see above.
import * as NodePath from "node:path";

import { QuackError, QuackNote } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

const ALEK_NOTES_URL = "https://alek-notes.vercel.app/api/notes";
const TOKEN_FILE = NodePath.join(NodeOS.homedir(), ".config", "alek-notes", "brain-api-token");
const isNote = Schema.is(QuackNote);

/**
 * The whole Alek Notes vault (GET /api/notes), with the token read on this server's machine so it
 * never passes through a tool call. Notes this vault refuses (bad path, too large) are counted.
 */
export const fetchAlekNotes = Effect.tryPromise({
  try: async () => {
    const token = (await NodeFSP.readFile(TOKEN_FILE, "utf8")).trim();
    // @effect-diagnostics-next-line globalFetchInEffect:off -- one request for a one-shot import.
    const response = await fetch(ALEK_NOTES_URL, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`Alek Notes answered HTTP ${response.status}`);
    const payload = (await response.json()) as { readonly notes?: unknown };
    const notes: ReadonlyArray<unknown> = Array.isArray(payload.notes) ? payload.notes : [];
    const valid = notes.filter(isNote);
    return { notes: valid, skipped: notes.length - valid.length };
  },
  catch: (cause) =>
    new QuackError({
      message: `Could not download the Alek Notes vault (token file ${TOKEN_FILE}).`,
      cause,
    }),
});
