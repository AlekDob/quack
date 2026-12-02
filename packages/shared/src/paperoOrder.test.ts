// Adapted from Up.computer (MIT), packages/tasks-web/src/bots/botOrder.test.ts
import { describe, expect, it } from "vite-plus/test";

import { movePaperoInOrder, orderPaperi } from "./paperoOrder.ts";

const list = (...ids: ReadonlyArray<string>) => ids.map((id) => ({ id }));
const ids = (paperi: ReadonlyArray<{ id: string }>) => paperi.map(({ id }) => id);

describe("orderPaperi", () => {
  it("keeps the list order while nothing was moved", () => {
    expect(ids(orderPaperi(list("a", "b", "c"), []))).toEqual(["a", "b", "c"]);
  });

  it("follows the saved order and puts new Paperi at the end", () => {
    expect(ids(orderPaperi(list("a", "b", "c", "d"), ["c", "a", "gone"]))).toEqual([
      "c",
      "a",
      "b",
      "d",
    ]);
  });
});

describe("movePaperoInOrder", () => {
  const move = (
    order: ReadonlyArray<string>,
    paperi: ReadonlyArray<{ id: string }>,
    activeId: string,
    overId: string,
  ) => movePaperoInOrder({ order, paperi, activeId, overId });

  it("moves a Papero down onto another's place, and up again", () => {
    const down = move([], list("a", "b", "c"), "a", "c");
    expect(down).toEqual(["b", "c", "a"]);
    expect(move(down, list("a", "b", "c"), "a", "b")).toEqual(["a", "b", "c"]);
  });

  it("adds Paperi created since the last move at the end before moving", () => {
    expect(move(["b", "a"], list("a", "b", "new"), "new", "b")).toEqual(["new", "b", "a"]);
  });

  it("forgets deleted Paperi", () => {
    expect(move(["deleted", "a", "b"], list("a", "b"), "b", "a")).toEqual(["b", "a"]);
  });

  it("leaves the order as it was for a drop on itself or on a Papero no longer listed", () => {
    const order = ["a", "b"];
    expect(move(order, list("a", "b"), "a", "a")).toBe(order);
    expect(move(order, list("a"), "a", "b")).toBe(order);
  });
});
