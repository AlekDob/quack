// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/PointMenu.tsx
import type { ReactNode } from "react";

import { Menu, MenuPopup } from "~/components/ui/menu";

export interface MenuPoint {
  readonly x: number;
  readonly y: number;
}

/** Where a menu opened from a button sits: under the button's centre. */
export function pointBelow(element: Element): MenuPoint {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.bottom };
}

/** A zero-size anchor at a screen point, for popups opened from a right-click. */
export function pointAnchor(point: MenuPoint | null) {
  return point
    ? {
        getBoundingClientRect: () =>
          DOMRect.fromRect({ x: point.x, y: point.y, width: 0, height: 0 }),
      }
    : null;
}

/**
 * A `ui/menu` popup at a screen point: a right-click or a three-dots button.
 * One menu per list or column, opened for the item that asked.
 */
export function PointMenu(props: {
  readonly point: MenuPoint | null;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Menu
      open={props.point !== null}
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <MenuPopup anchor={pointAnchor(props.point)} align="start" side="bottom">
        {props.children}
      </MenuPopup>
    </Menu>
  );
}
