// A Papero's permanent chat is listed under Paperi, so the thread list leaves it out.

export function paperoThreadKey(environmentId: string, threadId: string): string {
  return `${environmentId}:${threadId}`;
}

/** Same array back when nothing is hidden, so the sidebar's memoized work stays put. */
export function withoutPaperoThreads<
  T extends { readonly environmentId: string; readonly id: string },
>(threads: ReadonlyArray<T>, hidden: ReadonlySet<string>): ReadonlyArray<T> {
  if (hidden.size === 0) return threads;
  return threads.filter((thread) => !hidden.has(paperoThreadKey(thread.environmentId, thread.id)));
}
