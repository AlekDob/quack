// Adapted from Alek Notes, src/lib/typeColors.ts
// Type colours live in a normal vault note (Tipi.md, frontmatter "tool: #0284c7"), so they travel
// with the vault and Obsidian can edit them.
import type { CSSProperties } from "react";

import { parseFrontmatter, setProp } from "./frontmatter.ts";
import { TYPE_PRIORITY, type Supertag } from "./records.ts";

export const TYPES_PATH = "Tipi.md";

const TYPES_BODY =
  "# Tipi\n\nColori dei supertag: ognuno vale per tutti i nodi di quel tipo. Si cambiano dal pallino grande di una nota o di un blocco.\n";

/** Palette offered in the picker: all reach 3:1 on white, so the dot stays visible. */
export const PALETTE = [
  "#7c3aed",
  "#d97706",
  "#0284c7",
  "#059669",
  "#dc2626",
  "#db2777",
  "#0d9488",
  "#475569",
] as const;

const HEX_RE = /^#[0-9a-f]{6}$/i;

export type TypeColors = Partial<Record<Supertag, string>>;

/** Custom type colours from Tipi.md; anything that is not #rrggbb is ignored (synced data is untrusted). */
export function readTypeColors(body: string | undefined): TypeColors {
  const { props } = parseFrontmatter(body ?? "");
  const colors: TypeColors = {};
  for (const type of TYPE_PRIORITY) {
    const color = props[type.toLowerCase()];
    if (color && HEX_RE.test(color)) colors[type] = color.toLowerCase();
  }
  return colors;
}

/** The colours as CSS variables on the Notes root: every dot (React, markdown, graph) follows. */
export function typeColorVars(colors: TypeColors): CSSProperties {
  const vars: Record<string, string> = {};
  for (const type of TYPE_PRIORITY) {
    const color = colors[type];
    if (color) vars[`--type-${type.toLowerCase()}`] = color;
  }
  return vars as CSSProperties;
}

/** Tipi.md with one type's colour set (hex) or reset (null); other lines untouched. */
export const withTypeColor = (body: string | undefined, type: Supertag, color: string | null) =>
  setProp(body ?? TYPES_BODY, type.toLowerCase(), color ?? "");

/** Same topic, same colour, everywhere: picked from the palette by a hash of the name. */
export function topicColor(topic: string) {
  let hash = 0;
  for (const char of topic) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length]!;
}

export const topicStyle = (topic: string) => ({ "--topic": topicColor(topic) }) as CSSProperties;
