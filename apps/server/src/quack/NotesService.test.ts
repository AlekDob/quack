import { assert, it } from "@effect/vitest";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as SqlClient from "effect/sql/SqlClient";

import { canEdit } from "./notes/noteAccess.ts";
import { rankNotes } from "./notes/notesSearch.ts";
import * as Notes from "./NotesService.ts";
import { ensureQuackTables } from "./QuackTables.ts";

const fresh = () =>
  Notes.layer.pipe(Layer.provideMerge(NodeSqliteClient.layer({ filename: ":memory:" })));
const gigi = { id: "papero-gigi", name: "Gigi" };

const put = (notes: Notes.NotesService["Service"], entries: Record<string, string>) =>
  notes.apply({
    put: Object.entries(entries).map(([path, body], index) => ({ path, body, updatedAt: index })),
    remove: [],
  });

const paths = (found: ReadonlyArray<Notes.StoredNote>) => found.map((note) => note.path);

it.effect("finds notes by every word, ignoring case and accents, titles first", () =>
  Effect.gen(function* () {
    const notes = yield* Notes.NotesService;
    yield* put(notes, {
      "Persone/Niccolò.md": "- Vive a Città di Castello",
      "Daily/2026-10-18.md": "- Ho sentito [[Niccolò]], vive a citta di castello",
      "Inbox/Altro.md": "- Nessuna relazione",
    });
    const sql = yield* SqlClient.SqlClient;
    // The trigram index exists on this SQLite; the same search without it scans.
    assert.lengthOf(yield* sql`SELECT 1 FROM sqlite_master WHERE name = 'quack_notes_search'`, 1);
    // The note titled like the query comes first, though the Daily note is newer.
    const found = yield* notes.search({ query: "NICCOLO" }, "alek");
    assert.deepStrictEqual(paths(found), ["Persone/Niccolò.md", "Daily/2026-10-18.md"]);
    assert.deepStrictEqual(paths(yield* notes.search({ query: "castèllo di" }, "alek")), [
      "Daily/2026-10-18.md",
      "Persone/Niccolò.md",
    ]);
    const scanned = rankNotes(
      [{ path: "A.md", body: "Perché", updatedAt: 1 }],
      "perche",
      {},
      "alek",
      10,
    );
    assert.deepStrictEqual(paths(scanned), ["A.md"]);
  }).pipe(Effect.provide(fresh())),
);

it("a topic filter also matches inline #tags, not URLs or longer tags", () => {
  const notes = [
    { path: "Front.md", body: "---\ntags: [design]\n---\n- x", updatedAt: 3 },
    { path: "Inline.md", body: "- idea #Design", updatedAt: 2 },
    { path: "Url.md", body: "- https://x.com/#design #design-system", updatedAt: 1 },
  ];
  assert.deepStrictEqual(paths(rankNotes(notes, "", { topic: "design" }, "alek", 10)), [
    "Front.md",
    "Inline.md",
  ]);
});

it.effect("shows a Papero only the notes it may read", () =>
  Effect.gen(function* () {
    const notes = yield* Notes.NotesService;
    const fm = (agenti: string) => `---\nagenti: ${agenti}\n---\n- segreto quack\n`;
    yield* put(notes, {
      "Open.md": "- segreto quack",
      "Hidden.md": fm("nessuno"),
      "Other.md": fm("[papero-bob]"),
      "Shared.md": fm("[papero-bob, papero-gigi]"),
      "Paperi/Gigi/Own.md": "---\nagenti: [papero-bob]\nbloccata: true\n---\n- segreto quack\n",
    });
    const as = (reader: Notes.NoteReader) =>
      notes
        .search({ query: "segreto" }, reader)
        .pipe(Effect.map((found) => paths(found).toSorted()));
    assert.deepStrictEqual(yield* as(gigi), ["Open.md", "Paperi/Gigi/Own.md", "Shared.md"]);
    assert.deepStrictEqual(yield* as("agent"), [
      "Open.md",
      "Other.md",
      "Paperi/Gigi/Own.md",
      "Shared.md",
    ]);
    assert.lengthOf(yield* as("alek"), 5);
    assert.isUndefined(yield* notes.read("Hidden.md", gigi));
    const own = yield* notes.read("Paperi/Gigi/Own.md", gigi);
    assert.isFalse(canEdit(own!, gigi));
    const refused = yield* Effect.flip(notes.write("Paperi/Gigi/Own.md", "- changed", gigi));
    assert.include(refused.message, "locked");
  }).pipe(Effect.provide(fresh())),
);

it.effect("moving a note rewrites [[links]] to it in other notes", () =>
  Effect.gen(function* () {
    const notes = yield* Notes.NotesService;
    yield* put(notes, {
      "Inbox/Quack.md": "- an editor",
      "Daily/2026-10-18.md": "- worked on [[Quack]] and [[quack|the duck]] and [[Quack#Plan]]",
    });
    yield* notes.move("Inbox/Quack.md", "Progetti/Quack Editor.md", "alek");
    assert.isUndefined(yield* notes.read("Inbox/Quack.md", "alek"));
    const daily = yield* notes.read("Daily/2026-10-18.md", "alek");
    assert.strictEqual(
      daily?.body,
      "- worked on [[Quack Editor]] and [[Quack Editor|the duck]] and [[Quack Editor#Plan]]",
    );
    assert.deepStrictEqual(paths(yield* notes.backlinks("Progetti/Quack Editor.md", "alek")), [
      "Daily/2026-10-18.md",
    ]);
  }).pipe(Effect.provide(fresh())),
);

it.effect("remember saves a note, links it from today's Daily note and dedupes by URL", () =>
  Effect.gen(function* () {
    const notes = yield* Notes.NotesService;
    const input = { title: "Effect docs", url: "https://Effect.website/docs/", tags: ["#Effect"] };
    const first = yield* notes.remember({ ...input, supertag: "Bookmark" }, "agent");
    assert.isTrue(first.created);
    assert.strictEqual(first.note.path, "Fonti/Effect docs.md");
    assert.include(first.note.body, "url: https://effect.website/docs");
    assert.include(first.note.body, "  - effect");
    // The test clock starts at the epoch: 1 January 1970 in Italy.
    const daily = yield* notes.read("Daily/1970-01-01.md", "alek");
    assert.strictEqual(daily?.body, "# 1970-01-01\n\n- [[Effect docs]]\n");
    const again = yield* notes.remember({ ...input, url: "https://effect.website/docs" }, "agent");
    assert.isFalse(again.created);

    const mine = yield* notes.remember({ title: "Short answers" }, gigi);
    assert.strictEqual(mine.note.path, "Paperi/Gigi/Short answers.md");
    assert.include(mine.note.body, "agenti: [papero-gigi]");
    const linked = yield* notes.read("Daily/1970-01-01.md", "alek");
    assert.strictEqual(linked?.body, "# 1970-01-01\n\n- [[Effect docs]]\n- [[Short answers]]\n");
  }).pipe(Effect.provide(fresh())),
);

it.effect("copies the old Papero memory into notes once, keeping the user's entries locked", () =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* ensureQuackTables();
    yield* sql`INSERT INTO quack_paperi VALUES ('papero-gigi', 'Gigi', '', NULL, 'project', 'thread',
      '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`;
    yield* sql`INSERT INTO quack_papero_memories VALUES
      ('papero-gigi', 'name', 'The user is Alek.', 'user', '2026-01-02T00:00:00.000Z'),
      ('papero-gigi', 'tone', 'Prefers short answers.', 'bot', '2026-01-03T00:00:00.000Z')`;
    yield* ensureQuackTables();
    yield* ensureQuackTables();
    const notes = yield* Notes.NotesService;
    const name = yield* notes.read("Paperi/Gigi/name.md", gigi);
    assert.strictEqual(
      name?.body,
      "---\nagenti: [papero-gigi]\nbloccata: true\n---\nThe user is Alek.\n",
    );
    assert.isFalse(canEdit(name!, gigi));
    const tone = yield* notes.read("Paperi/Gigi/tone.md", gigi);
    assert.isTrue(canEdit(tone!, gigi));
    assert.strictEqual(tone?.updatedAt, Date.parse("2026-01-03T00:00:00.000Z"));
    assert.lengthOf(yield* sql`SELECT 1 FROM quack_papero_memories`, 0);
  }).pipe(Effect.provide(fresh())),
);
