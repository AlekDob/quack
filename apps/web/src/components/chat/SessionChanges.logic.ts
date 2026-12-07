import { repositoryFilePath } from "@t3tools/client-runtime/state/thread-repositories";

import type { TurnDiffSummary } from "../../types";

export interface SessionChanges {
  readonly fileCount: number;
  readonly additions: number;
  readonly deletions: number;
  /** Markdown files the session touched, from the thread's folder, sorted. */
  readonly markdownPaths: ReadonlyArray<string>;
}

// shortcut: +/− are per-turn sums, not the net diff; the Diff panel's whole-session view has the exact patch.
export function summarizeSessionChanges(summaries: ReadonlyArray<TurnDiffSummary>): SessionChanges {
  const paths = new Set<string>();
  const markdownPaths: string[] = [];
  let additions = 0;
  let deletions = 0;
  for (const summary of summaries) {
    const lists = [
      { prefix: "", key: "", files: summary.files },
      ...(summary.repositories ?? []).map((repository) => ({
        // Without a path from the thread's folder the file pane cannot open the file.
        prefix: repository.relativePath ?? null,
        key: repository.repositoryPath,
        files: repository.files,
      })),
    ];
    for (const { prefix, key, files } of lists) {
      for (const file of files) {
        const path = repositoryFilePath(prefix ?? "", file.path);
        const id = `${key}\0${path}`;
        if (!paths.has(id) && prefix !== null && /\.mdx?$/i.test(path)) markdownPaths.push(path);
        paths.add(id);
        additions += file.additions;
        deletions += file.deletions;
      }
    }
  }
  return { fileCount: paths.size, additions, deletions, markdownPaths: markdownPaths.toSorted() };
}
