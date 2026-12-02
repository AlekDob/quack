/**
 * Puts what the server changed (`base` → `server`) on top of the local copy, line by line: the
 * server marks #task blocks in place, the planner ticks them and appends its tasks to the journal.
 * A changed line the local copy no longer has is skipped; the next save sends it and the server
 * rewrites it again.
 */
export function rebaseBody(base: string, server: string, local: string): string {
  if (base === server) return local;
  if (base === local) return server;
  const [from, to, out] = [base.split("\n"), server.split("\n"), local.split("\n")];
  const done = from.length === to.length ? replaceLines(from, to, out) : insertLines(from, to, out);
  return done ? out.join("\n") : local;
}

/** Same line count: every changed line is replaced where the local copy still has it. */
function replaceLines(from: string[], to: string[], out: string[]) {
  from.forEach((line, i) => {
    if (line === to[i]) return;
    const at = out[i] === line ? i : out.indexOf(line);
    if (at >= 0) out[at] = to[i]!;
  });
  return true;
}

/** Lines added at one place (a task appended to the journal): inserted after the same line. */
function insertLines(from: string[], to: string[], out: string[]) {
  let start = 0;
  while (start < from.length && from[start] === to[start]) start++;
  const added = to.length - from.length;
  if (added <= 0 || from.slice(start).join("\n") !== to.slice(start + added).join("\n"))
    return false;
  const previous = start === 0 ? -1 : out.lastIndexOf(from[start - 1]!);
  const anchor = start === 0 ? 0 : previous < 0 ? out.length : previous + 1;
  out.splice(anchor, 0, ...to.slice(start, start + added));
  return true;
}

/** Where a caret goes when the server rewrote its block: the same text, shifted with it. */
export function shiftCaret(before: string, after: string, caret: number): number {
  const at = after.indexOf(before);
  return at >= 0 ? caret + at : Math.min(caret, after.length);
}
