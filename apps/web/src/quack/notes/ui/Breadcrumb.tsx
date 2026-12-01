// Adapted from Alek Notes, src/components/Breadcrumb.tsx
import { useRouter } from "@tanstack/react-router";
import { useGT } from "gt-react";
import type { MouseEvent } from "react";

import { useZoomNav } from "../hooks/useZoomNav.ts";
import type { Crumb } from "../lib/crumbs.ts";
import { targetKey } from "../lib/routes.ts";
import { plainClick } from "../lib/zoom.ts";
import { NodeDot } from "./NodeDot.tsx";

/**
 * The real hierarchy (folders › note › blocks) up to the node's container; the node itself is
 * the title right below. On narrow screens the row scrolls and starts from the end.
 */
export function Breadcrumb({ items }: { readonly items: readonly Crumb[] }) {
  const gt = useGT();
  const zoom = useZoomNav();
  const router = useRouter();
  const go = (event: MouseEvent<HTMLAnchorElement>, crumb: Crumb) => {
    if (!plainClick(event)) return;
    event.preventDefault();
    zoom(crumb.to, {
      dir: "out",
      source: document.querySelector('[data-n~="node-title"]'),
      arrive: crumb.childId,
    });
  };
  return (
    <nav data-n="crumbs" aria-label={gt("Location")}>
      <ol key={items.map((crumb) => targetKey(crumb.to)).join("|")} ref={scrollToEnd}>
        {items.map((crumb) => (
          <li key={targetKey(crumb.to)}>
            <a
              href={router.buildLocation({ to: "/notes", search: crumb.to }).href}
              onClick={(event) => go(event, crumb)}
            >
              {crumb.type !== undefined && <NodeDot type={crumb.type} />}
              {crumb.label === null
                ? gt("Vault", { $context: "the root folder of the notes" })
                : crumb.label || gt("Empty block")}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

// Narrow screens: the crumb row starts from its end, the node's closest container.
function scrollToEnd(list: HTMLOListElement | null) {
  if (list) list.scrollLeft = list.scrollWidth;
}
