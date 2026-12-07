/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css: outliner surfaces, rendered markdown and pseudo-element dots Tailwind cannot express. */
// Ported from Alek Notes (NodeDot, Breadcrumb, OriginLink, NoteMenu): the small pieces around a node.
import { useNavigate, useLocation, useRouter } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { ArrowLeftIcon, EllipsisIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";

import type { Crumb } from "./lib/crumbs";
import { dotProps, nodeStyle, type Supertag } from "./lib/nodeType";
import { notesHref } from "./Markdown";
import { plainClick, useZoomNav } from "./zoom";

/** The node's dot, not interactive: shape and colour from its supertag. */
export function NodeDot({ type }: { readonly type: Supertag | null }) {
  const style = nodeStyle(type);
  const a11y =
    style.shape === "dot" ? { "aria-hidden": true } : { role: "img", "aria-label": style.label };
  return <span className="node-dot" {...dotProps(style)} {...a11y} />;
}

/** A link's thumbnail (the note's `image:`); gone if the site stops serving it. */
export function Thumb({ src, className }: { readonly src: string; readonly className: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  // A site icon instead of a real preview is shown small, never stretched as a cover.
  const icon = /s2\/favicons|favicon|apple-touch-icon|\.ico(\?|$)/i.test(src);
  return (
    <img
      className={`${className}${icon ? " is-icon" : ""}`}
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  );
}

/** The real path down to the node's container; on a phone the row scrolls and starts at its end. */
export function Breadcrumb({ items }: { readonly items: readonly Crumb[] }) {
  const gt = useGT();
  const zoom = useZoomNav();
  const ref = useRef<HTMLOListElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- scrolls the crumbs' DOM row to its end each time the path changes
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth;
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- scrolls to the end each time the path changes
  }, [items]);
  function go(e: MouseEvent<HTMLAnchorElement>, crumb: Crumb) {
    if (!plainClick(e) || !crumb.search) return;
    e.preventDefault();
    const source = document.querySelector(".quack-notes .node-title");
    zoom(crumb.search, { dir: "out", source, arrive: crumb.childId });
  }
  if (items.length === 0) return null;
  return (
    <nav className="crumbs" aria-label={gt`Location`}>
      <ol ref={ref}>
        {items.map((crumb) => (
          <li key={crumb.key}>
            {crumb.search ? (
              <a href={notesHref(crumb.search)} onClick={(e) => go(e, crumb)}>
                {crumb.type !== undefined ? <NodeDot type={crumb.type} /> : null}
                {crumb.label}
              </a>
            ) : (
              <span>{crumb.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Arrived through a cross link ([[link]], backlink, search): where you came from, and the way back. */
export function OriginLink() {
  const gt = useGT();
  const from = useLocation({ select: (location) => location.state.notesFrom });
  const index = useLocation({ select: (location) => location.state.__TSR_index });
  const navigate = useNavigate();
  const router = useRouter();
  if (!from) return null;
  // One step later in the same tab: the real Back keeps the origin's scroll and highlight.
  const back = () =>
    index === from.index + 1
      ? router.history.back()
      : void navigate({ to: "/notes", search: from.search });
  return (
    <button
      type="button"
      className="origin"
      onClick={back}
      aria-label={gt`Back to ${{ label: from.label }}`}
    >
      <ArrowLeftIcon />
      <span>{gt`from ${{ label: from.label }}`}</span>
    </button>
  );
}

/** A popover closed by a tap outside or Escape. */
function useDismiss<T extends HTMLElement>(open: boolean, close: () => void) {
  const ref = useRef<T>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens to document pointer and key events while open
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

/** The note's secondary actions behind one button, so the sheet stays clean. */
export function NoteMenu(props: {
  readonly markdown: boolean;
  readonly onMode: () => void;
  readonly onDelete: () => void;
}) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  const run = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return (
    <div className="note-menu" ref={ref}>
      <button
        type="button"
        className="icon-btn"
        aria-label={gt`More actions`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <EllipsisIcon />
      </button>
      {open ? (
        <div className="popover">
          <button type="button" onClick={run(props.onMode)}>
            {props.markdown ? gt`Back to blocks` : gt`Edit as Markdown`}
          </button>
          <button type="button" className="danger" onClick={run(props.onDelete)}>
            {gt({ context: "verb, deletes the note" })`Delete`}
          </button>
        </div>
      ) : null}
    </div>
  );
}
