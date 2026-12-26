import { QUACK_WS_METHODS } from "@t3tools/contracts/quack/rpc";
import type { Atom } from "effect/reactivity";

import type { EnvironmentConnectionPresentation } from "../connection/presentation.ts";
import type { EnvironmentRegistry } from "../connection/registry.ts";
import {
  createAtomCommandScheduler,
  createEnvironmentRpcCommand,
  createEnvironmentRpcSubscriptionAtomFamily,
} from "./runtime.ts";

/**
 * Quack's Paperi, tasks, calendar and notes per environment. Lists are live subscriptions the server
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
    notes: createEnvironmentRpcSubscriptionAtomFamily(runtime, {
      label: "environment-data:quack:notes",
      tag: QUACK_WS_METHODS.notesSubscribe,
    }),
    note: createEnvironmentRpcSubscriptionAtomFamily(runtime, {
      label: "environment-data:quack:note",
      tag: QUACK_WS_METHODS.notesSubscribeNote,
    }),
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
    createNote: createEnvironmentRpcCommand(
      runtime,
      command("note:create", QUACK_WS_METHODS.notesCreate),
    ),
    updateNote: createEnvironmentRpcCommand(
      runtime,
      command("note:update", QUACK_WS_METHODS.notesUpdate),
    ),
    deleteNote: createEnvironmentRpcCommand(
      runtime,
      command("note:delete", QUACK_WS_METHODS.notesDelete),
    ),
    moveNote: createEnvironmentRpcCommand(
      runtime,
      command("note:move", QUACK_WS_METHODS.notesMove),
    ),
    searchNotes: createEnvironmentRpcCommand(
      runtime,
      command("note:search", QUACK_WS_METHODS.notesSearch),
    ),
    noteBacklinks: createEnvironmentRpcCommand(
      runtime,
      command("note:backlinks", QUACK_WS_METHODS.notesBacklinks),
    ),
  };
}

/**
 * The chosen environment while it is linked (even if still connecting), else the fallback.
 * Null until the choice and the linked list load, so startup never shows the fallback's data.
 */
export function resolveQuackEnvironmentId<Id extends string>(
  chosen: string | null | undefined,
  linked: ReadonlyArray<Id>,
  fallback: Id | null,
  ready = true,
): Id | null {
  if (!ready) return null;
  return linked.find((id) => id === chosen) ?? fallback;
}

/**
 * The chosen Quack server is linked but cannot serve right now: Quack pages show why and a way out
 * instead of a skeleton that never ends. A device waiting for approval is not a failure.
 */
export function isQuackServerUnreachable(connection: EnvironmentConnectionPresentation): boolean {
  if (connection.awaitingApproval) return false;
  if (connection.phase === "offline" || connection.phase === "error") return true;
  if (connection.phase === "unsupported") return true;
  return connection.phase === "reconnecting" && connection.error !== null;
}
