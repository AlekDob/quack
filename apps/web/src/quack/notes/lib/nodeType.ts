// Adapted from Alek Notes, src/lib/nodeType.ts
// Every node (note, block, link) has a dot: colour, shape and motion come from its supertag.
// This is the only map: components, markdown links and CSS read it from here.
import type { CSSProperties } from "react";

import { asSupertag, type Supertag } from "./records.ts";

export type DotShape = "dot" | "circle" | "square" | "diamond" | "ring" | "triangle";

export interface NodeStyle {
  /** Type name: tooltip and screen reader text, so the type never relies on colour. */
  readonly label: Supertag | null;
  /** CSS colour: the type's custom colour (Tipi.md) when set, else `base`. */
  readonly color: string;
  /** Built-in colour of the type. */
  readonly base: string;
  /** Shape is the second, non-colour cue; the CSS motion depends on it. */
  readonly shape: DotShape;
}

const typeStyle = (label: Supertag, base: string, shape: DotShape): NodeStyle => ({
  label,
  base,
  shape,
  // A variable set by applyTypeColors overrides the built-in colour everywhere at once.
  color: `var(--type-${label.toLowerCase()}, ${base})`,
});

const NODE_STYLES: Readonly<Record<Supertag, NodeStyle>> = {
  Project: typeStyle("Project", "#7c3aed", "square"),
  Human: typeStyle("Human", "#d97706", "circle"),
  Info: typeStyle("Info", "#475569", "triangle"),
  Tool: typeStyle("Tool", "#0284c7", "diamond"),
  Bookmark: typeStyle("Bookmark", "#059669", "ring"),
  Task: typeStyle("Task", "#dc2626", "square"),
  Routine: typeStyle("Routine", "#0d9488", "ring"),
};

/** No supertag: a smaller grey-blue dot (Logseq-like), so it differs from Human by size too. */
const NEUTRAL_STYLE: NodeStyle = {
  label: null,
  color: "var(--n-bullet)",
  base: "#9fb3c8",
  shape: "dot",
};

export const nodeStyle = (type: Supertag | null): NodeStyle =>
  type ? NODE_STYLES[type] : NEUTRAL_STYLE;

/** Props for any element that draws a dot: shape for CSS, colour as --dot. */
export const dotProps = (style: NodeStyle) => ({
  "data-shape": style.shape,
  style: { "--dot": style.color } as CSSProperties,
});

export const CODE_RE = /`[^`\n]*`/g;
// Hashtag at line start or after a space: "https://x.com/#tool" or "a#b" are not tags.
export const TAG_RE = /(?:^|\s)#([\p{L}][\p{L}\d_-]*)/gu;

/** Supertag of a block from its inline #tags ("Mario #human"); several → TYPE_PRIORITY. */
export function blockType(text: string): Supertag | null {
  const tags = [...text.replace(CODE_RE, "").matchAll(TAG_RE)].map((match) => match[1]);
  return asSupertag(tags.join(" "));
}

/** Replace every supertag #tag of a block with `type` (or just remove them). */
export function setBlockType(text: string, type: Supertag | null): string {
  const kept = text
    .replace(TAG_RE, (match, tag: string) => (asSupertag(tag) ? "" : match))
    .trimEnd();
  return type ? `${kept}${kept ? " " : ""}#${type}` : kept;
}
