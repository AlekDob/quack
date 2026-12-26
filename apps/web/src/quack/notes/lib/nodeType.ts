// Ported from Alek Notes (src/lib/nodeType.ts, records.ts). Every node (note, block, link) has a dot:
// colour and shape come from its supertag, the one map the components and notes.css read.
import type { NoteSummary } from "@t3tools/contracts/quack/notes";
import type { CSSProperties } from "react";

export const SUPERTAGS = ["Project", "Human", "Info", "Tool", "Bookmark"] as const;
export type Supertag = (typeof SUPERTAGS)[number];
export type DotShape = "dot" | "circle" | "square" | "diamond" | "ring" | "triangle";

export interface NodeStyle {
  /** The type name, for tooltips and screen readers: the type never relies on colour alone. */
  readonly label: string;
  readonly color: string;
  readonly shape: DotShape;
}

// The colour is the type's: Tipi.md in the vault can override it through --type-<name> (typeColors.ts).
const typeStyle = (label: Supertag, base: string, shape: DotShape): NodeStyle => ({
  label,
  color: `var(--type-${label.toLowerCase()}, ${base})`,
  shape,
});

const STYLES: Record<Supertag, NodeStyle> = {
  Project: typeStyle("Project", "#7c3aed", "square"),
  Human: typeStyle("Human", "#d97706", "circle"),
  Info: typeStyle("Info", "#475569", "triangle"),
  Tool: typeStyle("Tool", "#0284c7", "diamond"),
  Bookmark: typeStyle("Bookmark", "#059669", "ring"),
};

/** Alek Notes' older Italian type names, still in its notes (`tipo: Persona`, #progetto). */
export const LEGACY_TYPES: Readonly<Record<string, Supertag>> = {
  progetto: "Project",
  persona: "Human",
  riferimento: "Bookmark",
};

/** No supertag: a smaller grey-blue dot, Logseq-like. */
const NEUTRAL: NodeStyle = { label: "", color: "var(--notes-bullet)", shape: "dot" };

export const nodeStyle = (type: Supertag | null): NodeStyle => (type ? STYLES[type] : NEUTRAL);

/** Props for any element that draws a dot: shape for the CSS, colour as --dot. */
export const dotProps = (style: NodeStyle) => ({
  "data-shape": style.shape,
  style: { "--dot": style.color } as CSSProperties,
});

/** Several types on one node: the most structural wins, never the order they were written in. */
export function asSupertag(tags: ReadonlyArray<string>): Supertag | null {
  const found = new Set(
    tags.map((tag) => {
      const name = tag.replace(/^#/, "").toLowerCase();
      return LEGACY_TYPES[name]?.toLowerCase() ?? name;
    }),
  );
  return SUPERTAGS.find((type) => found.has(type.toLowerCase())) ?? null;
}

/** A note's supertag: its #tags and `tags:` list, or the `tipo:` Alek Notes writes. */
export const noteType = (note: Pick<NoteSummary, "tags" | "type"> | undefined): Supertag | null =>
  note ? asSupertag(note.type ? [...note.tags, ...note.type.split(/[\s,]+/)] : note.tags) : null;

const CODE_RE = /`[^`\n]*`/g;
// "#" at a line start or after a space: "https://x.com/#tool" and "a#b" are not tags.
export const TAG_RE = /(?:^|\s)#([\p{L}][\p{L}\d_-]*)/gu;

/** Supertag of a block from its inline #tags ("Mario #human"). */
export const blockType = (text: string): Supertag | null =>
  asSupertag([...text.replace(CODE_RE, "").matchAll(TAG_RE)].map((m) => m[1] ?? ""));
