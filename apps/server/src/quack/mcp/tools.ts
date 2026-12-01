// Quack: MCP tools for Paperi, tasks, the calendar and Notes (notesTools.ts). Text adapted from Up.computer (MIT)
// BotToolDefinitions.ts, without background runs or delegation.
import {
  ModelSelection,
  NonNegativeInt,
  OrchestratorMcpFailure,
  ProjectId,
  Papero,
  PaperoCreateInput,
  PaperoMemory,
  PaperoUpdateInput,
  ProviderInteractionMode,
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
  RuntimeMode,
  TrimmedNonEmptyString,
} from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { McpSchema, Tool, Toolkit } from "effect/ai";

import * as McpInvocationContext from "../../mcp/McpInvocationContext.ts";
import * as ThreadManagementService from "../../orchestration-v2/ThreadManagementService.ts";
import * as Paperi from "../PaperiService.ts";
import * as Planner from "../PlannerService.ts";
import { NOTES_TOOLS } from "./notesTools.ts";

const shared = {
  failure: OrchestratorMcpFailure,
  failureMode: "return" as const,
  dependencies: [
    Paperi.PaperiService,
    Planner.PlannerService,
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
    "Read your memories as a Papero, a page at a time, in the order your turn context selects them. inContext marks entries the context snapshot shows. Pass query to keep only entries containing every word of it (case and accents ignored); total then counts the matches. Pass nextOffset as offset for the next page.",
  parameters: Schema.Struct({
    offset: Schema.optional(NonNegativeInt),
    query: Schema.optional(TrimmedNonEmptyString.check(Schema.isMaxLength(200))),
  }),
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

export const QuackToolkit = Toolkit.make(
  BotMemoryTool,
  BotRememberTool,
  BotForgetTool,
  BotHistorySearchTool,
  BotListTool,
  BotCreateTool,
  BotUpdateTool,
  TaskListTool,
  TaskCreateTool,
  TaskUpdateTool,
  TaskScheduleTool,
  ...NOTES_TOOLS,
);
