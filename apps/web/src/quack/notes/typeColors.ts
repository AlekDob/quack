// Ported from Alek Notes (src/lib/typeColors.ts): the colour of each supertag lives in the vault
// note Tipi.md (`tool: "#0284c7"`), so it travels with the notes. Brain only reads it.
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { NoteSummary } from "@t3tools/contracts/quack/notes";
import type { CSSProperties } from "react";

import { readProps } from "./lib/frontmatter";
import { LEGACY_TYPES, SUPERTAGS } from "./lib/nodeType";
import { useNote } from "./notesData";

export const TYPES_PATH = "Tipi.md";
const HEX_RE = /^#[0-9a-f]{6}$/i;

/** --type-<name> for every colour Tipi.md sets; anything but #rrggbb is ignored (synced data). */
export function typeColorVars(body: string): CSSProperties {
  const vars: Record<string, string> = {};
  const props = Object.entries(readProps(body));
  for (const [key, value] of props) {
    const type = LEGACY_TYPES[key] ?? SUPERTAGS.find((name) => name.toLowerCase() === key);
    if (type && HEX_RE.test(value)) vars[`--type-${type.toLowerCase()}`] = value;
  }
  return vars as CSSProperties;
}

/** The type colours of the vault, as CSS variables for the Brain root; none until Tipi.md exists. */
export function useTypeColors(
  environmentId: EnvironmentId | null,
  notes: ReadonlyArray<NoteSummary> | null,
): CSSProperties | undefined {
  const exists = notes?.some((note) => note.path === TYPES_PATH) === true;
  const { note } = useNote(environmentId, exists ? TYPES_PATH : null);
  return note ? typeColorVars(note.body) : undefined;
}
