import { Papero, PaperoMemory, type PaperoId } from "@t3tools/contracts/quack/paperi";
import type { QuackError } from "@t3tools/contracts/quack/rpc";
import * as Effect from "effect/Effect";
import * as PubSub from "effect/PubSub";
import * as Schema from "effect/Schema";
import type * as SqlClient from "effect/sql/SqlClient";
import * as Stream from "effect/Stream";

const decodePaperi = Schema.decodeUnknownEffect(Schema.Array(Papero));
const decodeMemories = Schema.decodeUnknownEffect(Schema.Array(PaperoMemory));

const PAPERO_COLUMNS = `id, name, instructions, duck, project_id AS "projectId",
  thread_id AS "threadId", created_at AS "createdAt", updated_at AS "updatedAt"`;

/** Paperi matching a SQL condition, oldest first. */
export const selectPaperi = (
  sql: SqlClient.SqlClient,
  where: string,
  params: ReadonlyArray<string>,
) =>
  sql
    .unsafe(`SELECT ${PAPERO_COLUMNS} FROM quack_paperi WHERE ${where} ORDER BY created_at`, params)
    .pipe(Effect.flatMap(decodePaperi));

/** A Papero's memory, newest first. */
export const selectMemories = (sql: SqlClient.SqlClient, paperoId: PaperoId) =>
  sql`SELECT id, text, owner, updated_at AS "updatedAt" FROM quack_papero_memories
    WHERE papero_id = ${paperoId} ORDER BY updated_at DESC, id ASC`.pipe(
    Effect.flatMap(decodeMemories),
  );

/** A read, then the same read again after every change; subscribed first so none is missed. */
export const liveRead = <A>(changes: PubSub.PubSub<void>, read: Effect.Effect<A, QuackError>) =>
  Stream.unwrap(
    Effect.map(PubSub.subscribe(changes), (subscription) =>
      Stream.concat(
        Stream.fromEffect(read),
        Stream.fromSubscription(subscription).pipe(Stream.mapEffect(() => read)),
      ),
    ),
  );
