/* oxlint-disable shadcn/no-unknown-classes -- Alek Notes look lives in notes*.css: outliner surfaces, rendered markdown and pseudo-element dots Tailwind cannot express. */
// Ported from Alek Notes (pages/NotePage.tsx): one sheet with the title, the blocks and the notes
// that cite it. ?b= zooms into a block: it becomes the title and its children the page.
import type { Note, NoteSummary } from "@t3tools/contracts/quack/notes";
import { useNavigate } from "@tanstack/react-router";
import { useGT, useLocale } from "gt-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { requestConfirmDialog } from "~/confirmDialog";
import { Backlinks } from "./Backlinks";
import { BlockEditor } from "./BlockEditor";
import { blockCrumbs, folderCrumbs } from "./lib/crumbs";
import { journalTitle } from "./lib/dates";
import { readProps } from "./lib/frontmatter";
import { noteType, type Supertag } from "./lib/nodeType";
import { noteSearch } from "./lib/notesSearch";
import { blockLabel, indexOfAddress, noteBlocks } from "./lib/spatial";
import { Breadcrumb, NodeDot, NoteMenu, OriginLink, Thumb } from "./NodeParts";
import { findByTitle, useNote } from "./notesData";
import { useNotesContext } from "./notesContext";
import { NotePageSkeleton } from "./Skeletons";
import { TaskControl } from "./TaskControl";
import { useNoteBody } from "./useNoteBody";
import { useZoomNav } from "./zoom";

export function NoteView(props: {
  readonly path?: string;
  readonly create?: string;
  readonly b?: string;
}) {
  const { environmentId, notes } = useNotesContext();
  const linked = props.create ? findByTitle(notes, props.create) : undefined;
  const path = props.path ?? linked?.path ?? null;
  const { note } = useNote(environmentId, path);
  if (props.create && !linked) return <NewNotePrompt title={props.create} />;
  if (note === undefined) return <NotePageSkeleton />;
  if (note === null) return <NoteMissing />;
  const summary = notes.find((n) => n.path === note.path) ?? note;
  // key: another note remounts the editor with fresh local state.
  return <NoteSheet key={note.path} note={note} summary={summary} zoom={props.b} />;
}

function NoteMissing() {
  const gt = useGT();
  return (
    <div>
      <h1 className="page-title">{gt`Note not found`}</h1>
      <p className="page-sub">{gt`This path is not in the vault.`}</p>
    </div>
  );
}

function NoteSheet(props: {
  readonly note: Note;
  readonly summary: NoteSummary;
  readonly zoom?: string | undefined;
}) {
  const { note } = props;
  const gt = useGT();
  const locale = useLocale();
  const [markdown, setMarkdown] = useState(false);
  const [rev, setRev] = useState(0);
  const { body, content, status, autosave, update, updateContent } = useNoteBody(note.path, note);
  const place = useNotePlace(note, body, props.zoom, noteType(props.summary));
  const zoomNav = useZoomNav();
  const { embed } = useNotesContext();
  const actions = useSheetActions(note, autosave);
  // A daily page: the date is the title and is not renamed (Daily/YYYY-MM-DD names it).
  const journal = journalTitle(note.path, locale);
  return (
    <article className="note" data-page-label={place.label}>
      <div className="note-sheet">
        <OriginLink />
        <Breadcrumb items={place.crumbs} />
        {place.missing ? (
          <p className="page-sub">{gt`This block no longer exists: here is the whole note.`}</p>
        ) : null}
        {!place.zoomed ? (
          <header className="note-head">
            <span className="root-dot">
              <NodeDot type={noteType(props.summary)} />
            </span>
            {journal ? (
              <h1 className="note-title journal-title node-title" data-node="title">
                {journal}
              </h1>
            ) : (
              <input
                className="note-title node-title"
                data-node="title"
                defaultValue={note.title}
                aria-label={gt`Title`}
                onBlur={(e) => actions.rename(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
              />
            )}
            <NoteMenu
              markdown={markdown}
              onMode={() => {
                setMarkdown(!markdown);
                setRev(rev + 1);
              }}
              onDelete={actions.remove}
            />
          </header>
        ) : null}
        {!place.zoomed ? <p className="note-meta status">{status || actions.error}</p> : null}
        {!place.zoomed && props.summary.image ? (
          <NoteCover image={props.summary.image} url={readProps(body).url} />
        ) : null}
        {!place.zoomed ? <TaskControl body={body} onChange={update} /> : null}
        {markdown && !place.zoomed ? (
          <textarea
            className="editor"
            value={body}
            onChange={(e) => update(e.target.value)}
            aria-label={gt`Markdown editor`}
            spellCheck={false}
          />
        ) : (
          <BlockEditor
            key={rev}
            content={content}
            title={note.title}
            zoom={place.zoomed ? place.address : undefined}
            onZoom={(address, source) =>
              zoomNav(noteSearch(note.path, address, embed), { dir: "in", source })
            }
            onChange={updateContent}
          />
        )}
        {!place.zoomed ? <Backlinks note={props.summary} /> : null}
      </div>
    </article>
  );
}

/** The site's preview image under the title; a click opens the site. */
function NoteCover({ image, url }: { readonly image: string; readonly url: string | undefined }) {
  const cover = <Thumb key={image} src={image} className="note-cover" />;
  if (!url || !/^https?:\/\//i.test(url)) return <div className="note-cover-link">{cover}</div>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="note-cover-link">
      {cover}
    </a>
  );
}

/** Rename and delete: both save first, then leave the old path. */
function useSheetActions(note: Note, autosave: { flush: () => Promise<void>; cancel: () => void }) {
  const gt = useGT();
  const navigate = useNavigate();
  const { actions, embed } = useNotesContext();
  const [error, setError] = useState("");
  async function rename(title: string) {
    const clean = title.trim().replace(/[/\\]/g, "-");
    if (!clean || clean === note.title) return;
    await autosave.flush();
    const dir = note.path.includes("/") ? note.path.slice(0, note.path.lastIndexOf("/") + 1) : "";
    const moved = await actions.move(note.path, `${dir}${clean}.md`);
    if (!moved) return setError(gt`Rename failed.`);
    void navigate({
      to: "/notes",
      search: noteSearch(moved.path, undefined, embed),
      replace: true,
    });
  }
  async function remove() {
    const message = gt`Delete “${{ title: note.title }}”?`;
    const asked = requestConfirmDialog(message, { variant: "destructive" });
    if (!(await (asked ?? Promise.resolve(window.confirm(message))))) return;
    autosave.cancel();
    if (await actions.remove(note.path)) {
      void navigate({ to: "/notes", search: embed ? { embed: true } : {} });
    }
  }
  return { rename: (title: string) => void rename(title), remove: () => void remove(), error };
}

/** Where the node is: the whole note or an open block (?b=), with its real path above it. */
function useNotePlace(
  note: Note,
  body: string,
  address: string | undefined,
  type: Supertag | null,
) {
  const gt = useGT();
  const { embed } = useNotesContext();
  const blocks = noteBlocks(body);
  const root = address ? indexOfAddress(blocks, address) : -1;
  const zoomed = root >= 0;
  const emptyLabel = gt`Empty block`;
  return {
    address,
    zoomed,
    missing: !!address && !zoomed,
    label: zoomed ? blockLabel(blocks[root]?.text ?? "", emptyLabel) : note.title,
    crumbs: zoomed
      ? blockCrumbs({
          path: note.path,
          title: note.title,
          noteType: type,
          blocks,
          root,
          embed,
          emptyLabel,
        })
      : folderCrumbs(note.path),
  };
}

/** A [[link]] to a note that does not exist yet: one tap creates it. */
function NewNotePrompt({ title }: { readonly title: string }) {
  const gt = useGT();
  const navigate = useNavigate();
  const { actions, embed } = useNotesContext();
  async function create() {
    const path = `${title.replace(/[/\\:*?"<>|]/g, "-").trim()}.md`;
    const note = await actions.create(path, `# ${title}\n\n- \n`);
    if (note)
      void navigate({
        to: "/notes",
        search: noteSearch(note.path, undefined, embed),
        replace: true,
      });
  }
  return (
    <div>
      <h1 className="page-title">{title}</h1>
      <p className="page-sub">{gt`This note does not exist yet.`}</p>
      <Button onClick={() => void create()}>{gt`Create note`}</Button>
    </div>
  );
}
