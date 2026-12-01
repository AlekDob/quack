// Adapted from Alek Notes, src/components/BlockEditor.tsx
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

import {
  adoptBlocks,
  appendItem,
  hasChildren,
  hiddenIds,
  insertChild,
  joinWithPrevious,
  parseBlocks,
  removeEmptyBlock,
  serializeBlocks,
  shiftBlock,
  splitBlock,
  subtreeEnd,
  updateText,
  type Block,
  type Edit,
} from "../lib/blocks.ts";
import { shiftCaret } from "../lib/rebase.ts";
import { addressMap, indexOfAddress } from "../lib/spatial.ts";
import { BlockRow } from "./BlockRow.tsx";

type Focus = Edit["focus"];

/** Visible slice of the outline: the whole note, or one block (root) with its subtree. */
interface View {
  readonly root: number;
  readonly lo: number;
  readonly hi: number;
  /** Depth shown flush left: children of the zoomed block can't be outdented past it. */
  readonly base: number;
}

function viewOf(blocks: readonly Block[], zoom: string | undefined): View {
  const root = zoom ? indexOfAddress(blocks, zoom) : -1;
  if (root < 0) return { root, lo: 0, hi: blocks.length, base: 0 };
  return { root, lo: root, hi: subtreeEnd(blocks, root), base: blocks[root]!.depth + 1 };
}

interface Props {
  readonly content: string;
  readonly onChange: (content: string) => void;
  /** Note title: a leading "# Title" heading is hidden because the page already shows it. */
  readonly title?: string | undefined;
  /** Address of the zoomed block (?b=); the block becomes the page title, its children the page. */
  readonly zoom?: string | undefined;
  /** Bullet tapped: zoom into that block; `source` morphs into the next title. */
  readonly onZoom: (address: string, source: Element | null) => void;
}

/**
 * A Logseq-style block editor. It parses once on mount (the parent keys it by note), then every
 * edit serializes the markdown again and passes it up.
 */
export function BlockEditor({ content, onChange, title, zoom, onZoom }: Props) {
  const gt = useGT();
  const [blocks, setBlocks] = useState(() => parseBlocks(content));
  const [focus, setFocus] = useState<Focus>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const view = viewOf(blocks, zoom);
  const addresses = addressMap(blocks);
  const rootId = blocks[view.root]?.id;
  // The zoomed block is always open: collapsing it would leave an empty page.
  const hidden = hiddenIds(blocks, new Set([...collapsed].filter((id) => id !== rootId)));

  // Latest blocks for a removal that runs after a click, before React re-renders.
  const latest = useRef<readonly Block[]>(blocks);
  // The content this editor last passed up: a different `content` was rewritten by the server.
  const emittedRef = useRef(content);
  const emit = (next: readonly Block[]) => {
    emittedRef.current = serializeBlocks(next);
    onChange(emittedRef.current);
  };
  const commit = (next: readonly Block[], nextFocus: Focus = focus) => {
    latest.current = next;
    setBlocks([...next]);
    setFocus(nextFocus);
    emit(next);
  };
  useServerContent(content, emittedRef, latest, focus, setBlocks);
  // Leaving a block (blur, arrows) drops it when it was left empty. Idempotent: a late blur is harmless.
  const prune = (id: string) => {
    const pruned = removeEmptyBlock(latest.current, id, viewOf(latest.current, zoom));
    if (!pruned) return;
    latest.current = pruned;
    setBlocks([...pruned]);
    emit(pruned);
  };
  const afterPress = useAfterPress();
  const moveTo = (from: string, next: Focus) => {
    setFocus(next);
    prune(from);
  };
  // Built inside the handler: moveTo reads a ref, which must not happen during render.
  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>, i: number) =>
    blockKeyHandler(blocks, hidden, view, commit, moveTo)(event, i);
  const toggle = (id: string) => {
    const next = new Set(collapsed);
    if (!next.delete(id)) next.add(id);
    setCollapsed(next);
  };
  const addBlock = () => {
    const edit = view.root < 0 ? appendItem(blocks) : insertChild(blocks, view.root);
    commit(edit.blocks, edit.focus);
  };

  return (
    <div data-n="blocks" onPointerDownCapture={afterPress.onPress}>
      {blocks.slice(view.lo, view.hi).map((block, k) => {
        const i = view.lo + k;
        const address = addresses[i] ?? null;
        return hidden.has(block.id) ? null : (
          <BlockRow
            key={block.id}
            block={block}
            address={address}
            root={i === view.root}
            indent={i === view.root ? 0 : block.depth - view.base}
            title={i === 0 && view.root < 0 ? title : undefined}
            blocks={blocks}
            focus={focus?.id === block.id ? focus.caret : null}
            parent={hasChildren(blocks, i) ? (collapsed.has(block.id) ? "closed" : "open") : null}
            onFocus={(caret) => setFocus({ id: block.id, caret })}
            onBlur={() => {
              setFocus((current) => (current?.id === block.id ? null : current));
              afterPress.run(() => prune(block.id));
            }}
            onText={(text) => commit(updateText(blocks, block.id, text), focus)}
            onKey={(event) => onKey(event, i)}
            onToggle={() => toggle(block.id)}
            onZoom={(source) => {
              if (address) onZoom(address, source);
            }}
          />
        );
      })}
      <button type="button" data-n="add-block" onClick={addBlock}>
        {gt("+ New block")}
      </button>
    </div>
  );
}

// Outliner keys: Enter splits, Tab/Shift+Tab nests, Backspace joins, arrows move.
// In a zoomed view everything stays inside the open block: the title-block never moves or joins.
function blockKeyHandler(
  blocks: readonly Block[],
  hidden: ReadonlySet<string>,
  view: View,
  commit: (blocks: readonly Block[], focus: Focus) => void,
  moveTo: (from: string, focus: Focus) => void,
) {
  const visible = (from: number, step: 1 | -1) => {
    for (let j = from + step; j >= view.lo && j < view.hi; j += step) {
      const block = blocks[j]!;
      if (block.kind === "item" && !hidden.has(block.id)) return block;
    }
    return null;
  };
  return (event: KeyboardEvent<HTMLTextAreaElement>, i: number) => {
    const element = event.currentTarget;
    const atStart = element.selectionStart === 0 && element.selectionEnd === 0;
    const atEnd = element.selectionStart === element.value.length;
    const block = blocks[i]!;
    if (event.nativeEvent.isComposing || block.kind !== "item") return;
    const run = (edit: Edit | null) => {
      if (!edit) return;
      event.preventDefault();
      commit(edit.blocks, edit.focus);
    };
    const move = (target: Block | null, toEnd: boolean) => {
      if (!target) return;
      event.preventDefault();
      moveTo(block.id, { id: target.id, caret: toEnd ? target.text.length : 0 });
    };
    const isRoot = i === view.root;
    const shift = event.shiftKey ? -1 : 1;
    if (event.key === "Enter" && !event.shiftKey)
      run(isRoot ? insertChild(blocks, i, true) : splitBlock(blocks, i, element.selectionStart));
    else if (event.key === "Tab" && isRoot) event.preventDefault();
    else if (event.key === "Tab")
      run({
        blocks: shiftBlock(blocks, i, shift, view.base),
        focus: { id: block.id, caret: element.selectionStart },
      });
    else if (event.key === "Backspace" && atStart && !isRoot) run(joinWithPrevious(blocks, i));
    else if (event.key === "ArrowUp" && atStart) move(visible(i, -1), true);
    else if (event.key === "ArrowDown" && atEnd) move(visible(i, 1), false);
    else if (event.key === "Escape") element.blur();
  };
}

/**
 * Runs a removal now or, when the blur comes from a press inside the editor, after that press's
 * click: removing a row on pointerdown would shift the block being clicked away from the pointer.
 */
function useAfterPress() {
  const queued = useRef<(() => void)[] | null>(null);
  const onPress = () => {
    if (queued.current) return;
    queued.current = [];
    const stop = new AbortController();
    const end = () => {
      stop.abort();
      const runs = queued.current ?? [];
      queued.current = null;
      window.setTimeout(() => runs.forEach((run) => run()));
    };
    window.addEventListener("pointerup", end, { signal: stop.signal });
    window.addEventListener("pointercancel", end, { signal: stop.signal });
  };
  const run = (task: () => void) => {
    if (queued.current) queued.current.push(task);
    else task();
  };
  return { onPress, run };
}

/**
 * Takes in content the server rewrote (a #task block got its marker, the planner ticked a task)
 * without remounting: blocks keep their ids, and the caret in the open block shifts with its text.
 */
function useServerContent(
  content: string,
  emittedRef: RefObject<string>,
  latestRef: RefObject<readonly Block[]>,
  focus: Focus,
  setBlocks: Dispatch<SetStateAction<Block[]>>,
) {
  const caretRef = useRef<number | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- adopts the server's rewrite of this note into the parsed blocks
  useEffect(() => {
    if (content === emittedRef.current) return;
    emittedRef.current = content;
    const next = adoptBlocks(latestRef.current, content);
    const before = latestRef.current.find((block) => block.id === focus?.id)?.text;
    const after = next.find((block) => block.id === focus?.id)?.text;
    const input = document.activeElement;
    const at = input instanceof HTMLTextAreaElement ? input.selectionStart : 0;
    if (before !== undefined && after !== undefined && before !== after)
      caretRef.current = shiftCaret(before, after, at);
    latestRef.current = next;
    setBlocks(next);
  }, [content, emittedRef, latestRef, focus, setBlocks]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- puts the caret back after React replaced the open textarea's value
  useLayoutEffect(() => {
    const input = document.activeElement;
    if (caretRef.current !== null && input instanceof HTMLTextAreaElement)
      input.setSelectionRange(caretRef.current, caretRef.current);
    caretRef.current = null;
  });
}
