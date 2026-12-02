/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css: outliner surfaces, rendered markdown and pseudo-element dots Tailwind cannot express. */
/* oxlint-disable react/no-array-index-key -- tokens of one parsed text keep a fixed order. */
// Rendered markdown of blocks, previews and backlinks. [[links]] are nodes: a dot with the target's
// supertag; a click zooms into the linked note as a cross link, so it records where it came from.
import type { NoteSummary } from "@t3tools/contracts";
import { useGT } from "gt-react";
import type { CSSProperties, MouseEvent, ReactNode } from "react";

import { parseInline, parseMarkdownBlocks, type Inline, type MdBlock } from "./lib/markdown";
import { mentionHref, parseMentionHref } from "./lib/mentions";
import { asSupertag, dotProps, nodeStyle } from "./lib/nodeType";
import { noteSearch, type NotesSearch } from "./lib/notesSearch";
import { findByTitle } from "./notesData";
import { useNotesContext } from "./notesContext";
import { useOpenMention } from "./useMentions";
import { pageLabel, plainClick, useZoomNav } from "./zoom";

/** Plain URL of a Notes place, for new tabs and the anchors' href. */
export function notesHref(search: NotesSearch): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) params.set(key, String(value));
  const query = params.toString();
  return query ? `/notes?${query}` : "/notes";
}

const targetSearch = (title: string, note: NoteSummary | undefined, embed: boolean) =>
  note
    ? noteSearch(note.path, undefined, embed)
    : { create: title, ...(embed ? { embed: true as const } : {}) };

/** A steady hue per tag name, so the same tag has the same colour in every note. */
function tagColor(tag: string): string {
  let hash = 0;
  for (const char of tag.toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return `hsl(${hash} 62% 52%)`;
}

export function InlineMarkdown({ text }: { readonly text: string }) {
  const { notes, embed } = useNotesContext();
  return <>{renderInline(parseInline(text), notes, embed)}</>;
}

function renderInline(
  tokens: readonly Inline[],
  notes: ReadonlyArray<NoteSummary>,
  embed: boolean,
) {
  return tokens.map((token, i): ReactNode => {
    if (token.kind === "text") return token.text;
    if (token.kind === "break") return <br key={i} />;
    if (token.kind === "code") return <code key={i}>{token.text}</code>;
    if (token.kind === "wiki") return <WikiLink key={i} {...{ token, notes, embed }} />;
    if (token.kind === "mention") {
      return (
        <a key={i} href="#" className="node-mention" data-mention={mentionHref(token.ref)}>
          @{token.label}
        </a>
      );
    }
    if (token.kind === "tag") {
      return (
        <a
          key={i}
          href={notesHref({
            view: "search",
            q: `#${token.tag}`,
            ...(embed ? { embed: true } : {}),
          })}
          className="node-tag"
          data-tag={token.tag}
          style={{ "--tag": tagColor(token.tag) } as CSSProperties}
        >
          #{token.tag}
        </a>
      );
    }
    if (token.kind === "link") {
      return (
        <a key={i} href={token.href} target="_blank" rel="noopener noreferrer">
          {token.label}
        </a>
      );
    }
    const Tag = token.kind === "strong" ? "strong" : token.kind === "em" ? "em" : "del";
    return <Tag key={i}>{renderInline(token.children, notes, embed)}</Tag>;
  });
}

function WikiLink(props: {
  readonly token: Extract<Inline, { kind: "wiki" }>;
  readonly notes: ReadonlyArray<NoteSummary>;
  readonly embed: boolean;
}) {
  const note = findByTitle(props.notes, props.token.title);
  const style = nodeStyle(note ? asSupertag(note.tags) : null);
  return (
    <a
      href={notesHref(targetSearch(props.token.title, note, props.embed))}
      className="node-link"
      data-wiki={note?.path ?? ""}
      data-wiki-new={note ? undefined : props.token.title}
      {...dotProps(style)}
    >
      {props.token.label}
    </a>
  );
}

/**
 * Click handler for rendered markdown: [[links]] zoom into the linked note, @mentions open their
 * Papero or project, web links open in a new tab on their own; all stop the click so the block does
 * not start editing.
 */
export function useLinkClick() {
  const open = useOpenNote();
  const zoom = useZoomNav();
  const openMention = useOpenMention();
  const { notes, embed } = useNotesContext();
  return (e: MouseEvent) => {
    const anchor = (e.target as HTMLElement).closest("a");
    if (!anchor) return;
    e.stopPropagation();
    const mention = parseMentionHref(anchor.dataset.mention ?? "");
    if (mention) {
      e.preventDefault();
      // The phone shows Notes in a WebView: a chat opened there would be stuck inside it.
      if (!embed) openMention(mention);
      return;
    }
    const tag = anchor.dataset.tag;
    if (tag !== undefined) {
      e.preventDefault();
      const search = {
        view: "search" as const,
        q: `#${tag}`,
        ...(embed ? { embed: true as const } : {}),
      };
      if (!plainClick(e)) return void window.open(notesHref(search), "_blank", "noopener");
      return zoom(search, { dir: "in", source: anchor });
    }
    const path = anchor.dataset.wiki;
    if (path === undefined) return;
    e.preventDefault();
    const title = anchor.dataset.wikiNew ?? "";
    open(title, path ? notes.find((n) => n.path === path) : undefined, anchor, e);
  };
}

/** Opens a linked note as a cross link; a modified click opens it in a new tab. */
export function useOpenNote() {
  const gt = useGT();
  const zoom = useZoomNav();
  const { embed } = useNotesContext();
  return (title: string, note: NoteSummary | undefined, source: Element, e: MouseEvent) => {
    const search = targetSearch(title, note, embed);
    if (!plainClick(e)) return void window.open(notesHref(search), "_blank", "noopener");
    zoom(search, { dir: "in", source, arrive: "title", fromLabel: pageLabel(gt`previous page`) });
  };
}

/** Headings, paragraphs, code and quotes of a raw block. */
export function MarkdownPreview({ body }: { readonly body: string }) {
  const onLink = useLinkClick();
  return (
    <div className="preview" onClick={onLink}>
      {parseMarkdownBlocks(body).map((block, i) => (
        <MdBlockView key={i} block={block} />
      ))}
    </div>
  );
}

function MdBlockView({ block }: { readonly block: MdBlock }) {
  if (block.kind === "hr") return <hr />;
  if (block.kind === "code") {
    return (
      <pre>
        <code>{block.text}</code>
      </pre>
    );
  }
  const inline = <InlineMarkdown text={block.text} />;
  if (block.kind === "quote") return <blockquote>{inline}</blockquote>;
  if (block.kind === "paragraph") return <p>{inline}</p>;
  const Heading = `h${Math.min(block.level, 6)}` as "h1";
  return <Heading>{inline}</Heading>;
}
