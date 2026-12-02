import {
  QUACK_WS_METHODS,
  type QuackNoteMeta,
  type QuackNotesIndexEvent,
} from "@t3tools/contracts";
import type { Atom } from "effect/reactivity";
import * as Stream from "effect/Stream";

import type { EnvironmentRegistry } from "../connection/registry.ts";
import {
  createAtomCommandScheduler,
  createEnvironmentRpcCommand,
  createEnvironmentRpcSubscriptionAtomFamily,
} from "./runtime.ts";

/** The vault index after one more event: a reset replaces it, the rest are only changes. */
export function foldNotesIndex(
  index: ReadonlyMap<string, QuackNoteMeta>,
  event: QuackNotesIndexEvent,
): ReadonlyMap<string, QuackNoteMeta> {
  const next = new Map(event.reset ? [] : index);
  for (const path of event.removed) next.delete(path);
  for (const note of event.notes) next.set(note.path, note);
  return next;
}

/**
 * Quack's Paperi, tasks and calendar per environment. Lists are live subscriptions the server
 * re-sends after every change, so commands need no refresh of their own.
 */
export function createQuackEnvironmentAtoms<R, E>(
  runtime: Atom.AtomRuntime<EnvironmentRegistry | R, E>,
) {
  const scheduler = createAtomCommandScheduler();
  // Writes to one environment's planner go in order, so a quick drag then drop lands as made.
  const serialPerEnvironment = {
    mode: "serial" as const,
    key: ({ environmentId }: { readonly environmentId: string }) => environmentId,
  };
  const command = <T extends (typeof QUACK_WS_METHODS)[keyof typeof QUACK_WS_METHODS]>(
    name: string,
    tag: T,
  ) => ({
    label: `environment-data:quack:${name}`,
    tag,
    scheduler,
    concurrency: serialPerEnvironment,
  });
  return {
    paperi: createEnvironmentRpcSubscriptionAtomFamily(runtime, {
      label: "environment-data:quack:paperi",
      tag: QUACK_WS_METHODS.paperiSubscribe,
    }),
    paperoMemory: createEnvironmentRpcSubscriptionAtomFamily(runtime, {
      label: "environment-data:quack:papero-memory",
      tag: QUACK_WS_METHODS.paperiSubscribeMemory,
    }),
    tasks: createEnvironmentRpcSubscriptionAtomFamily(runtime, {
      label: "environment-data:quack:tasks",
      tag: QUACK_WS_METHODS.tasksSubscribe,
    }),
    schedule: createEnvironmentRpcSubscriptionAtomFamily(runtime, {
      label: "environment-data:quack:schedule",
      tag: QUACK_WS_METHODS.scheduleSubscribe,
    }),
    notesIndex: createEnvironmentRpcSubscriptionAtomFamily(runtime, {
      label: "environment-data:quack:notes-index",
      tag: QUACK_WS_METHODS.notesSubscribeIndex,
      transform: (stream) =>
        stream.pipe(
          Stream.scan((): ReadonlyMap<string, QuackNoteMeta> => new Map(), foldNotesIndex),
          Stream.drop(1),
        ),
    }),
    note: createEnvironmentRpcSubscriptionAtomFamily(runtime, {
      label: "environment-data:quack:note",
      tag: QUACK_WS_METHODS.notesSubscribeNote,
    }),
    writeNote: createEnvironmentRpcCommand(
      runtime,
      command("note:write", QUACK_WS_METHODS.notesWrite),
    ),
    applyNotes: createEnvironmentRpcCommand(
      runtime,
      command("notes:apply", QUACK_WS_METHODS.notesApply),
    ),
    removeNote: createEnvironmentRpcCommand(
      runtime,
      command("note:remove", QUACK_WS_METHODS.notesRemove),
    ),
    moveNote: createEnvironmentRpcCommand(
      runtime,
      command("note:move", QUACK_WS_METHODS.notesMove),
    ),
    searchNotes: createEnvironmentRpcCommand(
      runtime,
      command("notes:search", QUACK_WS_METHODS.notesSearch),
    ),
    createPapero: createEnvironmentRpcCommand(
      runtime,
      command("papero:create", QUACK_WS_METHODS.paperiCreate),
    ),
    updatePapero: createEnvironmentRpcCommand(
      runtime,
      command("papero:update", QUACK_WS_METHODS.paperiUpdate),
    ),
    removePapero: createEnvironmentRpcCommand(
      runtime,
      command("papero:remove", QUACK_WS_METHODS.paperiRemove),
    ),
    rememberForPapero: createEnvironmentRpcCommand(
      runtime,
      command("papero:remember", QUACK_WS_METHODS.paperiRemember),
    ),
    forgetForPapero: createEnvironmentRpcCommand(
      runtime,
      command("papero:forget", QUACK_WS_METHODS.paperiForget),
    ),
    createTask: createEnvironmentRpcCommand(
      runtime,
      command("task:create", QUACK_WS_METHODS.tasksCreate),
    ),
    updateTask: createEnvironmentRpcCommand(
      runtime,
      command("task:update", QUACK_WS_METHODS.tasksUpdate),
    ),
    addToSchedule: createEnvironmentRpcCommand(
      runtime,
      command("schedule:add", QUACK_WS_METHODS.scheduleAdd),
    ),
    moveInSchedule: createEnvironmentRpcCommand(
      runtime,
      command("schedule:move", QUACK_WS_METHODS.scheduleMove),
    ),
    updateScheduleEntry: createEnvironmentRpcCommand(
      runtime,
      command("schedule:update", QUACK_WS_METHODS.scheduleUpdate),
    ),
    removeFromSchedule: createEnvironmentRpcCommand(
      runtime,
      command("schedule:remove", QUACK_WS_METHODS.scheduleRemove),
    ),
  };
}

/**
 * The environment that holds a device's Paperi, tasks, calendar and notes: the one chosen in
 * Settings while it is still connected, otherwise the fallback (the device's own environment).
 */
export function resolveQuackEnvironmentId<Id extends string>(
  chosen: string | null | undefined,
  connected: ReadonlyArray<Id>,
  fallback: Id | null,
): Id | null {
  return connected.find((id) => id === chosen) ?? fallback;
}
