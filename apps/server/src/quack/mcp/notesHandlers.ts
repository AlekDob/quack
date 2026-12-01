import { OrchestratorMcpFailure, type QuackError } from "@t3tools/contracts";
import * as Effect from "effect/Effect";

import * as McpInvocationContext from "../../mcp/McpInvocationContext.ts";
import * as McpToolAccess from "../../mcp/McpToolAccess.ts";
import { fetchAlekNotes } from "../notes/importAlekNotes.ts";
import { formatNote, titleFromPath } from "../notes/noteText.ts";
import * as Notes from "../NotesService.ts";
import * as Paperi from "../PaperiService.ts";
import type { NotesToolkit } from "./notesTools.ts";

const toFailure = (error: QuackError) =>
  new OrchestratorMcpFailure({
    code: error.cause === undefined ? "invalid_request" : "orchestration_error",
    message: error.message,
  });

/** A Papero in its own chat reads as itself; any other caller acts for Alek. */
const callerReader = Effect.fn("QuackMcp.notesReader")(function* () {
  const scope = yield* McpInvocationContext.McpInvocationContext;
  const threadId = scope.thread?.threadId;
  if (threadId === undefined) return "agent" as const;
  const paperi = yield* Paperi.PaperiService;
  const papero = yield* paperi.forThread(threadId).pipe(Effect.mapError(toFailure));
  return papero === undefined ? ("agent" as const) : { id: papero.id, name: papero.name };
});

/** Runs a vault operation as the calling reader. */
const asCaller = Effect.fn("QuackMcp.notesAsCaller")(function* <A>(
  run: (
    notes: Notes.NotesService["Service"],
    reader: Notes.NoteReader,
  ) => Effect.Effect<A, QuackError>,
) {
  const reader = yield* callerReader();
  const notes = yield* Notes.NotesService;
  return yield* run(notes, reader).pipe(Effect.mapError(toFailure));
});

export const notesHandlers: McpToolAccess.Handlers<typeof NotesToolkit.tools> = {
  remember: McpToolAccess.writes((input) =>
    asCaller((notes, reader) =>
      notes
        .remember(input, reader)
        .pipe(
          Effect.map(
            ({ note, created }) =>
              `${created ? "Salvato" : "Già presente"}: ${titleFromPath(note.path)} (${note.path})`,
          ),
        ),
    ),
  ),
  recall: McpToolAccess.reads((input) =>
    asCaller((notes, reader) =>
      notes
        .search(
          { query: input.query, type: input.supertag, topic: input.topic, limit: input.limit },
          reader,
        )
        .pipe(
          Effect.map((found) =>
            found.length > 0
              ? found.map((note) => formatNote(note)).join("\n\n")
              : "Nessun ricordo trovato.",
          ),
        ),
    ),
  ),
  read_note: McpToolAccess.reads((input) =>
    Effect.flatMap(
      asCaller((notes, reader) => notes.read(input.path, reader)),
      (note) =>
        note === undefined
          ? Effect.fail(
              new OrchestratorMcpFailure({
                code: "invalid_request",
                message: `Note not found: ${input.path}`,
              }),
            )
          : Effect.succeed(note.body),
    ),
  ),
  write_note: McpToolAccess.writes((input) =>
    asCaller((notes, reader) =>
      notes.write(input.path, input.body, reader).pipe(Effect.as(`Salvata: ${input.path}`)),
    ),
  ),
  delete_note: McpToolAccess.writes((input) =>
    asCaller((notes, reader) =>
      notes.remove(input.path, reader).pipe(Effect.as(`Eliminata: ${input.path}`)),
    ),
  ),
  move_note: McpToolAccess.writes((input) =>
    asCaller((notes, reader) =>
      notes
        .move(input.from, input.to, reader)
        .pipe(Effect.as(`Spostata: ${input.from} → ${input.to}`)),
    ),
  ),
  notes_import: McpToolAccess.writes((input) =>
    Effect.gen(function* () {
      if ((yield* callerReader()) !== "agent")
        return yield* new OrchestratorMcpFailure({
          code: "invalid_request",
          message: "A Papero cannot import the vault.",
        });
      const notes = yield* Notes.NotesService;
      const vault = yield* fetchAlekNotes.pipe(Effect.mapError(toFailure));
      if (input.dryRun !== true)
        yield* notes.apply({ put: vault.notes, remove: [] }).pipe(Effect.mapError(toFailure));
      return { imported: vault.notes.length, skipped: vault.skipped };
    }),
  ),
};
