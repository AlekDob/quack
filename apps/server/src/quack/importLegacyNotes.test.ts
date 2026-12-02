import { assert, it } from "@effect/vitest";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

import { importLegacyNotes, isBlankNote, legacyNoteAgents } from "./importLegacyNotes.ts";
import { ensureQuackTables } from "./QuackTables.ts";

it("reads the agents of a legacy note from its front matter", () => {
  assert.deepStrictEqual(legacyNoteAgents("---\nagenti: [a1, b2]\nfonte: agente\n---\nTesto"), [
    "a1",
    "b2",
  ]);
  assert.deepStrictEqual(legacyNoteAgents("# Senza front matter"), []);
});

it("treats a heading with empty bullets as blank", () => {
  assert.isTrue(isBlankNote("# 2026-12-02\n\n- \n"));
  assert.isFalse(isBlankNote("# 2026-12-02\n\n- Chiamare Giancarlo\n"));
});

it.layer(NodeSqliteClient.layer({ filename: ":memory:" }))("importLegacyNotes", (it) => {
  it.effect("moves legacy notes into Brain once, over today's blank daily note", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`CREATE TABLE quack_notes (path TEXT PRIMARY KEY, body TEXT NOT NULL, updated_at INTEGER NOT NULL)`;
      yield* sql`INSERT INTO quack_notes VALUES ('Daily/2026-12-02.md', '# 2026-12-02\n\n- Siti di Giancarlo\n', 1)`;
      yield* sql`INSERT INTO quack_notes VALUES ('Paperi/Mila/login.md', '---\nagenti: [mila]\n---\nCome', 2)`;
      yield* ensureQuackTables();
      yield* sql`INSERT INTO quack_notes (id, path, title, body, visibility, author, created_at, updated_at)
        VALUES ('blank', 'Daily/2026-12-02.md', '2026-12-02', '# 2026-12-02\n\n- \n', 'all', 'user', 'x', 'x')`;

      yield* importLegacyNotes(sql);
      yield* importLegacyNotes(sql);

      const notes = yield* sql<{
        readonly path: string;
        readonly body: string;
        readonly visibility: string;
      }>`SELECT path, body, visibility FROM quack_notes ORDER BY path`;
      assert.deepStrictEqual(notes, [
        {
          path: "Daily/2026-12-02.md",
          body: "# 2026-12-02\n\n- Siti di Giancarlo\n",
          visibility: "all",
        },
        {
          path: "Paperi/Mila/login.md",
          body: "---\nagenti: [mila]\n---\nCome",
          visibility: "some",
        },
      ]);
      const agents = yield* sql<{
        readonly papero_id: string;
      }>`SELECT papero_id FROM quack_note_agents`;
      assert.deepStrictEqual(agents, [{ papero_id: "mila" }]);
    }),
  );
});
