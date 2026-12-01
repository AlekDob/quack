import { assert, it } from "@effect/vitest";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as Notes from "../NotesService.ts";
import * as Planner from "../PlannerService.ts";
import { dailyPath, romeDayId } from "./noteText.ts";

const fresh = () =>
  Planner.layer.pipe(
    Layer.provideMerge(Notes.layer),
    Layer.provideMerge(NodeSqliteClient.layer({ filename: ":memory:" })),
  );
const DAY = "Daily/2026-11-30.md";

const services = Effect.all({ notes: Notes.NotesService, planner: Planner.PlannerService });
const tasks = (planner: Planner.PlannerService["Service"]) =>
  Effect.map(planner.listTasks({}), (result) => result.tasks);
const body = (notes: Notes.NotesService["Service"], path: string) =>
  Effect.map(notes.read(path, "alek"), (note) => note?.body ?? "");

it.effect("a #task block becomes a task and gets its marker", () =>
  Effect.gen(function* () {
    const { notes, planner } = yield* services;
    const saved = yield* notes.write(DAY, "# Day\n\n- Buy milk #task\n- other", "alek");
    const [task] = yield* tasks(planner);
    assert.strictEqual(task?.title, "Buy milk");
    assert.strictEqual(saved.body, `# Day\n\n- [ ] Buy milk #task ^t-${task!.id}\n- other`);
    assert.include(yield* body(notes, "Task/Buy milk.md"), `origine: ${DAY}`);

    // The editor saves its old copy, without the marker: still one task.
    yield* notes.write(DAY, "# Day\n\n- Buy milk #task\n- other", "alek");
    assert.lengthOf(yield* tasks(planner), 1);
  }).pipe(Effect.provide(fresh())),
);

it.effect("checkbox and text drive the task; removing #task or the block deletes it", () =>
  Effect.gen(function* () {
    const { notes, planner } = yield* services;
    yield* notes.write(DAY, "- Buy milk #task", "alek");
    const id = (yield* tasks(planner))[0]!.id;
    yield* notes.write(DAY, `- [x] Buy oat milk #task ^t-${id}`, "alek");
    const [done] = yield* tasks(planner);
    assert.strictEqual(done?.status, "Done");
    assert.strictEqual(done?.title, "Buy oat milk");
    assert.strictEqual(yield* body(notes, "Task/Buy milk.md"), "");

    const plain = yield* notes.write(DAY, `- [x] Buy oat milk ^t-${id}`, "alek");
    assert.strictEqual(plain.body, "- Buy oat milk");
    assert.lengthOf(yield* tasks(planner), 0);

    yield* notes.write(DAY, "- Call Anna #task", "alek");
    yield* notes.write(DAY, "- something else", "alek");
    assert.lengthOf(yield* tasks(planner), 0);
  }).pipe(Effect.provide(fresh())),
);

it.effect("a planner change rewrites the origin block", () =>
  Effect.gen(function* () {
    const { notes, planner } = yield* services;
    yield* notes.write(DAY, "- Buy milk #task #home", "alek");
    const id = (yield* tasks(planner))[0]!.id;
    yield* planner.updateTask({ id, status: "Done", title: "Buy bread" });
    assert.strictEqual(yield* body(notes, DAY), `- [x] Buy bread #task #home ^t-${id}`);

    // The block moved: pasted in another note first, then cut from the day.
    yield* notes.write("Elsewhere.md", `- [x] Buy bread #task ^t-${id}`, "alek");
    yield* notes.write(DAY, "- gone", "alek");
    assert.include(yield* body(notes, "Task/Buy bread.md"), "origine: Elsewhere.md");
  }).pipe(Effect.provide(fresh())),
);

it.effect("the user's planner task lands in today's journal, a Papero's does not", () =>
  Effect.gen(function* () {
    const { notes, planner } = yield* services;
    const task = yield* planner.createTask(
      { title: "Pay rent" },
      { createdBy: "user", sourceThreadId: null },
    );
    const today = dailyPath(romeDayId(yield* Clock.currentTimeMillis));
    assert.include(yield* body(notes, today), `- [ ] Pay rent #task ^t-${task.id}`);
    assert.include(yield* body(notes, "Task/Pay rent.md"), `origine: ${today}`);

    yield* planner.createTask(
      { title: "Agent job" },
      { createdBy: "papero-gigi", sourceThreadId: null },
    );
    assert.notInclude(yield* body(notes, today), "Agent job");
    assert.lengthOf(yield* tasks(planner), 2);
  }).pipe(Effect.provide(fresh())),
);
