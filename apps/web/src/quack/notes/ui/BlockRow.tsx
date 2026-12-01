// Adapted from Alek Notes, src/components/BlockRow.tsx
import { parseTaskBlock, splitTaskMarker, withoutTaskMarker } from "@t3tools/shared/quackNotes";
import { useGT } from "gt-react";
import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";

import { useLinkClick, useOpenNote } from "../hooks/useLinkClick.ts";
import type { Block } from "../lib/blocks.ts";
import { linkOnlyTarget, renderInline } from "../lib/markdown.ts";
import { blockType, dotProps, nodeStyle, setBlockType } from "../lib/nodeType.ts";
import { blockLabel, nodeId } from "../lib/spatial.ts";
import { noteOwner } from "../lib/visibility.ts";
import { BlockInput } from "./BlockInput.tsx";
import { MarkdownPreview } from "./MarkdownPreview.tsx";
import { NodePicker } from "./NodePicker.tsx";
import { useNotes } from "./NotesContext.ts";
import { SavedByBadge } from "./PaperoBadges.tsx";
import { TaskFields } from "./TaskFields.tsx";

interface Props {
  readonly block: Block;
  /** Every block of the note, for the #tag popup. */
  readonly blocks: readonly Block[];
  readonly title?: string | undefined;
  /** Sibling-index address (null for raw markdown): the block's place in the URL and the DOM. */
  readonly address: string | null;
  /** Zoomed block shown as the page title. */
  readonly root: boolean;
  /** Visual nesting level, relative to the zoomed block. */
  readonly indent: number;
  /** Caret position when this block is being edited, otherwise null. */
  readonly focus: number | null;
  readonly parent: "open" | "closed" | null;
  readonly onFocus: (caret: number) => void;
  readonly onBlur: () => void;
  readonly onText: (text: string) => void;
  readonly onKey: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  readonly onToggle: () => void;
  readonly onZoom: (source: Element | null) => void;
}

const TASK_RE = /^\[( |x|X)\]\s/;

export function BlockRow(props: Props) {
  const { block } = props;
  if (block.kind === "raw") return <RawBlock {...props} />;
  const task = TASK_RE.exec(block.text);
  const linked = parseTaskBlock(block.text);
  // A #task block is a planner task: a checkbox in the Task colour instead of the bullet.
  const typed = linked?.tagged === true;
  // The open block is the title: no bullet, you are already "inside".
  // --indent draws the parents' guide lines and places the active block's elbow (notes.css).
  const node = props.root
    ? { "data-n": "blk block-root node-title", "data-node": "title" }
    : {
        "data-n": `blk${props.indent > 0 ? " nested" : ""}`,
        "data-node": props.address ? nodeId.block(props.address) : undefined,
        style: { paddingLeft: props.indent * 22, "--indent": props.indent } as CSSProperties,
      };
  return (
    <div {...node}>
      {props.root ? (
        <NodePicker
          type={blockType(block.text)}
          target="block"
          onType={(type) => props.onText(setBlockType(block.text, type))}
        />
      ) : (
        <BlockHandles {...props} bullet={!typed} />
      )}
      {(task || typed) && (
        <TaskCheckbox
          text={block.text}
          done={task !== null && task[1] !== " "}
          typed={typed}
          onText={props.onText}
        />
      )}
      {typed && linked.id !== null ? (
        <div data-n="task-body">
          <BlockText {...props} task={task} />
          <TaskFields id={linked.id} />
        </div>
      ) : (
        <BlockText {...props} task={task} />
      )}
      {!props.root && <LinkOwner text={block.text} />}
    </div>
  );
}

function BlockText(props: Props & { readonly task: RegExpExecArray | null }) {
  const { block, task } = props;
  if (props.focus !== null) {
    // The task marker sits at the end: hiding it leaves every caret offset as it is.
    const [text, marker] = splitTaskMarker(block.text);
    return (
      <BlockInput
        block={marker ? { ...block, text } : block}
        blocks={props.blocks}
        focus={props.focus}
        onText={marker ? (next) => props.onText(next + marker) : props.onText}
        onKey={props.onKey}
        onBlur={props.onBlur}
      />
    );
  }
  return (
    <InlineText
      text={withoutTaskMarker(task ? block.text.replace(TASK_RE, "") : block.text)}
      done={task !== null && task[1] !== " "}
      onEdit={() => props.onFocus(block.text.length)}
    />
  );
}

/** `[ ]`/`[x]` in the block text; a #task block without one gets it on the first tick. */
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
    <label data-n="task-hit">
      <input
        type="checkbox"
        data-n="task"
        checked={props.done}
        style={props.typed ? { color: nodeStyle("Task").color } : undefined}
        aria-label={gt("Done", { $context: "a to-do checkbox in a note" })}
        onChange={(event) => toggle(event.target.checked)}
      />
    </label>
  );
}

/** Chevron (collapse, pointer only) + bullet (zoom into the block, like Logseq). */
function BlockHandles({
  block,
  parent,
  onToggle,
  onZoom,
  bullet,
}: Props & { readonly bullet: boolean }) {
  const gt = useGT();
  const { vault } = useNotes();
  const open = useOpenNote();
  // The bullet is the node: shape and colour from the block's #type. A block made only of a
  // [[link]] (like the agents' memories in the journal) has the linked note as its bullet.
  const link = linkOnlyTarget(block.text, vault);
  const style = nodeStyle(link ? (link.note?.supertag ?? null) : blockType(block.text));
  const kind = style.label === null ? "" : ` (${style.label})`;
  return (
    <>
      {parent && (
        <button
          type="button"
          data-n={`chevron${parent === "closed" ? " closed" : ""}`}
          aria-expanded={parent === "open"}
          aria-label={parent === "closed" ? gt("Expand") : gt("Collapse")}
          onClick={onToggle}
        />
      )}
      {bullet && (
        <button
          type="button"
          data-n={`bullet${parent === "closed" ? " closed" : ""}${link ? " link-only" : ""}`}
          {...dotProps(style)}
          aria-label={
            link
              ? gt("Open note{kind}: {title}", { kind, title: link.title })
              : gt("Open block{kind}: {label}", {
                  kind,
                  label: blockLabel(block.text) || gt("Empty block"),
                })
          }
          onClick={(event) =>
            link
              ? open(link.to, event.currentTarget, event)
              : onZoom(
                  event.currentTarget.parentElement?.querySelector(
                    '[data-n~="block-text"], [data-n~="block-input"]',
                  ) ?? null,
                )
          }
        />
      )}
    </>
  );
}

/** In the journal, a memory link saved by a Papero says which one, at the end of the row. */
function LinkOwner({ text }: { readonly text: string }) {
  const { vault, paperi } = useNotes();
  const note = linkOnlyTarget(text, vault)?.note;
  const owner = note ? noteOwner(note.path, paperi) : null;
  return owner ? <SavedByBadge papero={owner} /> : null;
}

function InlineText({
  text,
  done,
  onEdit,
}: {
  readonly text: string;
  readonly done: boolean;
  readonly onEdit: () => void;
}) {
  const { vault } = useNotes();
  const onLink = useLinkClick();
  return (
    <div
      data-n={`block-text${done ? " done" : ""}${text.trim() ? "" : " empty"}`}
      tabIndex={0}
      onClick={(event) => {
        onLink(event);
        if (!event.isDefaultPrevented()) onEdit();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") onEdit();
      }}
      // Safe: renderInline escapes raw HTML and unsafe hrefs.
      dangerouslySetInnerHTML={{ __html: renderInline(text, vault) }}
    />
  );
}

const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Headings, paragraphs and code: a preview, click to edit the markdown as it is.
function RawBlock({ block, title, focus, onFocus, onBlur, onText }: Props) {
  const gt = useGT();
  const ref = useRef<HTMLTextAreaElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- grows the raw textarea's DOM height to its text after every render
  useLayoutEffect(() => {
    const element = ref.current;
    if (element) element.style.height = `${element.scrollHeight}px`;
  });
  if (!block.text.trim()) return null;
  if (focus !== null)
    return (
      <textarea
        ref={ref}
        autoFocus
        data-n="block-input raw"
        value={block.text}
        aria-label={gt("Markdown")}
        onChange={(event) => onText(event.target.value)}
        onBlur={onBlur}
      />
    );
  const shown = title
    ? block.text.replace(new RegExp(`^\\s*#\\s+${escapeRe(title)}[ \\t]*(\\n|$)`), "")
    : block.text;
  if (!shown.trim()) return null;
  return (
    <div
      data-n="raw-block"
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest("a")) onFocus(0);
      }}
    >
      <MarkdownPreview body={shown} />
    </div>
  );
}
