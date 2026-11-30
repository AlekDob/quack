// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/ListHeader.tsx
import { useGT } from "gt-react";
import {
  MoreHorizontalIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
  PlusIcon,
} from "lucide-react";

import { Button } from "~/components/ui/button";
import { Menu, MenuCheckboxItem, MenuItem, MenuPopup, MenuTrigger } from "~/components/ui/menu";
import type { PlannerTask } from "../data/plannerData.ts";
import type { PlannerKind } from "../data/preferences.ts";
import { BulkActions } from "./BulkActions.tsx";
import { TASKS_HEADER_CONTAINER_CLASS } from "./HeaderSwitchLabel.tsx";
import { IconAction } from "./IconAction.tsx";
import { KindSwitch } from "./KindSwitch.tsx";
import { usePlanner } from "./plannerContext.ts";
import { PlannerHeader } from "./PlannerHeader.tsx";

interface ListActionsProps {
  readonly showArchived: boolean;
  readonly onToggleArchived: () => void;
  readonly onSelectModeChange: (selectMode: boolean) => void;
  readonly canHideWeek: boolean;
  readonly weekHidden: boolean;
  readonly onToggleWeek: () => void;
}

/** The list's own buttons: New, the list menu (Select, Show archive) and hide the week. */
function ListActions(props: ListActionsProps) {
  const gt = useGT();
  const { windows, kind } = usePlanner();
  return (
    <>
      <IconAction
        label={kind === "routine" ? gt("New routine") : gt("New task")}
        variant="outline"
        size="icon-sm"
        onClick={() => windows.openCreate(kind === "routine" ? { kind } : {})}
      >
        <PlusIcon />
      </IconAction>
      <Menu>
        <MenuTrigger
          render={<Button size="icon-sm" variant="outline" aria-label={gt("List options")} />}
        >
          <MoreHorizontalIcon />
        </MenuTrigger>
        <MenuPopup align="end">
          <MenuItem onClick={() => props.onSelectModeChange(true)}>
            {gt("Select", { $context: "menu item that turns on select mode" })}
          </MenuItem>
          <MenuCheckboxItem
            variant="switch"
            checked={props.showArchived}
            onCheckedChange={props.onToggleArchived}
          >
            {gt("Show archive")}
          </MenuCheckboxItem>
        </MenuPopup>
      </Menu>
      {props.canHideWeek ? (
        <IconAction
          label={props.weekHidden ? gt("Show the week") : gt("Hide the week")}
          variant="outline"
          size="icon-sm"
          onClick={props.onToggleWeek}
        >
          {props.weekHidden ? <PanelRightOpenIcon /> : <PanelRightCloseIcon />}
        </IconAction>
      ) : null}
    </>
  );
}

/**
 * The list column's header, beside the week header in the title bar row, or
 * stacked on the list: Tasks / Routines, then New, the list menu and hide the
 * week. In select mode it holds the bulk controls instead.
 */
export function ListHeader(
  props: ListActionsProps & {
    readonly onKindChange: (kind: PlannerKind) => void;
    readonly selectMode: boolean;
    readonly selected: readonly PlannerTask[];
    readonly queueDate: string | null;
    readonly onMoveUnder: () => void;
    /** Left of the week in the title bar row; off when stacked under the week. */
    readonly titleBar: boolean;
  },
) {
  const { kind } = usePlanner();
  const weekBeside = props.canHideWeek && !props.weekHidden;
  return (
    <PlannerHeader
      titleBar={props.titleBar}
      clearCollapsedSidebar={props.titleBar}
      reserveNativeControls={props.titleBar && !weekBeside}
      className={TASKS_HEADER_CONTAINER_CLASS}
    >
      {props.selectMode ? (
        <BulkActions
          selected={props.selected}
          queueDate={props.queueDate}
          onExit={() => props.onSelectModeChange(false)}
          onMoveUnder={props.onMoveUnder}
        />
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <KindSwitch value={kind} onChange={props.onKindChange} />
          <div className="ml-auto flex items-center gap-1">
            <ListActions {...props} />
          </div>
        </div>
      )}
    </PlannerHeader>
  );
}
