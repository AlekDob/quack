import { assert, it } from "@effect/vitest";
import { PaperoId } from "@t3tools/contracts/quack/paperi";
import { QuackTaskId } from "@t3tools/contracts/quack/planner";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as SqlClient from "effect/sql/SqlClient";

import * as Notes from "../NotesService.ts";
import { todayDailyPath } from "../notesQueries.ts";
import * as Planner from "../PlannerService.ts";
import { reconcileTaskNotes } from "./noteTaskSync.ts";

const fresh = () =>
  Planner.layer.pipe(
    Layer.provideMerge(Notes.layer),
    Layer.provideMerge(NodeSqliteClient.layer({ filename: ":memory:" })),
  );
const user = { kind: "user" } as const;
const author = { createdBy: "user", sourceThreadId: null } as const;
const DAY = "Daily/2026-11-30.md";

const services = Effect.all({ notes: Notes.NotesService, planner: Planner.PlannerService });
const allTasks = (planner: Planner.PlannerService["Service"]) =>
  Effect.map(
    Effect.all([planner.listTasks({}), planner.listTasks({ archived: true })]),
    ([active, archived]) => ({ active: active.tasks, archived: archived.tasks }),
  );
const bodyOf = (notes: Notes.NotesService["Service"], path: string) =>
  Effect.map(notes.get(path, user), (note) => note?.body);
const write = (notes: Notes.NotesService["Service"], path: string, body: string) =>
  notes.write(path, body, user);

it.effect(
  "a planner task is a note; the user's lands in today's journal, a Papero's does not",
  () =>
    Effect.gen(function* () {
      const { notes, planner } = yield* services;
      const task = yield* planner.createTask(
        { title: "Buy milk", description: "Two litres", due: "2999-01-10", tags: ["home"] },
        author,
      );
      assert.strictEqual(task.notePath, "Task/Buy milk.md");
      const body = (yield* bodyOf(notes, "Task/Buy milk.md"))!;
      for (const line of ["tipo: task", `task_id: ${task.id}`, "stato: da fare", "  - home"])
        assert.include(body, line);
      assert.isTrue(body.endsWith("---\nTwo litres\n"));
      const today = yield* todayDailyPath;
      assert.include(yield* bodyOf(notes, today), `- [ ] Buy milk #task ^t-${task.id}`);
      assert.include(body, `origine: ${today}`);

      const papero = { createdBy: "papero-gigi", sourceThreadId: null } as const;
      const job = yield* planner.createTask({ title: "Agent job" }, papero);
      assert.notInclude(yield* bodyOf(notes, today), "Agent job");
      const jobNote = yield* notes.get(job.notePath!, user);
      assert.deepStrictEqual(jobNote?.visibleTo, [PaperoId.make("papero-gigi")]);

      yield* planner.updateTask({ id: task.id, title: "Buy oat milk", status: "Done" });
      assert.isUndefined(yield* bodyOf(notes, "Task/Buy milk.md"));
      assert.include(yield* bodyOf(notes, "Task/Buy oat milk.md"), "stato: fatto");
      assert.include(yield* bodyOf(notes, today), `- [x] Buy oat milk #task ^t-${task.id}`);
    }).pipe(Effect.provide(fresh())),
);

it.effect("editing a task note changes the task; deleting it archives the task", () =>
  Effect.gen(function* () {
    const { notes, planner } = yield* services;
    const task = yield* planner.createTask({ title: "Call Anna", kind: "routine" }, author);
    const path = "Routine/Call Anna.md";
    const body = (yield* bodyOf(notes, path))!;
    yield* write(notes, path, body.replace("stato: da fare", "stato: fatto"));
    const [done] = (yield* allTasks(planner)).active;
    assert.strictEqual(done?.status, "Done");
    assert.isNotNull(done?.completedAt);

    yield* notes.remove(path, user);
    const after = yield* allTasks(planner);
    assert.deepStrictEqual(
      after.archived.map((each) => each.id),
      [task.id],
    );
    assert.isNull(after.archived[0]?.notePath);
  }).pipe(Effect.provide(fresh())),
);

it.effect("a task note written in Brain gets an id once and joins the list", () =>
  Effect.gen(function* () {
    const { notes, planner } = yield* services;
    const saved = yield* write(notes, "Task/From Brain.md", "---\ntipo: task\n---\n- ");
    const id = /task_id: (\S+)/.exec(saved.body)?.[1];
    assert.isDefined(id);
    // The editor saves its own copy again, still without the id: the task keeps it.
    const again = yield* write(notes, "Task/From Brain.md", "---\ntipo: task\n---\n- more");
    assert.include(again.body, `task_id: ${id}`);
    const { active } = yield* allTasks(planner);
    assert.deepStrictEqual(
      active.map((task) => [task.id, task.title]),
      [[id, "From Brain"]],
    );
  }).pipe(Effect.provide(fresh())),
);

it.effect("a #task block is a task, both ways", () =>
  Effect.gen(function* () {
    const { notes, planner } = yield* services;
    const saved = yield* write(notes, DAY, "# Day\n\n- Buy milk #task #home\n- other");
    const [task] = (yield* allTasks(planner)).active;
    assert.strictEqual(task?.title, "Buy milk");
    assert.strictEqual(saved.body, `# Day\n\n- [ ] Buy milk #task #home ^t-${task!.id}\n- other`);
    assert.include(yield* bodyOf(notes, "Task/Buy milk.md"), `origine: ${DAY}`);

    // The editor saves its old copy, without the marker: still one task.
    yield* write(notes, DAY, "# Day\n\n- Buy milk #task #home\n- other");
    assert.lengthOf((yield* allTasks(planner)).active, 1);

    yield* write(notes, DAY, `- [x] Buy bread #task #home ^t-${task!.id}`);
    const [ticked] = (yield* allTasks(planner)).active;
    assert.deepStrictEqual([ticked?.status, ticked?.title], ["Done", "Buy bread"]);

    yield* planner.updateTask({ id: task!.id, status: "To Do", title: "Buy rolls" });
    assert.strictEqual(yield* bodyOf(notes, DAY), `- [ ] Buy rolls #task #home ^t-${task!.id}`);

    // Cut from the day, pasted elsewhere: archived, then back with its new origin.
    yield* write(notes, DAY, "- gone");
    assert.lengthOf((yield* allTasks(planner)).active, 0);
    yield* write(notes, "Elsewhere.md", `- [ ] Buy rolls #task #home ^t-${task!.id}`);
    assert.lengthOf((yield* allTasks(planner)).active, 1);
    assert.include(yield* bodyOf(notes, "Task/Buy rolls.md"), "origine: Elsewhere.md");
    yield* write(notes, DAY, `- [ ] Buy rolls #task #home ^t-${task!.id}`);

    const plain = yield* write(notes, DAY, `- [ ] Buy rolls ^t-${task!.id}`);
    assert.strictEqual(plain.body, "- Buy rolls");
    const after = yield* allTasks(planner);
    assert.lengthOf(after.active, 0);
    assert.lengthOf(after.archived, 1);
  }).pipe(Effect.provide(fresh())),
);

it.effect("on start, old rows and old task notes meet without losing either side", () =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const { notes, planner } = yield* services;
    const row = (id: string, title: string, updated: string) =>
      sql`INSERT INTO quack_tasks (id, rank, project_id, title, description, status, kind, tags,
          not_before, due, created_by, source_thread_id, created_at, updated_at)
        VALUES (${id}, ${`000000050000000${id.slice(-1)}`}, NULL, ${title}, '', 'To Do', 'task',
          '[]', NULL, NULL, 'user', NULL, '2026-01-01T00:00:00.000Z', ${updated})`;
    const note = (path: string, id: string, stato: string, updated: string) =>
      sql`INSERT INTO quack_notes (id, path, title, body, visibility, author, created_at,
          updated_at)
        VALUES (${`n-${id}`}, ${path}, 'x', ${`---\ntipo: task\ntask_id: ${id}\nstato: ${stato}\n---\n`},
          'all', 'user', '2026-01-01T00:00:00.000Z', ${updated})`;
    // Only a row (made before tasks were notes).
    yield* row("old-1", "Old task", "2026-01-01T00:00:00.000Z");
    // A row changed after its imported note: the row wins.
    yield* row("old-2", "Row newer", "2026-06-01T00:00:00.000Z");
    yield* note("Task/Row newer.md", "old-2", "fatto", "2026-02-01T00:00:00.000Z");
    // A note changed after its row: the note wins.
    yield* row("old-3", "Note newer", "2026-02-01T00:00:00.000Z");
    yield* note("Task/Note newer.md", "old-3", "fatto", "2026-06-01T00:00:00.000Z");
    // Only a note.
    yield* note("Task/Only note.md", "old-4", "da fare", "2026-06-01T00:00:00.000Z");

    yield* sql.withTransaction(reconcileTaskNotes(sql));
    const stamp = yield* sql`SELECT path, updated_at FROM quack_notes ORDER BY path`;
    yield* sql.withTransaction(reconcileTaskNotes(sql));
    assert.deepStrictEqual(
      yield* sql`SELECT path, updated_at FROM quack_notes ORDER BY path`,
      stamp,
    );

    const { active } = yield* allTasks(planner);
    const byId = new Map(active.map((task) => [task.id, task]));
    const task = (id: string) => byId.get(QuackTaskId.make(id));
    assert.strictEqual(task("old-1")?.notePath, "Task/Old task.md");
    assert.strictEqual(task("old-1")?.rank, "0000000500000001");
    assert.strictEqual(task("old-2")?.status, "To Do");
    assert.include(yield* bodyOf(notes, "Task/Row newer.md"), "stato: da fare");
    assert.strictEqual(task("old-3")?.status, "Done");
    assert.strictEqual(task("old-4")?.title, "Only note");
  }).pipe(Effect.provide(fresh())),
);
