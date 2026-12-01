// Quack: the vault tools of Alek Notes (api/_mcp.ts), same names, descriptions and behaviour.
import {
  OrchestratorMcpFailure,
  QuackNoteBody,
  QuackNotePath,
  TrimmedNonEmptyString,
} from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { Tool, Toolkit } from "effect/ai";

import * as McpInvocationContext from "../../mcp/McpInvocationContext.ts";
import * as ThreadManagementService from "../../orchestration-v2/ThreadManagementService.ts";
import * as Notes from "../NotesService.ts";
import * as Paperi from "../PaperiService.ts";

const shared = {
  failure: OrchestratorMcpFailure,
  failureMode: "return" as const,
  dependencies: [
    Notes.NotesService,
    Paperi.PaperiService,
    McpInvocationContext.McpInvocationContext,
    ThreadManagementService.ThreadManagementService,
  ],
};

const Supertag = Schema.Literals(["Project", "Human", "Info", "Tool", "Bookmark"]);
const Tag = Schema.String.check(
  Schema.isMaxLength(40),
  Schema.isPattern(/^#?[\p{L}\d][\p{L}\d_-]*$/u),
);

const RememberTool = Tool.make("remember", {
  ...shared,
  description:
    "Save something Alek asked you to remember (a fact, preference, decision, person, link). One memory per fact: short title, details in body. Same url = same memory. Call recall first if it may already exist.",
  parameters: Schema.Struct({
    title: TrimmedNonEmptyString.check(Schema.isMaxLength(200)).annotate({
      description: "Short title, max 200 chars",
    }),
    body: Schema.optional(
      Schema.String.check(Schema.isMaxLength(10_000)).annotate({
        description: "Details in markdown, max 10000 chars",
      }),
    ),
    tags: Schema.optional(
      Schema.Array(Tag).check(Schema.isMaxLength(12)).annotate({
        description:
          "Topics: what the memory is about (design, video, fatturazione). Up to 12 lowercase words; reuse topics Alek already has",
      }),
    ),
    supertag: Schema.optional(
      Supertag.annotate({ description: "Kind of memory, decides the folder in the app" }),
    ),
    url: Schema.optional(
      Schema.String.check(Schema.isMaxLength(2000)).annotate({
        description: "http(s) link, if the memory is about a page",
      }),
    ),
  }),
  success: Schema.String,
}).annotate(Tool.Destructive, false);

const RecallTool = Tool.make("recall", {
  ...shared,
  description:
    "Search Alek's memories (title, body, tags, url; every word must match, accents ignored). No query = most recent. Use it before asking Alek something he may have already told you.",
  parameters: Schema.Struct({
    query: Schema.optional(
      Schema.String.check(Schema.isMaxLength(500)).annotate({ description: "Words to search for" }),
    ),
    supertag: Schema.optional(Supertag),
    topic: Schema.optional(
      TrimmedNonEmptyString.annotate({
        description: 'Only notes with this topic (a tags entry), e.g. "design"',
      }),
    ),
    limit: Schema.optional(
      Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 })).annotate({
        description: "Default 20, max 100",
      }),
    ),
  }),
  success: Schema.String,
}).annotate(Tool.Readonly, true);

const ReadNoteTool = Tool.make("read_note", {
  ...shared,
  description:
    'Read one whole note of Alek\'s vault by path (paths come from recall), e.g. "Daily/2026-10-18.md".',
  parameters: Schema.Struct({ path: QuackNotePath }),
  success: Schema.String,
}).annotate(Tool.Readonly, true);

const WriteNoteTool = Tool.make("write_note", {
  ...shared,
  description:
    'Create or replace one note of Alek\'s vault (markdown, blocks as "- " lines). Read it first and keep what you do not mean to change. Daily pages are Daily/YYYY-MM-DD.md.',
  parameters: Schema.Struct({
    path: QuackNotePath.annotate({ description: "Relative, ends in .md" }),
    body: QuackNoteBody.annotate({ description: "Full markdown" }),
  }),
  success: Schema.String,
}).annotate(Tool.Destructive, true);

const DeleteNoteTool = Tool.make("delete_note", {
  ...shared,
  description: "Delete one note of Alek's vault by path. No undo: do it only when Alek asks.",
  parameters: Schema.Struct({ path: QuackNotePath }),
  success: Schema.String,
}).annotate(Tool.Destructive, true);

const MoveNoteTool = Tool.make("move_note", {
  ...shared,
  description:
    "Move or rename one note (new folder and/or new file name). If the title changes, [[links]] in other notes are updated too.",
  parameters: Schema.Struct({
    from: QuackNotePath.annotate({ description: "Current path" }),
    to: QuackNotePath.annotate({ description: "New path, ends in .md" }),
  }),
  success: Schema.String,
}).annotate(Tool.Destructive, false);

const NotesImportTool = Tool.make("notes_import", {
  ...shared,
  description:
    "Copy Alek's whole Alek Notes vault (alek-notes.vercel.app) into Quack's Notes, replacing notes with the same path. Only when Alek asks.",
  parameters: Schema.Struct({
    dryRun: Schema.optional(
      Schema.Boolean.annotate({ description: "Only count the notes, write nothing" }),
    ),
  }),
  success: Schema.Struct({ imported: Schema.Number, skipped: Schema.Number }),
}).annotate(Tool.Destructive, true);

export const NOTES_TOOLS = [
  RememberTool,
  RecallTool,
  ReadNoteTool,
  WriteNoteTool,
  DeleteNoteTool,
  MoveNoteTool,
  NotesImportTool,
] as const;

export const NotesToolkit = Toolkit.make(...NOTES_TOOLS);
