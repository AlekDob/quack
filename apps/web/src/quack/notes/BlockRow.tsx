/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css: outliner surfaces, rendered markdown and pseudo-element dots Tailwind cannot express. */
// Ported from Alek Notes (BlockRow.tsx): one block of the outliner. Tapping the text edits it,
// the bullet zooms into it (Logseq), the chevron folds its children on a desktop. A #task block is a
// planner task: a checkbox instead of the bullet, its fields under it, its `^t-` marker hidden.
import {
  parseTaskBlock,
  splitTaskMarker,
  withoutTaskMarker,
} from "@t3tools/shared/quackTaskBlocks";
import { useGT } from "gt-react";
import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";

import { BlockInput } from "./BlockInput";
import type { Block } from "./lib/blocks";
import { linkOnlyTitle } from "./lib/markdown";
import { blockType, dotProps, nodeStyle, noteType } from "./lib/nodeType";
import { blockLabel, nodeId } from "./lib/spatial";
import { InlineMarkdown, MarkdownPreview, useLinkClick, useOpenNote } from "./Markdown";
import { NodeDot, Thumb } from "./NodeParts";
import { findByTitle } from "./notesData";
import { useNotesContext } from "./notesContext";
import { TaskFields } from "./TaskFields";

export interface BlockRowProps {
  readonly block: Block;
  /** Leading "# Title" of the note's first raw block, hidden because the page shows it. */
  readonly title?: string | undefined;
  /** Sibling-index address (null for raw markdown): the block's place in the URL and the DOM. */
  readonly address: string | null;
  /** The zoomed block, shown as the page title. */
  readonly root: boolean;
  /** Nesting level shown, relative to the zoomed block. */
  readonly indent: number;
  /** Caret position while this block is edited, otherwise null. */
  readonly focus: number | null;
  readonly parent: "open" | "closed" | null;
  readonly onFocus: (caret: number) => void;
  readonly onBlur: () => void;
  readonly onText: (text: string) => void;
  readonly onKey: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  readonly onToggle: () => void;
  readonly onZoom: (source: Element | null) => void;
}

const TASK_RE = /^\[( |x|X)\]\s/;

export function BlockRow(props: BlockRowProps) {
  const { block } = props;
  if (block.kind === "raw") return <RawBlock {...props} />;
  const task = TASK_RE.exec(block.text);
  const linked = parseTaskBlock(block.text);
  const typed = linked?.tagged === true;
  // The open block is the title: no bullet, you are already "inside" it. --indent draws the
  // parents' guide lines and places the active block's elbow (notes.css).
  const node = props.root
    ? { className: "block block-root node-title", "data-node": "title" }
    : {
        className: `block${props.indent > 0 ? " nested" : ""}`,
        "data-node": props.address ? nodeId.block(props.address) : undefined,
        style: { paddingLeft: props.indent * 22, "--indent": props.indent } as CSSProperties,
      };
  return (
    <div {...node}>
      {props.root ? (
        <span className="root-dot">
          <NodeDot type={blockType(block.text)} />
        </span>
      ) : (
        <BlockHandles {...props} bullet={!typed} />
      )}
      {task || typed ? (
        <TaskCheckbox
          text={block.text}
          done={!!task && task[1] !== " "}
          typed={typed}
          onText={props.onText}
        />
      ) : null}
      {typed && linked.id !== null ? (
        <div className="task-body">
          <BlockText {...props} task={task} />
          <TaskFields id={linked.id} />
        </div>
      ) : (
        <BlockText {...props} task={task} />
      )}
      {props.root ? null : <LinkThumb text={block.text} />}
    </div>
  );
}

/** In the journal a link memory shows its site's thumbnail at the end of the row. */
function LinkThumb({ text }: { readonly text: string }) {
  const { notes } = useNotesContext();
  const title = linkOnlyTitle(text);
  const image = title ? findByTitle(notes, title)?.image : undefined;
  return image ? <Thumb key={image} src={image} className="link-thumb" /> : null;
}

/** The textarea while editing, else the rendered text; the task marker never shows. */
function BlockText(props: BlockRowProps & { readonly task: RegExpExecArray | null }) {
  const { block, task } = props;
  if (props.focus !== null) {
    // The marker sits at the end of the line: hiding it leaves every caret offset as it is.
    const [text, marker] = splitTaskMarker(block.text);
    if (!marker) return <BlockInput {...props} />;
    return (
      <BlockInput
        {...props}
        block={{ ...block, text }}
        onText={(next) => props.onText(next + marker)}
      />
    );
  }
  return (
    <InlineText
      text={withoutTaskMarker(task ? block.text.replace(TASK_RE, "") : block.text)}
      done={!!task && task[1] !== " "}
      onEdit={() => props.onFocus(block.text.length)}
    />
  );
}

/** `[ ]` / `[x]` in the block text; a #task block without one gets it on the first tick. */
function TaskCheckbox(props: {
  readonly text: string;
  readonly done: boolean;
  readonly typed: boolean;
  readonly onText: (text: string) => void;
}) {
  const gt = useGT();
  const toggle = (checked: boolean) => {
    const box = checked ? "[x] " : "[ ] ";
    props.onText(TASK_RE.test(props.text) ? props.text.replace(TASK_RE, box) : box + props.text);
  };
  return (
    <label className="task-hit">
      <input
        type="checkbox"
        className={`task${props.typed ? " typed" : ""}`}
        checked={props.done}
        aria-label={gt`Done`}
        onChange={(e) => toggle(e.target.checked)}
      />
    </label>
  );
}

/** Chevron (fold, desktop only) and bullet (zoom into the block); a task block has no bullet. */
function BlockHandles({
  block,
  parent,
  onToggle,
  onZoom,
  bullet,
}: BlockRowProps & { readonly bullet: boolean }) {
  const gt = useGT();
  const open = useOpenNote();
  const { notes } = useNotesContext();
  // A block made of one [[link]] (agents' memories in the journal) stands for the linked note.
  const linkTitle = linkOnlyTitle(block.text);
  const linked = linkTitle ? findByTitle(notes, linkTitle) : undefined;
  const style = nodeStyle(linkTitle ? noteType(linked) : blockType(block.text));
  const kind = style.shape === "dot" ? "" : ` (${style.label})`;
  return (
    <>
      {parent ? (
        <button
          type="button"
          className={`chevron${parent === "closed" ? " closed" : ""}`}
          aria-expanded={parent === "open"}
          aria-label={parent === "closed" ? gt`Expand` : gt`Collapse`}
          onClick={onToggle}
        />
      ) : null}
      {bullet ? (
        <button
          type="button"
          className={`bullet${parent === "closed" ? " closed" : ""}${linkTitle ? " link-only" : ""}`}
          {...dotProps(style)}
          aria-label={
            linkTitle
              ? gt`Open note${{ kind }}: ${{ title: linkTitle }}`
              : gt`Open block${{ kind }}: ${{ title: blockLabel(block.text, gt`Empty block`) }}`
          }
          onClick={(e) => {
            if (linkTitle) return open(linkTitle, linked, e.currentTarget, e);
            onZoom(
              e.currentTarget.parentElement?.querySelector(".block-text, .block-input") ?? null,
            );
          }}
        />
      ) : null}
    </>
  );
}

function InlineText(props: {
  readonly text: string;
  readonly done: boolean;
  readonly onEdit: () => void;
}) {
  const gt = useGT();
  const onLink = useLinkClick();
  const empty = !props.text.trim();
  return (
    <div
      className={`block-text${props.done ? " done" : ""}${empty ? " empty" : ""}`}
      data-placeholder={gt`Write…`}
      tabIndex={0}
      onClick={(e) => {
        onLink(e);
        if (!e.isPropagationStopped()) props.onEdit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") props.onEdit();
      }}
    >
      <InlineMarkdown text={props.text} />
    </div>
  );
}

/** Headings, paragraphs and code: a preview; a click edits the markdown as it is. */
function RawBlock({ block, title, focus, onFocus, onBlur, onText }: BlockRowProps) {
  const gt = useGT();
  const ref = useRef<HTMLTextAreaElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- grows the raw textarea to its text
  useLayoutEffect(() => {
    if (ref.current) ref.current.style.height = `${ref.current.scrollHeight}px`;
  });
  if (!block.text.trim()) return null;
  if (focus !== null) {
    return (
      <textarea
        ref={ref}
        autoFocus
        className="block-input raw"
        value={block.text}
        aria-label={gt`Markdown`}
        onChange={(e) => onText(e.target.value)}
        onBlur={onBlur}
      />
    );
  }
  const shown = title ? block.text.replace(titleLine(title), "") : block.text;
  if (!shown.trim()) return null;
  return (
    <div
      className="raw-block"
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest("a")) onFocus(0);
      }}
    >
      <MarkdownPreview body={shown} />
    </div>
  );
}

const titleLine = (title: string) =>
  new RegExp(`^\\s*#\\s+${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[ \\t]*(\\n|$)`);
