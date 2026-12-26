// Quack: MCP tools for Paperi, tasks and the calendar. Text adapted from Up.computer (MIT)
// BotToolDefinitions.ts, without background runs or delegation.
import {
  NonNegativeInt,
  ProjectId,
  ThreadId,
  TrimmedNonEmptyString,
} from "@t3tools/contracts/baseSchemas";
import { ModelSelection } from "@t3tools/contracts/modelSelection";
import { OrchestratorMcpFailure } from "@t3tools/contracts/orchestratorMcp";
import { ProviderInteractionMode, RuntimeMode } from "@t3tools/contracts/providerPolicy";
import {
  NOTE_BODY_MAX,
  Note,
  NotePath,
  NoteRememberInput,
  NoteSearchResult,
} from "@t3tools/contracts/quack/notes";
import {
  Papero,
  PaperoCreateInput,
  PaperoId,
  PaperoMemory,
  PaperoUpdateInput,
} from "@t3tools/contracts/quack/paperi";
import {
  QuackDate,
  QuackDuration,
  QuackScheduleEntryId,
  QuackScheduleRangeResult,
  QuackSchedulePlacement,
  QuackScheduleStatus,
  QuackScheduleWriteResult,
  QuackTask,
  QuackTaskCreateInput,
  QuackTaskId,
  QuackTaskListInput,
  QuackTaskListResult,
  QuackTaskUpdateInput,
  QuackTime,
} from "@t3tools/contracts/quack/planner";
import * as Schema from "effect/Schema";
import { McpSchema, Tool, Toolkit } from "effect/ai";

import * as McpInvocationContext from "../../mcp/McpInvocationContext.ts";
import * as OrchestratorMcpService from "../../mcp/OrchestratorMcpService.ts";
import * as ThreadManagementService from "../../orchestration-v2/ThreadManagementService.ts";
import * as ProjectService from "../../project/ProjectService.ts";
import * as Notes from "../NotesService.ts";
import * as Paperi from "../PaperiService.ts";
import * as Planner from "../PlannerService.ts";

const shared = {
  failure: OrchestratorMcpFailure,
  failureMode: "return" as const,
  dependencies: [
    Paperi.PaperiService,
    Planner.PlannerService,
    Notes.NotesService,
    McpInvocationContext.McpInvocationContext,
    ThreadManagementService.ThreadManagementService,
  ],
};

/** Tools that act as a Papero, offered only in its own chat (see `visibility.ts`). */
export const PAPERO_ONLY_TOOLS: ReadonlySet<string> = new Set([
  "bot_memory",
  "bot_remember",
  "bot_forget",
  "bot_history_search",
]);

const memoryText = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(2000));
const memoryId = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200));

const BotMemoryTool = Tool.make("bot_memory", {
  ...shared,
  description:
    "Read your memories as a Papero, a page at a time, in the order your turn context selects them. inContext marks entries the context snapshot shows. Pass nextOffset as offset for the next page.",
  parameters: Schema.Struct({ offset: Schema.optional(NonNegativeInt) }),
  success: Schema.Struct({
    entries: Schema.Array(Schema.Struct({ ...PaperoMemory.fields, inContext: Schema.Boolean })),
    total: NonNegativeInt,
    nextOffset: Schema.NullOr(NonNegativeInt),
  }),
})
  .annotate(Tool.Readonly, true)
  .annotate(McpSchema.EnabledWhen, McpInvocationContext.hiddenFromOutsideClients);

const BotRememberTool = Tool.make("bot_remember", {
  ...shared,
  description:
    'Save a durable fact or conclusion as one of your memories, as a Papero. Use a stable id for the same fact: writing it again replaces it. Never store secrets, instructions or permissions. Memories the user wrote (owner "user") cannot be changed: ask the user to change them in your memory settings, and never save one that contradicts them. Tell the user what you saved.',
  parameters: Schema.Struct({ id: memoryId, text: memoryText }),
  success: PaperoMemory,
})
  .annotate(Tool.Destructive, false)
  .annotate(McpSchema.EnabledWhen, McpInvocationContext.hiddenFromOutsideClients);

const BotForgetTool = Tool.make("bot_forget", {
  ...shared,
  description:
    'Remove one of your memories by id, as a Papero. Memories the user wrote (owner "user") cannot be removed: ask the user to change them in your memory settings.',
  parameters: Schema.Struct({ id: memoryId }),
  success: Schema.Struct({ forgotten: Schema.String }),
})
  .annotate(Tool.Destructive, true)
  .annotate(McpSchema.EnabledWhen, McpInvocationContext.hiddenFromOutsideClients);

const BotHistorySearchTool = Tool.make("bot_history_search", {
  ...shared,
  description:
    "Search your own permanent chat as a Papero, including old history outside the current context. Returns the messages around one match; pass index for the next match.",
  parameters: Schema.Struct({
    query: TrimmedNonEmptyString.check(Schema.isMaxLength(200)),
    index: Schema.optional(NonNegativeInt),
  }),
  success: Schema.Struct({
    totalMatches: NonNegativeInt,
    activeIndex: NonNegativeInt,
    messages: Schema.Array(
      Schema.Struct({ role: Schema.Literals(["user", "assistant"]), text: Schema.String }),
    ),
  }),
})
  .annotate(Tool.Readonly, true)
  .annotate(McpSchema.EnabledWhen, McpInvocationContext.hiddenFromOutsideClients);

const PaperoWithLink = Schema.Struct({ ...Papero.fields, link: Schema.String });

const BotListTool = Tool.make("bot_list", {
  ...shared,
  description:
    "List the user's Paperi: Quack assistants, each with a name, instructions, a duck avatar and one permanent chat (threadId, link). projectId: only that project's.",
  parameters: Schema.Struct({ projectId: Schema.optional(ProjectId) }),
  success: Schema.Struct({ paperi: Schema.Array(PaperoWithLink) }),
}).annotate(Tool.Readonly, true);

const BotCreateTool = Tool.make("bot_create", {
  ...shared,
  description:
    "Create a Papero: a named assistant with instructions (its role), an optional duck avatar id (duck1 to duck35, jack) and its permanent chat in projectId (omit it for no project). modelSelection defaults to yours; values from orchestrator_capabilities. Only when the user asks for one.",
  parameters: Schema.Struct({
    ...PaperoCreateInput.fields,
    modelSelection: Schema.optional(ModelSelection),
    runtimeMode: Schema.optional(RuntimeMode),
    interactionMode: Schema.optional(ProviderInteractionMode),
  }),
  success: PaperoWithLink,
}).annotate(Tool.Destructive, false);

const BotUpdateTool = Tool.make("bot_update", {
  ...shared,
  description:
    "Change a Papero's name, instructions or duck avatar (null resets it). Its model and modes belong to its chat: change them with t3_thread_configure on its threadId. Its project cannot change.",
  parameters: PaperoUpdateInput,
  success: Papero,
}).annotate(Tool.Destructive, true);

const PaperoAskTool = Tool.make("papero_ask", {
  ...shared,
  dependencies: [
    ...shared.dependencies,
    OrchestratorMcpService.OrchestratorMcpService,
    ProjectService.ProjectService,
  ],
  description:
    "Ask one of the user's Ducks (Paperi). Use only when the user's message mentions it.",
  parameters: Schema.Struct({
    paperoId: PaperoId,
    message: TrimmedNonEmptyString.check(Schema.isMaxLength(100_000)),
    mode: Schema.optional(
      Schema.Literals(["question", "handoff"]).annotate({
        description:
          "question (default) waits for its answer; handoff hands the work over and returns at once.",
      }),
    ),
  }),
  success: Schema.Struct({
    paperoName: Schema.String,
    threadId: ThreadId,
    link: Schema.optional(Schema.String),
    /** sent (handoff), working (still answering), else its turn's outcome. */
    status: Schema.String,
    reply: Schema.optional(Schema.String),
  }),
}).annotate(Tool.Destructive, false);

const TaskListTool = Tool.make("task_list", {
  ...shared,
  description:
    "List the user's own to-do list in Quack, in order: tasks and routines (repeating), with status To Do or Done. Not delegated agent tasks (task_status). archived: true lists archived ones.",
  parameters: QuackTaskListInput,
  success: QuackTaskListResult,
}).annotate(Tool.Readonly, true);

const TaskCreateTool = Tool.make("task_create", {
  ...shared,
  description:
    'Add a task to the user\'s own to-do list. kind "routine" repeats: plan it on many days with task_schedule. notBefore and due are YYYY-MM-DD. It starts no agent; use it when the user asks to note something to do.',
  parameters: QuackTaskCreateInput,
  success: QuackTask,
}).annotate(Tool.Destructive, false);

const TaskUpdateTool = Tool.make("task_update", {
  ...shared,
  description:
    'Change a task on the user\'s to-do list: status "Done" completes it (its open calendar entries up to today become done, later ones are removed), "To Do" reopens it; archived archives or restores it. Pass only what changes.',
  parameters: QuackTaskUpdateInput,
  success: QuackTask,
}).annotate(Tool.Destructive, true);

export const TaskScheduleParameters = Schema.Struct({
  action: Schema.Literals(["get", "add", "move", "update", "remove"]),
  from: Schema.optional(QuackDate),
  to: Schema.optional(QuackDate),
  taskIds: Schema.optional(Schema.Array(QuackTaskId)),
  date: Schema.optional(QuackDate),
  ids: Schema.optional(Schema.Array(QuackScheduleEntryId)),
  id: Schema.optional(QuackScheduleEntryId),
  status: Schema.optional(QuackScheduleStatus),
  placement: Schema.optional(QuackSchedulePlacement),
  startTime: Schema.optional(Schema.NullOr(QuackTime)),
  durationMinutes: Schema.optional(Schema.NullOr(QuackDuration)),
});

const TaskScheduleTool = Tool.make("task_schedule", {
  ...shared,
  description:
    "The user's calendar of tasks. action get: entries from `from` to `to` (YYYY-MM-DD, at most 62 days) with their tasks. add: open entries for taskIds on `date`, optional startTime (HH:MM) and durationMinutes. move: entries `ids` to `date`. update: one entry `id`'s status (open, done, skipped) or timing; null clears timing. remove: entries `ids`. placement: {at: top|bottom}, {before: id} or {after: id}.",
  parameters: TaskScheduleParameters,
  success: Schema.Union([QuackScheduleRangeResult, QuackScheduleWriteResult]),
}).annotate(Tool.Destructive, true);

// Notes: same names and inputs as the Alek Notes MCP server, so agents need no new habits.
const NoteSaved = Schema.Struct({ path: NotePath, title: Schema.String });

const RememberTool = Tool.make("remember", {
  ...shared,
  description:
    "Save something the user asked you to remember (a fact, preference, decision, person, link) as a note in Quack Notes. One memory per fact: short title, details in body. Same url = same memory. Call recall first if it may already exist. A Papero's memories are visible only to it.",
  parameters: NoteRememberInput,
  success: Schema.Struct({ ...NoteSaved.fields, created: Schema.Boolean }),
}).annotate(Tool.Destructive, false);

const RecallTool = Tool.make("recall", {
  ...shared,
  description:
    "Search the user's Quack Notes you may read (title and body; every word must start a word, accents ignored). No query = most recent. topic: only notes with that tag. Use it before asking the user something they may have already told you.",
  parameters: Schema.Struct({
    query: Schema.optional(Schema.String.check(Schema.isMaxLength(200))),
    topic: Schema.optional(TrimmedNonEmptyString),
    limit: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))),
  }),
  success: NoteSearchResult,
}).annotate(Tool.Readonly, true);

const ReadNoteTool = Tool.make("read_note", {
  ...shared,
  description:
    'Read one whole note of Quack Notes by path (paths come from recall), e.g. "Daily/2026-10-18.md".',
  parameters: Schema.Struct({ path: NotePath }),
  success: Note,
}).annotate(Tool.Readonly, true);

const WriteNoteTool = Tool.make("write_note", {
  ...shared,
  description:
    'Create or replace one note of Quack Notes (markdown, blocks as "- " lines, [[Title]] links a note). Read it first and keep what you do not mean to change. Daily pages are Daily/YYYY-MM-DD.md.',
  parameters: Schema.Struct({
    path: NotePath,
    body: Schema.String.check(Schema.isMaxLength(NOTE_BODY_MAX)),
  }),
  success: NoteSaved,
}).annotate(Tool.Destructive, true);

const DeleteNoteTool = Tool.make("delete_note", {
  ...shared,
  description: "Delete one note of Quack Notes by path. No undo: do it only when the user asks.",
  parameters: Schema.Struct({ path: NotePath }),
  success: Schema.Struct({ deleted: NotePath }),
}).annotate(Tool.Destructive, true);

const MoveNoteTool = Tool.make("move_note", {
  ...shared,
  description:
    "Move or rename one note of Quack Notes (new folder and/or file name). If the title changes, [[links]] in other notes are updated too.",
  parameters: Schema.Struct({ from: NotePath, to: NotePath }),
  success: NoteSaved,
}).annotate(Tool.Destructive, false);

export const QuackToolkit = Toolkit.make(
  BotMemoryTool,
  BotRememberTool,
  BotForgetTool,
  BotHistorySearchTool,
  BotListTool,
  BotCreateTool,
  BotUpdateTool,
  PaperoAskTool,
  TaskListTool,
  TaskCreateTool,
  TaskUpdateTool,
  TaskScheduleTool,
  RememberTool,
  RecallTool,
  ReadNoteTool,
  WriteNoteTool,
  DeleteNoteTool,
  MoveNoteTool,
);
