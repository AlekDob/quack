// Quack: Paperi (bots). A Papero is a named agent with a role, a duck face, a memory and one
// permanent chat thread. Model and modes live on that thread, so the chat's own picker edits them.
import * as Schema from "effect/Schema";

import { IsoDateTime, ProjectId, ThreadId, TrimmedNonEmptyString } from "../baseSchemas.ts";
import { ModelSelection } from "../modelSelection.ts";
import { ProviderInteractionMode, RuntimeMode } from "../providerPolicy.ts";

export const PaperoId = TrimmedNonEmptyString.pipe(Schema.brand("PaperoId"));
export type PaperoId = typeof PaperoId.Type;

// Keep in step with apps/web/src/duck/ducks/*.webp; the order picks a duck for a Papero that never chose one.
export const PAPERO_DUCK_IDS = [
  ...Array.from({ length: 35 }, (_, index) => `duck${index + 1}`),
  "jack",
  "astro",
] as const;
// Astro is picked on purpose, never drawn: keeping it out of the hash pool leaves every existing default duck unchanged.
const DEFAULT_DUCK_POOL = PAPERO_DUCK_IDS.filter((duck) => duck !== "astro");
export const PaperoDuckId = Schema.String.check(
  Schema.makeFilter((duck: string) => PAPERO_DUCK_IDS.includes(duck) || "Expected a Quack duck id"),
);

/** The duck of a Papero that never picked one: an FNV-1a hash of its id. */
export const defaultPaperoDuck = (id: string): string => {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return DEFAULT_DUCK_POOL[hash % DEFAULT_DUCK_POOL.length]!;
};

export const Papero = Schema.Struct({
  id: PaperoId,
  name: TrimmedNonEmptyString,
  instructions: Schema.String,
  /** Null draws `defaultPaperoDuck(id)`. */
  duck: Schema.NullOr(PaperoDuckId),
  projectId: ProjectId,
  /** The permanent chat: every conversation with this Papero happens here. */
  threadId: ThreadId,
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type Papero = typeof Papero.Type;

const name = TrimmedNonEmptyString.check(Schema.isMaxLength(80));
const instructions = Schema.String.check(Schema.isMaxLength(20_000));

export const PaperoCreateInput = Schema.Struct({
  name,
  instructions,
  duck: Schema.optional(Schema.NullOr(PaperoDuckId)),
  /** Omitted: the No project space, like a chat without a project. */
  projectId: Schema.optional(ProjectId),
  modelSelection: ModelSelection,
  runtimeMode: RuntimeMode,
  interactionMode: Schema.optional(ProviderInteractionMode),
});
export type PaperoCreateInput = typeof PaperoCreateInput.Type;

/** The project stays: the permanent chat lives in it. Model and modes change on the chat. */
export const PaperoUpdateInput = Schema.Struct({
  id: PaperoId,
  name: Schema.optional(name),
  instructions: Schema.optional(instructions),
  duck: Schema.optional(Schema.NullOr(PaperoDuckId)),
});
export type PaperoUpdateInput = typeof PaperoUpdateInput.Type;

export const PaperoMemoryOwner = Schema.Literals(["user", "bot"]);
export type PaperoMemoryOwner = typeof PaperoMemoryOwner.Type;

export const PAPERO_MEMORY_LIMIT = 200;
const memoryKey = TrimmedNonEmptyString.check(Schema.isMaxLength(200));
const memoryText = TrimmedNonEmptyString.check(Schema.isMaxLength(2000));

export const PaperoMemory = Schema.Struct({
  /** A stable slug: writing the same id again replaces the fact. */
  id: memoryKey,
  text: memoryText,
  /** Who wrote the current text. The Papero cannot change or forget the user's entries. */
  owner: PaperoMemoryOwner,
  updatedAt: IsoDateTime,
});
export type PaperoMemory = typeof PaperoMemory.Type;

export const PaperoMemoryWriteInput = Schema.Struct({
  paperoId: PaperoId,
  id: memoryKey,
  text: memoryText,
});
export type PaperoMemoryWriteInput = typeof PaperoMemoryWriteInput.Type;

export const PaperoMemoryForgetInput = Schema.Struct({ paperoId: PaperoId, id: memoryKey });
export type PaperoMemoryForgetInput = typeof PaperoMemoryForgetInput.Type;

export const PaperoRef = Schema.Struct({ id: PaperoId });

export const PaperoListResult = Schema.Struct({ paperi: Schema.Array(Papero) });
export type PaperoListResult = typeof PaperoListResult.Type;

export const PaperoMemoryResult = Schema.Struct({ entries: Schema.Array(PaperoMemory) });
export type PaperoMemoryResult = typeof PaperoMemoryResult.Type;

/** The size limit of the memory a turn shows the model, in characters of its JSON. */
const PAPERO_MEMORY_CONTEXT_BUDGET = 12_000;

// JSON never needs a raw "<", so escaping it keeps memory text from closing the block's tag.
export const paperoMemoryJson = (value: unknown) =>
  JSON.stringify(value).replaceAll("<", "\\u003c");

const memoryRank = (entry: PaperoMemory) => (entry.owner === "user" ? 0 : 1);

/**
 * The memories a turn sees: the user's, then the Papero's, each newest first, as many as fit the
 * budget. An entry too large to fit is skipped, not the end of the selection.
 */
export function paperoMemoryContext(memories: ReadonlyArray<PaperoMemory>) {
  const entries = [...memories].sort(
    (a, b) =>
      memoryRank(a) - memoryRank(b) ||
      (a.updatedAt === b.updatedAt ? (a.id < b.id ? -1 : 1) : a.updatedAt < b.updatedAt ? 1 : -1),
  );
  const selected: Array<PaperoMemory> = [];
  // The opening bracket, then each entry with the comma or closing bracket after it.
  let size = 1;
  for (const entry of entries) {
    const added = paperoMemoryJson(entry).length + 1;
    if (size + added > PAPERO_MEMORY_CONTEXT_BUDGET) continue;
    size += added;
    selected.push(entry);
  }
  return { entries, selected };
}
