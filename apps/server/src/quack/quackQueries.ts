import { Papero, type QuackError } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as PubSub from "effect/PubSub";
import * as Schema from "effect/Schema";
import type * as SqlClient from "effect/sql/SqlClient";
import * as Stream from "effect/Stream";

const decodePaperi = Schema.decodeUnknownEffect(Schema.Array(Papero));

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

/** A read, then the same read again after every change; subscribed first so none is missed. */
export const liveRead = <A, C>(changes: PubSub.PubSub<C>, read: Effect.Effect<A, QuackError>) =>
  Stream.unwrap(
    Effect.map(PubSub.subscribe(changes), (subscription) =>
      Stream.concat(
        Stream.fromEffect(read),
        Stream.fromSubscription(subscription).pipe(Stream.mapEffect(() => read)),
      ),
    ),
  );
