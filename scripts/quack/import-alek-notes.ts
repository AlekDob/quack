#!/usr/bin/env node
// @effect-diagnostics nodeBuiltinImport:off globalFetch:off globalDate:off globalConsole:off - a one-off CLI run by hand.
// Copies Alek Notes (Neon `notes`) into Quack Notes, skipping paths already there. Usage:
// DATABASE_URL=postgres://... node scripts/quack/import-alek-notes.ts --db <statev2.sqlite> [--write]
// The server must have run once (tables exist); restart it after --write so clients reload.
import * as NodeCrypto from "node:crypto";
import * as NodeSqlite from "node:sqlite";

import {
  noteLinks,
  noteTags,
  noteTitleFromPath,
  isValidNotePath,
} from "@t3tools/contracts/quack/notes";

interface NeonNote {
  readonly path: string;
  readonly body: string;
  readonly updated_at: string;
}

const argValue = (name: string) => {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
};

/** Neon's HTTP SQL endpoint (what @neondatabase/serverless calls), so no driver is needed. */
async function readNeonNotes(connection: string): Promise<ReadonlyArray<NeonNote>> {
  const response = await fetch(`https://${new URL(connection).hostname}/sql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Neon-Connection-String": connection },
    body: JSON.stringify({ query: "select path, body, updated_at from notes", params: [] }),
  });
  if (!response.ok) throw new Error(`Neon answered ${response.status}: ${await response.text()}`);
  const { rows } = (await response.json()) as { readonly rows: ReadonlyArray<NeonNote> };
  return rows;
}

function insertNote(db: NodeSqlite.DatabaseSync, note: NeonNote) {
  const id = NodeCrypto.randomUUID();
  const at = new Date(Number(note.updated_at)).toISOString();
  db.prepare(
    `INSERT INTO quack_notes (id, path, title, body, visibility, author, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'all', 'user', ?, ?)`,
  ).run(id, note.path, noteTitleFromPath(note.path), note.body, at, at);
  for (const target of noteLinks(note.body))
    db.prepare("INSERT INTO quack_note_links (note_id, target) VALUES (?, ?)").run(id, target);
  for (const tag of noteTags(note.body))
    db.prepare("INSERT INTO quack_note_tags (note_id, tag) VALUES (?, ?)").run(id, tag);
  db.prepare("INSERT INTO quack_notes_fts (note_id, title, body) VALUES (?, ?, ?)").run(
    id,
    noteTitleFromPath(note.path),
    note.body,
  );
}

async function main() {
  const connection = process.env.DATABASE_URL;
  const file = argValue("--db");
  if (connection === undefined || file === undefined)
    throw new Error("Set DATABASE_URL and pass --db <path to statev2.sqlite>.");
  const notes = await readNeonNotes(connection);
  const db = new NodeSqlite.DatabaseSync(file);
  const exists = db.prepare("SELECT 1 FROM quack_notes WHERE path = ?");
  const fresh = notes.filter((note) => isValidNotePath(note.path) && !exists.get(note.path));
  console.log(`Neon: ${notes.length} notes; new for Quack: ${fresh.length}.`);
  if (!process.argv.includes("--write")) return console.log("Dry run: pass --write to import.");
  db.exec("BEGIN");
  for (const note of fresh) insertNote(db, note);
  db.exec("COMMIT");
  console.log(`Imported ${fresh.length} notes.`);
}

await main();
