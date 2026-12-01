import { assert, it } from "@effect/vitest";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as Notes from "./NotesService.ts";
import * as Planner from "./PlannerService.ts";

const user = { createdBy: "user", sourceThreadId: null } as const;
// Far ahead, so "today" never reaches it and Done removes rather than completes.
const LATER = "2999-01-10";

const layer = it.layer(
  Planner.layer.pipe(
    Layer.provideMerge(Notes.layer),
    Layer.provideMerge(NodeSqliteClient.layer({ filename: ":memory:" })),
  ),
);

layer("PlannerService", (it) => {
  it.effect("lists new tasks first and archives them out of the active list", () =>
    Effect.gen(function* () {
      const planner = yield* Planner.PlannerService;
      const first = yield* planner.createTask({ title: "Buy milk" }, user);
      const second = yield* planner.createTask({ title: "Call Anna", kind: "routine" }, user);
      const active = (yield* planner.listTasks({})).tasks.map((task) => task.id);
      assert.deepStrictEqual(active.slice(0, 2), [second.id, first.id]);
      assert.strictEqual(second.kind, "routine");

      yield* planner.updateTask({ id: first.id, archived: true });
      const after = (yield* planner.listTasks({})).tasks.map((task) => task.id);
      assert.isFalse(after.includes(first.id));
      const archived = (yield* planner.listTasks({ archived: true })).tasks.map((task) => task.id);
      assert.isTrue(archived.includes(first.id));
    }),
  );

  it.effect("places, moves and reads calendar entries, and Done removes future ones", () =>
    Effect.gen(function* () {
      const planner = yield* Planner.PlannerService;
      const task = yield* planner.createTask({ title: "Write report" }, user);
      const other = yield* planner.createTask({ title: "Gym" }, user);
      const { entries: added } = yield* planner.scheduleAdd({
        taskIds: [task.id, other.id],
        date: LATER,
      });
      assert.strictEqual(added.length, 2);
      const timed = yield* planner.scheduleAdd({
        taskIds: [other.id],
        date: LATER,
        placement: { at: "top" },
        startTime: "08:30",
      });
      const range = yield* planner.scheduleRange({ from: LATER, to: LATER });
      assert.deepStrictEqual(
        range.entries.map((entry) => entry.id),
        [timed.entries[0]!.id, added[0]!.id, added[1]!.id],
      );
      assert.strictEqual(range.tasks.length, 2);

      yield* planner.scheduleMove({ ids: [added[0]!.id], date: "2999-01-11" });
      const moved = yield* planner.scheduleRange({ from: "2999-01-11", to: "2999-01-11" });
      assert.deepStrictEqual(
        moved.entries.map((entry) => entry.id),
        [added[0]!.id],
      );

      yield* planner.updateTask({ id: task.id, status: "Done" });
      const afterDone = yield* planner.scheduleRange({ from: "2999-01-11", to: "2999-01-11" });
      assert.strictEqual(afterDone.entries.length, 0);
    }),
  );

  it.effect("moves a task before, after or above every other task", () =>
    Effect.gen(function* () {
      const planner = yield* Planner.PlannerService;
      const a = yield* planner.createTask({ title: "A" }, user);
      const b = yield* planner.createTask({ title: "B" }, user);
      const c = yield* planner.createTask({ title: "C" }, user);
      const order = () =>
        planner
          .listTasks({})
          .pipe(
            Effect.map(({ tasks }) =>
              tasks.map((task) => task.id).filter((id) => [a.id, b.id, c.id].includes(id)),
            ),
          );
      assert.deepStrictEqual(yield* order(), [c.id, b.id, a.id]);
      yield* planner.updateTask({ id: c.id, placement: { after: a.id } });
      assert.deepStrictEqual(yield* order(), [b.id, a.id, c.id]);
      yield* planner.updateTask({ id: a.id, placement: { before: b.id } });
      assert.deepStrictEqual(yield* order(), [a.id, b.id, c.id]);
      const moved = yield* planner.updateTask({ id: c.id, placement: { at: "top" } });
      assert.deepStrictEqual((yield* order())[0], c.id);
      assert.strictEqual(moved.title, "C");
    }),
  );

  it.effect("refuses ranges longer than 62 days", () =>
    Effect.gen(function* () {
      const planner = yield* Planner.PlannerService;
      const error = yield* Effect.flip(
        planner.scheduleRange({ from: "2026-01-01", to: "2026-06-01" }),
      );
      assert.include(error.message, "62 days");
    }),
  );
});
