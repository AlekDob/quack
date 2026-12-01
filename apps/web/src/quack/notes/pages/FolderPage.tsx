// Adapted from Alek Notes, src/pages/FolderPage.tsx
import { useRouter } from "@tanstack/react-router";
import { useGT } from "gt-react";
import type { MouseEvent } from "react";

import { useArrival } from "../hooks/useArrival.ts";
import { useZoomNav } from "../hooks/useZoomNav.ts";
import { folderCrumbs } from "../lib/crumbs.ts";
import { folderTarget } from "../lib/routes.ts";
import { nodeId } from "../lib/spatial.ts";
import type { Vault, VaultNote } from "../lib/vault.ts";
import { plainClick } from "../lib/zoom.ts";
import { Breadcrumb } from "../ui/Breadcrumb.tsx";
import { NoteList } from "../ui/NoteList.tsx";
import { useNotes } from "../ui/NotesContext.ts";

/** A real container: the subfolders and notes of one vault folder. */
export function FolderPage({ dir }: { readonly dir: string }) {
  const gt = useGT();
  const router = useRouter();
  const { vault } = useNotes();
  const zoom = useZoomNav();
  const { subdirs, here } = listFolder(vault, dir);
  useArrival(true);
  const name = dir
    ? dir.split("/").pop()!
    : gt("Vault", { $context: "the root folder of the notes" });
  const open = (event: MouseEvent<HTMLAnchorElement>, sub: string) => {
    if (!plainClick(event)) return;
    event.preventDefault();
    zoom(folderTarget(sub), {
      dir: "in",
      source: event.currentTarget.querySelector('[data-n~="row-title"]'),
    });
  };
  return (
    <div data-n="page">
      {dir && <Breadcrumb items={folderCrumbs(dir)} />}
      {/* key: a fresh title per folder, so the zoom morphs into the new one. */}
      <h1 key={dir} data-n="page-title node-title" data-node="title">
        {name}
      </h1>
      <p data-n="page-sub">
        {subdirs.length > 0
          ? gt(
              "{folders, plural, =1 {1 folder} other {{folders} folders}} · {notes, plural, =1 {1 note} other {{notes} notes}}",
              {
                folders: subdirs.length,
                notes: here.length,
              },
            )
          : gt("{notes, plural, =1 {1 note} other {{notes} notes}}", { notes: here.length })}
      </p>
      {subdirs.length > 0 && (
        <ul data-n="rows">
          {subdirs.map((sub) => (
            <li key={sub} data-node={nodeId.dir(sub)}>
              <a
                href={router.buildLocation({ to: "/notes", search: folderTarget(sub) }).href}
                data-n="row"
                onClick={(event) => open(event, sub)}
              >
                <span data-n="row-title">{sub.split("/").pop()}/</span>
                <span data-n="row-side">
                  {vault.notes.filter((note) => note.path.startsWith(`${sub}/`)).length}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <NoteList
        hierarchy
        rows={here.map((note) => ({ note }))}
        empty={subdirs.length > 0 ? "" : gt("Empty folder.")}
      />
    </div>
  );
}

function listFolder(vault: Vault, dir: string) {
  const prefix = dir ? `${dir}/` : "";
  const subdirs = new Set<string>();
  const here: VaultNote[] = [];
  for (const note of vault.notes) {
    if (!note.path.startsWith(prefix)) continue;
    const rest = note.path.slice(prefix.length);
    if (rest.includes("/")) subdirs.add(prefix + rest.split("/")[0]);
    else here.push(note);
  }
  return {
    subdirs: [...subdirs].toSorted((a, b) => a.localeCompare(b, "it")),
    here: here.toSorted((a, b) => a.title.localeCompare(b.title, "it")),
  };
}
