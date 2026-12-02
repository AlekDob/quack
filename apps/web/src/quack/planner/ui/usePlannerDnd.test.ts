// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/usePlannerDnd.test.ts
import type { CollisionDetection } from "@dnd-kit/core";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { makePlannerCollisionDetection } from "./usePlannerDnd.ts";

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

class FakeElement {
  readonly rect: Box & { readonly width: number; readonly height: number };

  constructor(
    readonly parentElement: FakeElement | null,
    readonly overflowX: string,
    rect: Box,
  ) {
    this.rect = { ...rect, width: rect.right - rect.left, height: rect.bottom - rect.top };
  }

  getBoundingClientRect() {
    return this.rect;
  }
}

const NO_BOX = { left: 0, right: 0, top: 0, bottom: 0 };

function argsAt(
  point: { x: number; y: number },
  columnNode: FakeElement | null,
  columnRect: Box,
): Parameters<CollisionDetection>[0] {
  const rect = {
    ...columnRect,
    width: columnRect.right - columnRect.left,
    height: columnRect.bottom - columnRect.top,
  };
  return {
    active: { id: "task-list-t1" },
    collisionRect: rect,
    droppableRects: new Map([["column-2026-11-21", rect]]),
    droppableContainers: [
      {
        id: "column-2026-11-21",
        disabled: false,
        node: { current: columnNode },
        data: { current: { type: "queue-column", date: "2026-11-21" } },
      },
    ],
    pointerCoordinates: point,
  } as unknown as Parameters<CollisionDetection>[0];
}

describe("makePlannerCollisionDetection", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("ignores planner droppables when the pointer is outside the planner", () => {
    const column = { left: 100, right: 900, top: 0, bottom: 800 };
    const detect = makePlannerCollisionDetection(() => ({
      node: null,
      rect: { left: 800, right: 1440, top: 0, bottom: 900 },
    }));

    expect(detect(argsAt({ x: 400, y: 700 }, null, column))).toEqual([]);
    expect(detect(argsAt({ x: 850, y: 700 }, null, column))).toHaveLength(1);
  });

  it("filters collisions clipped by a scroll ancestor inside the planner", () => {
    const plannerRoot = new FakeElement(null, "visible", {
      left: 800,
      right: 1440,
      top: 0,
      bottom: 900,
    });
    const scroller = new FakeElement(plannerRoot, "auto", {
      left: 950,
      right: 1400,
      top: 0,
      bottom: 900,
    });
    const columnNode = new FakeElement(scroller, "visible", NO_BOX);
    vi.stubGlobal("getComputedStyle", (element: FakeElement) => ({
      overflowX: element.overflowX,
      overflowY: "visible",
    }));
    const column = { left: 820, right: 1050, top: 0, bottom: 800 };
    const detect = makePlannerCollisionDetection(() => ({
      node: plannerRoot as unknown as HTMLElement,
      rect: plannerRoot.getBoundingClientRect(),
    }));

    // Inside the planner, but left of the week scroller's visible edge.
    expect(detect(argsAt({ x: 850, y: 200 }, columnNode, column))).toEqual([]);
    expect(detect(argsAt({ x: 980, y: 200 }, columnNode, column))).toHaveLength(1);
  });
});
