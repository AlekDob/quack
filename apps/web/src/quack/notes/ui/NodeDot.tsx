// Adapted from Alek Notes, src/components/NodeDot.tsx
import { dotProps, nodeStyle } from "../lib/nodeType.ts";
import type { Supertag } from "../lib/records.ts";

/**
 * A node's dot, not interactive (titles, rows, backlinks): shape and colour from the supertag.
 * `decorative` when the type is already written next to it, so it is not read twice.
 */
export function NodeDot({
  type,
  decorative = false,
}: {
  readonly type: Supertag | null;
  readonly decorative?: boolean;
}) {
  const style = nodeStyle(type);
  // A neutral dot has no type to announce.
  const a11y =
    decorative || style.label === null
      ? { "aria-hidden": true }
      : { role: "img", "aria-label": style.label };
  return <span data-n="node-dot" {...dotProps(style)} {...a11y} />;
}
