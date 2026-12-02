import { assert, it } from "@effect/vitest";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

import { ensureQuackTables } from "./QuackTables.ts";

it.layer(NodeSqliteClient.layer({ filename: ":memory:" }))("QuackTables", (it) => {
  it.effect("sets aside the path/body notes table of older builds and keeps its rows", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`CREATE TABLE quack_notes (path TEXT PRIMARY KEY, body TEXT NOT NULL, updated_at INTEGER NOT NULL)`;
      yield* sql`CREATE VIRTUAL TABLE quack_notes_search USING fts5(path, body)`;
      yield* sql`CREATE TRIGGER quack_notes_search_insert AFTER INSERT ON quack_notes BEGIN
        INSERT INTO quack_notes_search (path, body) VALUES (new.path, new.body);
      END`;
      yield* sql`INSERT INTO quack_notes VALUES ('Paperi/Jack/user.md', 'Mi chiamo Alek', 1)`;

      yield* ensureQuackTables();
      yield* ensureQuackTables();

      const columns = yield* sql<{
        readonly name: string;
      }>`SELECT name FROM pragma_table_info('quack_notes')`;
      assert.isTrue(columns.some((column) => column.name === "title"));
      const kept = yield* sql<{ readonly body: string }>`SELECT body FROM quack_notes_legacy`;
      assert.deepStrictEqual(kept, [{ body: "Mi chiamo Alek" }]);
    }),
  );
});
