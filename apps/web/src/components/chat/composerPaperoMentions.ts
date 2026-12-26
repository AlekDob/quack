import type { Papero } from "@t3tools/contracts/quack/paperi";

import type { ComposerCommandItem } from "./ComposerCommandMenu";

type ComposerPaperoItem = Extract<ComposerCommandItem, { type: "papero" }>;

/** Ducks whose name has a word starting with the `@` query; none inside a Duck's own chat. */
export function matchComposerPaperoItems(input: {
  readonly paperi: ReadonlyArray<Papero>;
  readonly activeThreadId: string | null;
  readonly query: string;
  readonly description: string;
}): ComposerPaperoItem[] {
  if (input.paperi.some((papero) => papero.threadId === input.activeThreadId)) return [];
  const query = input.query.trim().toLowerCase();
  return input.paperi
    .filter(
      (papero) =>
        query === "" ||
        papero.name
          .toLowerCase()
          .split(/[^\p{L}\p{N}]+/u)
          .some((word) => word.startsWith(query)),
    )
    .map((papero) => ({
      id: `papero:${papero.id}`,
      type: "papero",
      papero,
      label: papero.name,
      description: input.description,
    }));
}
