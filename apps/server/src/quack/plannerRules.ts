// Pure rules of Quack's tasks and calendar, adapted from Up.computer (MIT) taskRank.ts,
// scheduleQueries.ts and followTaskState.ts.
import type {
  QuackScheduleEntry,
  QuackSchedulePlacement,
  QuackTaskKind,
  QuackTaskPlacement,
  QuackTaskStatus,
} from "@t3tools/contracts/quack/planner";

const RANK_WIDTH = 16;
const RANK_STEP = 0x1_0000_0000n;
const RANK_MAX = 0xffff_ffff_ffff_ffffn;

const encodeRank = (value: bigint) => value.toString(16).padStart(RANK_WIDTH, "0");
const decodeRank = (rank: string) => BigInt(`0x${rank}`);

/**
 * `count` increasing ranks strictly between two neighbours (null: open end). An open end keeps
 * the usual step, so appending again and again does not halve the space each time. Null when the
 * gap is too small: the caller rebalances.
 */
export function ranksBetween(
  lower: string | null,
  upper: string | null,
  count: number,
): string[] | null {
  const span = BigInt(count + 1) * RANK_STEP;
  const high = upper === null ? null : decodeRank(upper);
  const low = lower !== null ? decodeRank(lower) : high === null || high <= span ? 0n : high - span;
  const top = high ?? (low + span > RANK_MAX ? RANK_MAX : low + span);
  const step = (top - low) / BigInt(count + 1);
  if (step < 1n) return null;
  return Array.from({ length: count }, (_, index) => encodeRank(low + step * BigInt(index + 1)));
}

/** Evenly spaced ranks in the middle of the space, for a rebalance. */
export function centeredRanks(count: number): string[] {
  const used = BigInt(count + 1) * RANK_STEP;
  const free = used > RANK_MAX ? 0n : (RANK_MAX - used) / 2n;
  const offset = free - (free % RANK_STEP);
  return Array.from({ length: count }, (_, index) =>
    encodeRank(offset + BigInt(index + 1) * RANK_STEP),
  );
}

/**
 * The neighbours new entries go between on a date (`dateEntries` sorted by position, without the
 * entries being moved). Without a placement a timed entry goes before the first entry that starts
 * later, any other entry last. A string is the reason the placement is invalid.
 */
export function placementNeighbours(
  dateEntries: ReadonlyArray<Pick<QuackScheduleEntry, "id" | "position" | "startTime">>,
  placement: QuackSchedulePlacement | undefined,
  startTime: string | null,
): { readonly lower: string | null; readonly upper: string | null } | string {
  const at = (index: number) => dateEntries[index]?.position ?? null;
  const last = dateEntries.length - 1;
  if (placement === undefined) {
    const later =
      startTime === null
        ? -1
        : dateEntries.findIndex((entry) => entry.startTime !== null && entry.startTime > startTime);
    return later === -1
      ? { lower: at(last), upper: null }
      : { lower: at(later - 1), upper: at(later) };
  }
  if ("at" in placement)
    return placement.at === "top"
      ? { lower: null, upper: at(0) }
      : { lower: at(last), upper: null };
  const neighbourId = "before" in placement ? placement.before : placement.after;
  const index = dateEntries.findIndex((entry) => entry.id === neighbourId);
  if (index === -1) return `Entry ${neighbourId} is not on that date.`;
  return "before" in placement
    ? { lower: at(index - 1), upper: at(index) }
    : { lower: at(index), upper: at(index + 1) };
}

/**
 * The ranks a moved task goes between (`others` sorted by rank, without the task). A string is
 * the reason the placement is invalid.
 */
export function taskNeighbours(
  others: ReadonlyArray<{ readonly id: string; readonly rank: string }>,
  placement: QuackTaskPlacement,
): { readonly lower: string | null; readonly upper: string | null } | string {
  const at = (index: number) => others[index]?.rank ?? null;
  if ("at" in placement) return { lower: null, upper: at(0) };
  const neighbourId = "before" in placement ? placement.before : placement.after;
  const index = others.findIndex((task) => task.id === neighbourId);
  if (index === -1) return `Task ${neighbourId} does not exist.`;
  return "before" in placement
    ? { lower: at(index - 1), upper: at(index) }
    : { lower: at(index), upper: at(index + 1) };
}

interface FollowedTaskState {
  readonly status: QuackTaskStatus;
  readonly kind: QuackTaskKind;
  readonly archived: boolean;
}

/**
 * How a task's entries follow its state; a routine's never do. Done: open entries up to today
 * are done, later ones removed. Reopened: today's entry done with the task (`doneAt`) opens
 * again. Archived: open entries are skipped.
 */
export function followTaskState(input: {
  readonly entries: ReadonlyArray<QuackScheduleEntry>;
  readonly from: FollowedTaskState;
  readonly to: FollowedTaskState;
  readonly today: string;
  readonly at: string;
  readonly doneAt: string | null;
}) {
  const { from, to, today, at } = input;
  const updated: QuackScheduleEntry[] = [];
  const removed: QuackScheduleEntry[] = [];
  if (from.kind === "routine" && to.kind === "routine") return { updated, removed };
  const becomesDone = from.status !== "Done" && to.status === "Done";
  const reopens = from.status === "Done" && to.status !== "Done";
  const archives = !from.archived && to.archived;
  for (const entry of input.entries) {
    if (entry.status === "open" && becomesDone) {
      if (entry.date > today) removed.push(entry);
      else updated.push({ ...entry, status: "done", updatedAt: at });
    } else if (entry.status === "open" && archives) {
      updated.push({ ...entry, status: "skipped", updatedAt: at });
    } else if (
      reopens &&
      entry.status === "done" &&
      entry.date === today &&
      entry.updatedAt === input.doneAt
    ) {
      updated.push({ ...entry, status: "open", updatedAt: at });
    }
  }
  return { updated, removed };
}

/** Days from `from` to `to`, both included; negative when `to` comes first. */
export function daysInRange(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
}
