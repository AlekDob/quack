// Adapted from Alek Notes, src/components/MarkdownPreview.tsx
import { useLinkClick } from "../hooks/useLinkClick.ts";
import { renderMarkdown } from "../lib/markdown.ts";
import { useNotes } from "./NotesContext.ts";

export function MarkdownPreview({ body }: { readonly body: string }) {
  const { vault } = useNotes();
  const onClick = useLinkClick();
  // Safe: renderMarkdown escapes raw HTML and unsafe hrefs (see lib/markdown.ts).
  return (
    <div
      data-n="preview"
      dangerouslySetInnerHTML={{ __html: renderMarkdown(body, vault) }}
      onClick={onClick}
    />
  );
}
