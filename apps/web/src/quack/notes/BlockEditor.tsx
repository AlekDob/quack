/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css: outliner surfaces, rendered markdown and pseudo-element dots Tailwind cannot express. */
// Ported from Alek Notes (BlockEditor.tsx): the Logseq-style block editor. It parses once on mount
// (the parent keys it by note), then every edit serializes the markdown back and passes it up; a
// `content` it did not pass up (the server marked a #task block) is merged into the parsed blocks.
import { useGT } from "gt-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type RefObject,
  type SetStateAction,
} from "react";

import { BlockRow } from "./BlockRow";
import {
  adoptBlocks,
  appendItem,
  hasChildren,
  hiddenIds,
  insertChild,
  joinWithPrevious,
  parseBlocks,
  serializeBlocks,
  shiftBlock,
  splitBlock,
  subtreeEnd,
  updateText,
  type Block,
  type Edit,
} from "./lib/blocks";
import { shiftCaret } from "./lib/rebase";
import { addressMap, indexOfAddress } from "./lib/spatial";

type Focus = Edit["focus"];

/** Visible slice of the outline: the whole note, or one block (root) with its subtree. */
interface View {
  readonly root: number;
  readonly lo: number;
  readonly hi: number;
  /** Depth shown flush left: the zoomed block's children cannot be outdented past it. */
  readonly base: number;
}

function viewOf(blocks: readonly Block[], zoom: string | undefined): View {
  const root = zoom ? indexOfAddress(blocks, zoom) : -1;
  const block = blocks[root];
  if (!block) return { root: -1, lo: 0, hi: blocks.length, base: 0 };
  return { root, lo: root, hi: subtreeEnd(blocks, root), base: block.depth + 1 };
}

interface Props {
  readonly content: string;
  readonly onChange: (content: string) => void;
  /** The note title: a leading "# Title" heading is hidden because the page shows it. */
  readonly title?: string;
  /** Address of the zoomed block (?b=); it becomes the page title, its children the page. */
  readonly zoom?: string | undefined;
  /** Bullet tapped: zoom into that block; `source` morphs into the next title. */
  readonly onZoom: (address: string, source: Element | null) => void;
}

export function BlockEditor({ content, onChange, title, zoom, onZoom }: Props) {
  const gt = useGT();
  const [blocks, setBlocks] = useState(() => parseBlocks(content));
  const [focus, setFocus] = useState<Focus>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const view = viewOf(blocks, zoom);
  const addresses = addressMap(blocks);
  const rootId = blocks[view.root]?.id;
  // The zoomed block stays open: folding it would leave an empty page.
  const hidden = hiddenIds(blocks, new Set([...collapsed].filter((id) => id !== rootId)));

  // The content this editor last passed up: any other `content` was rewritten by the server.
  const emittedRef = useRef(content);
  const latestRef = useRef<readonly Block[]>(blocks);
  function commit(next: Block[], nextFocus: Focus = focus) {
    latestRef.current = next;
    setBlocks(next);
    setFocus(nextFocus);
    emittedRef.current = serializeBlocks(next);
    onChange(emittedRef.current);
  }
  useServerContent({ content, emittedRef, latestRef, focusId: focus?.id, setBlocks });
  // Built on key press, not in render: `commit` writes the refs that track the server's content.
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>, i: number) =>
    blockKeys(blocks, hidden, view, commit, setFocus)(e, i);
  const focused = blocks.find((b) => b.id === focus?.id);

  // A phone keyboard has no Tab: indent and outdent come from the bar above it.
  function toolbar(action: "in" | "out" | "done") {
    const i = blocks.findIndex((b) => b.id === focus?.id);
    const active = document.activeElement as HTMLTextAreaElement | null;
    if (i < 0 || !focus) return;
    if (action === "done") return active?.blur();
    if (i === view.root) return;
    const caret = active?.selectionStart ?? focus.caret;
    commit(shiftBlock(blocks, i, action === "in" ? 1 : -1, view.base), { id: focus.id, caret });
  }
  function toggle(id: string) {
    const next = new Set(collapsed);
    if (!next.delete(id)) next.add(id);
    setCollapsed(next);
  }
  function addBlock() {
    const edit = view.root < 0 ? appendItem(blocks) : insertChild(blocks, view.root);
    commit(edit.blocks, edit.focus);
  }

  return (
    <div className="blocks">
      {blocks.slice(view.lo, view.hi).map((block, k) => {
        const i = view.lo + k;
        const address = addresses[i] ?? null;
        if (hidden.has(block.id)) return null;
        return (
          <BlockRow
            key={block.id}
            block={block}
            address={address}
            root={i === view.root}
            indent={i === view.root ? 0 : block.depth - view.base}
            title={i === 0 && view.root < 0 ? title : undefined}
            focus={focus?.id === block.id ? focus.caret : null}
            parent={hasChildren(blocks, i) ? (collapsed.has(block.id) ? "closed" : "open") : null}
            onFocus={(caret) => setFocus({ id: block.id, caret })}
            onBlur={() => setFocus((f) => (f?.id === block.id ? null : f))}
            onText={(text) => commit(updateText(blocks, block.id, text), focus)}
            onKey={(e) => onKey(e, i)}
            onToggle={() => toggle(block.id)}
            onZoom={(source) => address && onZoom(address, source)}
          />
        );
      })}
      {focused?.kind === "item" ? <BlockToolbar onAction={toolbar} /> : null}
      <button type="button" className="add-block" onClick={addBlock}>
        {gt`+ New block`}
      </button>
    </div>
  );
}

function BlockToolbar({ onAction }: { readonly onAction: (a: "in" | "out" | "done") => void }) {
  const gt = useGT();
  // preventDefault on press keeps the textarea focused, so the keyboard stays open.
  const keep = (e: { preventDefault: () => void }) => e.preventDefault();
  const items = [
    ["out", gt`Outdent`],
    ["in", gt`Indent`],
    ["done", gt({ context: "closes the keyboard" })`Done`],
  ] as const;
  return (
    <div className="block-toolbar" role="toolbar" aria-label={gt`Block tools`}>
      {items.map(([action, label]) => (
        <button
          key={action}
          type="button"
          onMouseDown={keep}
          onPointerDown={keep}
          onClick={() => onAction(action)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * Outliner keys: Enter splits, Tab and Shift+Tab nest, Backspace joins, arrows move. In a zoom
 * everything stays inside the open block: the title block never moves or joins.
 */
function blockKeys(
  blocks: readonly Block[],
  hidden: ReadonlySet<string>,
  view: View,
  commit: (blocks: Block[], focus: Focus) => void,
  setFocus: (focus: Focus) => void,
) {
  const visible = (from: number, step: 1 | -1) => {
    for (let j = from + step; j >= view.lo && j < view.hi; j += step) {
      const block = blocks[j];
      if (block?.kind === "item" && !hidden.has(block.id)) return block;
    }
    return null;
  };
  return (e: KeyboardEvent<HTMLTextAreaElement>, i: number) => {
    const el = e.currentTarget;
    const block = blocks[i];
    if (e.nativeEvent.isComposing || block?.kind !== "item") return;
    const run = (edit: Edit | null) => {
      if (!edit) return;
      e.preventDefault();
      commit(edit.blocks, edit.focus);
    };
    const move = (target: Block | null, toEnd: boolean) => {
      if (!target) return;
      e.preventDefault();
      setFocus({ id: target.id, caret: toEnd ? target.text.length : 0 });
    };
    const edit = keyEdit(e, blocks, i, view);
    if (edit !== undefined) return run(edit);
    const atStart = el.selectionStart === 0 && el.selectionEnd === 0;
    if (e.key === "ArrowUp" && atStart) move(visible(i, -1), true);
    else if (e.key === "ArrowDown" && el.selectionStart === el.value.length)
      move(visible(i, 1), false);
    else if (e.key === "Escape") el.blur();
  };
}

/** The edit a key makes, null when it makes none here, undefined when it is not an edit key. */
function keyEdit(
  e: KeyboardEvent<HTMLTextAreaElement>,
  blocks: readonly Block[],
  i: number,
  view: View,
): Edit | null | undefined {
  const el = e.currentTarget;
  const isRoot = i === view.root;
  const id = blocks[i]?.id ?? "";
  if (e.key === "Enter" && !e.shiftKey) {
    return isRoot ? insertChild(blocks, i, true) : splitBlock(blocks, i, el.selectionStart);
  }
  if (e.key === "Tab") {
    e.preventDefault();
    if (isRoot) return null;
    const next = shiftBlock([...blocks], i, e.shiftKey ? -1 : 1, view.base);
    return { blocks: next, focus: { id, caret: el.selectionStart } };
  }
  const atStart = el.selectionStart === 0 && el.selectionEnd === 0;
  if (e.key === "Backspace" && atStart && !isRoot) return joinWithPrevious(blocks, i);
  return undefined;
}

/**
 * Takes in content the server rewrote (a #task block got its marker, the planner ticked a task)
 * without remounting: blocks keep their ids, and the caret in the open block moves with its text.
 */
function useServerContent(input: {
  readonly content: string;
  readonly emittedRef: RefObject<string>;
  readonly latestRef: RefObject<readonly Block[]>;
  readonly focusId: string | undefined;
  readonly setBlocks: Dispatch<SetStateAction<Block[]>>;
}) {
  const { content, emittedRef, latestRef, focusId, setBlocks } = input;
  const caretRef = useRef<number | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- adopts the server's rewrite of this note into the parsed blocks
  useEffect(() => {
    if (content === emittedRef.current) return;
    emittedRef.current = content;
    const next = adoptBlocks(latestRef.current, content);
    const before = latestRef.current.find((block) => block.id === focusId)?.text;
    const after = next.find((block) => block.id === focusId)?.text;
    const input = document.activeElement;
    const at = input instanceof HTMLTextAreaElement ? input.selectionStart : 0;
    if (before !== undefined && after !== undefined && before !== after)
      caretRef.current = shiftCaret(before, after, at);
    latestRef.current = next;
    setBlocks(next);
  }, [content, emittedRef, latestRef, focusId, setBlocks]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- puts the caret back after React replaced the open textarea's value
  useLayoutEffect(() => {
    const input = document.activeElement;
    if (caretRef.current !== null && input instanceof HTMLTextAreaElement)
      input.setSelectionRange(caretRef.current, caretRef.current);
    caretRef.current = null;
  });
}
