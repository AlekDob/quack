import { assert, it } from "@effect/vitest";
import { PaperoId } from "@t3tools/contracts/quack/paperi";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { LinkPreview } from "./linkPreview.ts";
import * as Notes from "./NotesService.ts";

const THUMB = "https://effect.website/og.png";
const offlinePreview = Layer.succeed(LinkPreview, { image: () => Effect.succeed(THUMB) });

const layer = it.layer(
  Notes.layer.pipe(
    Layer.provideMerge(NodeSqliteClient.layer({ filename: ":memory:" })),
    Layer.provide(offlinePreview),
  ),
);

const user = { kind: "user" } as const;
const agent = { kind: "agent" } as const;
const ada = { kind: "papero", id: PaperoId.make("papero-ada") } as const;
const bob = { kind: "papero", id: PaperoId.make("papero-bob") } as const;

const paths = (hits: ReadonlyArray<{ readonly path: string }>) => hits.map((hit) => hit.path);

layer("NotesService", (it) => {
  it.effect("finds words through FTS5, ignoring accents, case and word endings", () =>
    Effect.gen(function* () {
      const notes = yield* Notes.NotesService;
      yield* notes.create({ path: "Cose/Caffè.md", body: "- Perché il caffè #Bevande\n" }, user);
      yield* notes.create({ path: "Cose/Tè.md", body: "- Verde\n" }, user);

      const found = yield* notes.search({ query: "perche caff" }, user);
      assert.deepStrictEqual(paths(found.hits), ["Cose/Caffè.md"]);
      assert.include(found.hits[0]!.snippet, "[Perché]");
      assert.deepStrictEqual(found.hits[0]!.tags, ["bevande"]);
      const byTag = yield* notes.search({ tag: "bevande" }, user);
      assert.deepStrictEqual(paths(byTag.hits), ["Cose/Caffè.md"]);
      // FTS5 syntax in user text is searched as words, not run as a query.
      assert.deepStrictEqual((yield* notes.search({ query: 'NEAR(" OR *' }, user)).hits, []);
    }),
  );

  it.effect("shows each reader only the notes it may see", () =>
    Effect.gen(function* () {
      const notes = yield* Notes.NotesService;
      yield* notes.create({ path: "Vis/Tutti.md", body: "- segreto tutti" }, user);
      yield* notes.create(
        { path: "Vis/Ada.md", body: "- segreto ada", visibility: "some", visibleTo: [ada.id] },
        user,
      );
      yield* notes.create(
        { path: "Vis/Nessuno.md", body: "- segreto nessuno", visibility: "none" },
        user,
      );
      // A Papero's own memory is only its own by default.
      const memory = yield* notes.remember({ title: "Bob privato", body: "segreto bob" }, bob);
      assert.isTrue(memory.created);
      assert.deepStrictEqual(memory.note.visibleTo, [bob.id]);

      const seen = (reader: Notes.NoteReader) =>
        notes
          .search({ query: "segreto" }, reader)
          .pipe(Effect.map(({ hits }) => paths(hits).toSorted()));
      assert.deepStrictEqual(yield* seen(user), [
        "Inbox/Bob privato.md",
        "Vis/Ada.md",
        "Vis/Nessuno.md",
        "Vis/Tutti.md",
      ]);
      assert.deepStrictEqual(yield* seen(agent), [
        "Inbox/Bob privato.md",
        "Vis/Ada.md",
        "Vis/Tutti.md",
      ]);
      assert.deepStrictEqual(yield* seen(ada), ["Vis/Ada.md", "Vis/Tutti.md"]);
      assert.deepStrictEqual(yield* seen(bob), ["Inbox/Bob privato.md", "Vis/Tutti.md"]);
      assert.isUndefined(yield* notes.get("Vis/Nessuno.md", agent));
      // A hidden note can be neither read nor overwritten.
      const refused = yield* Effect.flip(notes.write("Vis/Ada.md", "- mio", bob));
      assert.include(refused.message, "cannot write");
    }),
  );

  it.effect("lists backlinks with their lines and keeps links through a rename", () =>
    Effect.gen(function* () {
      const notes = yield* Notes.NotesService;
      yield* notes.create({ path: "Persone/Marco.md", body: "- collega" }, user);
      yield* notes.create(
        { path: "Daily/2026-12-01.md", body: "# oggi\n\n- visto [[Marco]] ieri\n- altro" },
        user,
      );
      yield* notes.create(
        { path: "Cose/Segreta.md", body: "- [[marco|lui]]", visibility: "none" },
        user,
      );

      const all = yield* notes.backlinks("Persone/Marco.md", user);
      assert.deepStrictEqual(all.backlinks.map((link) => [link.path, link.lines]).toSorted(), [
        ["Cose/Segreta.md", ["[[marco|lui]]"]],
        ["Daily/2026-12-01.md", ["visto [[Marco]] ieri"]],
      ]);
      const forAgents = yield* notes.backlinks("Persone/Marco.md", agent);
      assert.deepStrictEqual(paths(forAgents.backlinks), ["Daily/2026-12-01.md"]);

      yield* notes.move({ from: "Persone/Marco.md", to: "Persone/Marco Rossi.md" }, user);
      const daily = yield* notes.get("Daily/2026-12-01.md", user);
      assert.include(daily!.body, "[[Marco Rossi]]");
      const secret = yield* notes.get("Cose/Segreta.md", user);
      assert.strictEqual(secret!.body, "- [[Marco Rossi|lui]]");
      const moved = yield* notes.backlinks("Persone/Marco Rossi.md", user);
      assert.strictEqual(moved.backlinks.length, 2);
      assert.isUndefined(yield* notes.get("Persone/Marco.md", user));
    }),
  );

  it.effect("remembers a link once and puts it in today's daily page", () =>
    Effect.gen(function* () {
      const notes = yield* Notes.NotesService;
      const input = { title: "Effect docs", url: "https://effect.website/docs", tags: ["Dev"] };
      const first = yield* notes.remember(input, agent);
      const again = yield* notes.remember({ ...input, title: "Altro titolo" }, agent);
      assert.isTrue(first.created);
      assert.isFalse(again.created);
      assert.strictEqual(again.note.path, "Inbox/Effect docs.md");
      assert.deepStrictEqual(first.note.tags, ["dev"]);
      assert.strictEqual(first.note.image, THUMB);
      const backlinks = yield* notes.backlinks("Inbox/Effect docs.md", user);
      assert.match(backlinks.backlinks[0]!.path, /^Daily\/\d{4}-\d{2}-\d{2}\.md$/);
    }),
  );

  it.effect(
    "reads the supertag and thumbnail from the frontmatter, as Alek Notes writes them",
    () =>
      Effect.gen(function* () {
        const notes = yield* Notes.NotesService;
        const body = "---\ntipo: Persona\nimage: https://x.com/a.png\n---\n- Ciao\n";
        yield* notes.create({ path: "Persone/Anna.md", body }, user);
        yield* notes.create(
          { path: "Cose/Bad.md", body: "---\nimage: javascript:alert(1)\n---\n" },
          user,
        );

        const { hits: list } = yield* notes.search({}, user);
        const anna = list.find((n) => n.path === "Persone/Anna.md");
        assert.strictEqual(anna?.type, "Persona");
        assert.strictEqual(anna?.image, "https://x.com/a.png");
        assert.isUndefined(list.find((n) => n.path === "Cose/Bad.md")?.image);
      }),
  );
});
