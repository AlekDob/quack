// Adapted from Alek Notes, src/pages/NotePage.tsx
import type { QuackNote } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useGT, useLocale } from "gt-react";
import { useState } from "react";

import { Skeleton } from "~/components/ui/skeleton";
import { useNoteSource } from "../data/notesData.ts";
import { useArrival } from "../hooks/useArrival.ts";
import { useNoteBody } from "../hooks/useNoteBody.ts";
import { useZoomNav } from "../hooks/useZoomNav.ts";
import { blockCrumbs, noteCrumbs } from "../lib/crumbs.ts";
import { journalTitle } from "../lib/dates.ts";
import { setProp } from "../lib/frontmatter.ts";
import { asSupertag, SUPERTAGS, safeFileName, type Supertag } from "../lib/records.ts";
import { noteTarget, TODAY_TARGET } from "../lib/routes.ts";
import { blockLabel, indexOfAddress, noteBlocks } from "../lib/spatial.ts";
import { collectTopics, noteTopics, setTopics } from "../lib/topics.ts";
import { pendingNote, type Vault, type VaultNote } from "../lib/vault.ts";
import { Backlinks } from "../ui/Backlinks.tsx";
import { BlockEditor } from "../ui/BlockEditor.tsx";
import { Breadcrumb } from "../ui/Breadcrumb.tsx";
import { DetailsPanel } from "../ui/DetailsPanel.tsx";
import { NodePicker } from "../ui/NodePicker.tsx";
import { NoteMenu } from "../ui/NoteMenu.tsx";
import { NoteMeta } from "../ui/NoteMeta.tsx";
import { useNotes } from "../ui/NotesContext.ts";
import { OriginLink } from "../ui/OriginLink.tsx";
import { ReadersControl } from "../ui/ReadersControl.tsx";
import { TaskControl } from "../ui/TaskControl.tsx";
import { TopicBar } from "../ui/TopicBar.tsx";

export function NotePage({
  path,
  block,
}: {
  readonly path: string;
  readonly block?: string | undefined;
}) {
  const gt = useGT();
  const { environmentId, vault } = useNotes();
  const source = useNoteSource(environmentId, path);
  if (source === undefined) return <NoteSkeleton label={gt("Loading the note")} />;
  if (source === null) return <NoteNotFound />;
  const note = vault.byPath.get(path) ?? pendingNote(path, source.updatedAt);
  // key: switching note remounts the editor with fresh local state.
  return <NoteView key={path} note={note} source={source} block={block} />;
}

function NoteNotFound() {
  const gt = useGT();
  const navigate = useNavigate();
  return (
    <div>
      <h1 data-n="page-title">{gt("Note not found")}</h1>
      <p data-n="page-sub">{gt("This path is not in the vault.")}</p>
      <button
        type="button"
        data-n="btn btn-ghost"
        onClick={() => void navigate({ to: "/notes", search: TODAY_TARGET })}
      >
        {gt("Back to the journal")}
      </button>
    </div>
  );
}

/** The sheet's final shape while the body arrives: title, meta line and blocks. */
export function NoteSkeleton({ label }: { readonly label: string }) {
  return (
    <div role="status" aria-label={label}>
      <Skeleton className="mb-2 h-9 w-64" />
      <Skeleton className="mb-5 h-4 w-32" />
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="mb-1 h-7" />
      ))}
    </div>
  );
}

const isTaskType = (type: Supertag | null) => type === "Task" || type === "Routine";

// Note.folder holds only the first segment; moving needs the full directory.
const dirOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

/** Note folders + those of the supertags, sorted. */
function folderOptions(vault: Vault): string[] {
  const all = new Set<string>(Object.values(SUPERTAGS).map((type) => type.folder));
  for (const note of vault.notes) if (note.path.includes("/")) all.add(dirOf(note.path));
  return [...all].toSorted((a, b) => a.localeCompare(b, "it"));
}

function NoteView({
  note,
  source,
  block,
}: {
  readonly note: VaultNote;
  readonly source: QuackNote;
  readonly block: string | undefined;
}) {
  const gt = useGT();
  const locale = useLocale();
  const navigate = useNavigate();
  const { vault, actions } = useNotes();
  const [mode, setMode] = useState<"blocks" | "markdown">("blocks");
  const [rev, setRev] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { body, fm, status, setStatus, autosave, update, updateContent, edit } = useNoteBody(
    note.path,
    source,
  );
  const place = notePlace(note, body, block);
  const zoomNav = useZoomNav();
  useArrival(true);

  // Rename and move change the path: save first, then open the new note.
  const relocate = async (to: string) => {
    await autosave.flush();
    if (!(await actions.move(note.path, to))) return setStatus("failed");
    void navigate({ to: "/notes", search: noteTarget(to), replace: true });
  };
  const rename = (title: string) => {
    if (!title.trim() || title.trim() === note.title) return;
    const dir = dirOf(note.path);
    void relocate(`${dir ? `${dir}/` : ""}${safeFileName(title, note.title)}.md`);
  };
  const remove = async () => {
    if (!window.confirm(gt("Delete «{title}»?", { title: note.title }))) return;
    autosave.cancel();
    if (await actions.remove(note.path)) void navigate({ to: "/notes", search: TODAY_TARGET });
  };
  const switchMode = () => {
    setMode(mode === "blocks" ? "markdown" : "blocks");
    setRev(rev + 1);
  };

  // A journal page: the date is the title and is not renamed (Daily/YYYY-MM-DD identifies it).
  const journal = journalTitle(note.path, locale);
  const showHead = !place.zoomed;

  return (
    <article data-n={`note${detailsOpen ? " with-details" : ""}`} data-page-label={place.label}>
      <div data-n="note-sheet">
        <OriginLink />
        <Breadcrumb items={place.crumbs} />
        {place.missing && (
          <p data-n="page-sub">{gt("This block no longer exists: here is the whole note.")}</p>
        )}
        {showHead && (
          <header data-n="note-head">
            <NodePicker
              type={asSupertag(fm.props.tipo)}
              target="note"
              onType={(type) => edit((current) => setProp(current, "tipo", type ?? ""))}
            />
            {journal ? (
              <h1 data-n="note-title journal-title node-title" data-node="title">
                {journal}
              </h1>
            ) : (
              <input
                data-n="note-title node-title"
                data-node="title"
                defaultValue={note.title}
                aria-label={gt("Title", { $context: "a note's title" })}
                onBlur={(event) => rename(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />
            )}
            <NoteMenu
              mode={mode}
              detailsOpen={detailsOpen}
              onDetails={() => setDetailsOpen(!detailsOpen)}
              onMode={switchMode}
              onDelete={() => void remove()}
            />
          </header>
        )}
        {showHead && (
          <NoteMeta props={fm.props} status={status} onOpen={() => setDetailsOpen(!detailsOpen)} />
        )}
        {/* Topics say what the note is about; the journal does not need them. */}
        {showHead && !journal && (
          <TopicBar
            topics={noteTopics(body)}
            suggestions={collectTopics(vault.notes).map((entry) => entry.topic)}
            onChange={(topics) => edit((current) => setTopics(current, topics))}
          />
        )}
        {detailsOpen && showHead && (
          <DetailsPanel
            props={fm.props}
            onSet={(key, value) => edit((current) => setProp(current, key, value))}
            folder={dirOf(note.path)}
            folders={folderOptions(vault)}
            onMove={(folder) => {
              if (folder !== dirOf(note.path))
                void relocate(`${folder ? `${folder}/` : ""}${note.title}.md`);
            }}
            onClose={() => setDetailsOpen(false)}
          />
        )}
        {showHead && isTaskType(asSupertag(fm.props.tipo)) && (
          <TaskControl props={fm.props} onChange={edit} />
        )}
        {showHead && <ReadersControl path={note.path} body={body} onChange={edit} />}
        {mode === "blocks" || place.zoomed ? (
          <BlockEditor
            key={rev}
            content={fm.content}
            title={note.title}
            zoom={place.zoomed ? place.address : undefined}
            onZoom={(address, source) =>
              zoomNav(noteTarget(note.path, address), { dir: "in", source })
            }
            onChange={updateContent}
          />
        ) : (
          <textarea
            data-n="editor"
            value={body}
            onChange={(event) => update(event.target.value)}
            aria-label={gt("Markdown editor")}
            spellCheck={false}
          />
        )}
        {showHead && <Backlinks note={note} />}
      </div>
    </article>
  );
}

/**
 * Where the node is: the whole note or one open block (?b=address), with its real hierarchical
 * path. An address that no longer exists shows the whole note.
 */
function notePlace(note: VaultNote, body: string, address: string | undefined) {
  const blocks = noteBlocks(body);
  const root = address ? indexOfAddress(blocks, address) : -1;
  const zoomed = root >= 0;
  return {
    address,
    zoomed,
    missing: !!address && !zoomed,
    label: zoomed ? blockLabel(blocks[root]!.text) : note.title,
    crumbs: zoomed
      ? blockCrumbs(note.path, note.title, blocks, root, note.supertag)
      : noteCrumbs(note.path),
  };
}
