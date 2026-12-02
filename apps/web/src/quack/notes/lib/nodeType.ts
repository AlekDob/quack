// Ported from Alek Notes (src/lib/nodeType.ts, records.ts). Every node (note, block, link) has a dot:
// colour and shape come from its supertag, the one map the components and notes.css read.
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

/* oxlint-disable t3code/no-untranslated-copy -- supertag names are vault syntax (#Tool), they stay as written. */
const STYLES: Record<Supertag, NodeStyle> = {
  Project: { label: "Project", color: "#7c3aed", shape: "square" },
  Human: { label: "Human", color: "#d97706", shape: "circle" },
  Info: { label: "Info", color: "#475569", shape: "triangle" },
  Tool: { label: "Tool", color: "#0284c7", shape: "diamond" },
  Bookmark: { label: "Bookmark", color: "#059669", shape: "ring" },
};
/* oxlint-enable t3code/no-untranslated-copy */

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
  const found = new Set(tags.map((tag) => tag.replace(/^#/, "").toLowerCase()));
  return SUPERTAGS.find((type) => found.has(type.toLowerCase())) ?? null;
}

const CODE_RE = /`[^`\n]*`/g;
// "#" at a line start or after a space: "https://x.com/#tool" and "a#b" are not tags.
export const TAG_RE = /(?:^|\s)#([\p{L}][\p{L}\d_-]*)/gu;

/** Supertag of a block from its inline #tags ("Mario #human"). */
export const blockType = (text: string): Supertag | null =>
  asSupertag([...text.replace(CODE_RE, "").matchAll(TAG_RE)].map((m) => m[1] ?? ""));
