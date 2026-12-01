import { assert, it } from "@effect/vitest";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as SqlClient from "effect/sql/SqlClient";

import * as Notes from "../NotesService.ts";
import * as Planner from "../PlannerService.ts";
import { migrateTasksToNotes } from "./taskIndex.ts";

const fresh = () =>
  Planner.layer.pipe(
    Layer.provideMerge(Notes.layer),
    Layer.provideMerge(NodeSqliteClient.layer({ filename: ":memory:" })),
  );
const user = { createdBy: "user", sourceThreadId: null } as const;

it.effect("a new task is a note with the planner's fields in its frontmatter", () =>
  Effect.gen(function* () {
    const planner = yield* Planner.PlannerService;
    const notes = yield* Notes.NotesService;
    const task = yield* planner.createTask(
      { title: "Buy milk", description: "Two litres", due: "2999-01-10", tags: ["home"] },
      user,
    );
    const note = yield* notes.read("Task/Buy milk.md", "alek");
    assert.isDefined(note);
    assert.include(note!.body, "tipo: task");
    assert.include(note!.body, `task_id: ${task.id}`);
    assert.include(note!.body, "stato: da fare");
    assert.include(note!.body, "scadenza: 2999-01-10");
    assert.include(note!.body, "  - home");
    assert.isTrue(note!.body.endsWith("---\nTwo litres\n"));
    assert.strictEqual(task.description, "Two litres");

    const renamed = yield* planner.updateTask({ id: task.id, title: "Buy oat milk" });
    assert.strictEqual(renamed.title, "Buy oat milk");
    assert.isUndefined(yield* notes.read("Task/Buy milk.md", "alek"));
    assert.isDefined(yield* notes.read("Task/Buy oat milk.md", "alek"));
  }).pipe(Effect.provide(fresh())),
);

it.effect("editing or deleting the note changes the task", () =>
  Effect.gen(function* () {
    const planner = yield* Planner.PlannerService;
    const notes = yield* Notes.NotesService;
    const task = yield* planner.createTask({ title: "Call Anna" }, user);
    const path = "Task/Call Anna.md";
    const body = (yield* notes.read(path, "alek"))!.body;
    yield* notes.write(path, body.replace("stato: da fare", "stato: fatto"), "alek");
    const [done] = (yield* planner.listTasks({})).tasks.filter((item) => item.id === task.id);
    assert.strictEqual(done?.status, "Done");
    assert.isNotNull(done?.completedAt);

    yield* notes.remove(path, "alek");
    const left = (yield* planner.listTasks({})).tasks.map((item) => item.id);
    assert.isFalse(left.includes(task.id));
  }).pipe(Effect.provide(fresh())),
);

it.effect("a Task note written from the Notes page gets an id and joins the list", () =>
  Effect.gen(function* () {
    const planner = yield* Planner.PlannerService;
    const notes = yield* Notes.NotesService;
    const saved = yield* notes.write("Task/From notes.md", "---\ntipo: Task\n---\n- ", "alek");
    const id = /task_id: (\S+)/.exec(saved.body)?.[1];
    assert.isDefined(id);
    // The editor saves its own copy again, still without the id: the task keeps it.
    const again = yield* notes.write("Task/From notes.md", "---\ntipo: Task\n---\n- more", "alek");
    assert.include(again.body, `task_id: ${id}`);
    const tasks = (yield* planner.listTasks({})).tasks.filter(
      (task) => task.title === "From notes",
    );
    assert.deepStrictEqual(
      tasks.map((task) => task.id),
      [id],
    );
  }).pipe(Effect.provide(fresh())),
);

it.effect("old task rows get their note once, keeping id and rank", () =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const planner = yield* Planner.PlannerService;
    yield* sql`INSERT INTO quack_tasks (id, rank, project_id, title, description, status, kind,
        tags, not_before, due, created_by, source_thread_id, created_at, updated_at)
      VALUES ('old-1', '0000000500000000', NULL, 'Old task', 'From before', 'To Do', 'task',
        '["work"]', NULL, NULL, 'papero-gigi', NULL, '2026-01-01T00:00:00.000Z',
        '2026-01-01T00:00:00.000Z')`;
    yield* migrateTasksToNotes(sql);
    yield* migrateTasksToNotes(sql);
    const notes = yield* sql<{ readonly path: string; readonly body: string }>`
      SELECT path, body FROM quack_notes WHERE substr(path, 1, 5) = 'Task/'`;
    assert.deepStrictEqual(
      notes.map((note) => note.path),
      ["Task/Old task.md"],
    );
    assert.include(notes[0]!.body, "task_id: old-1");
    assert.include(notes[0]!.body, "agenti: [papero-gigi]");
    const [task] = (yield* planner.listTasks({})).tasks;
    assert.strictEqual(task?.rank, "0000000500000000");
    assert.deepStrictEqual(task?.tags, ["work"]);
  }).pipe(Effect.provide(fresh())),
);
