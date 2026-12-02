// Adapted from Up.computer (MIT), apps/web/src/sidebarMetrics/sidebarMetrics.ts,
// apps/web/src/sidebarProjects/SidebarSectionHeader.tsx, apps/web/src/sidebarProjects/SidebarEmptyRow.tsx
// and apps/web/src/sidebarThreadRow/sidebarListRow.tsx
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";

import { SidebarMenuButton, SidebarMenuItem } from "~/components/ui/sidebar";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";

const SIDEBAR_ROW_HEIGHT = "h-8";
const SIDEBAR_ROW_INSET = "px-2";
const SIDEBAR_ROW_TEXT = "font-normal text-sidebar-muted-foreground";
const SIDEBAR_DIM_TEXT = "text-sidebar-muted-foreground/80";
const SIDEBAR_ACTION_BUTTON = `inline-flex size-5 shrink-0 [&>svg]:size-4 cursor-pointer items-center justify-center rounded-md ${SIDEBAR_DIM_TEXT} outline-none hover:text-foreground focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`;

/** From a section header to its first row: the row gap, as if the header were a row. */
export const SIDEBAR_SECTION_HEADER_GAP = "pt-1";

/**
 * On the container of `SidebarMenuButton` rows: gives them the list rows' inset, gap and
 * resting text without restyling the button. `:where()` keeps its hover and active states winning.
 */
export const SIDEBAR_MENU_SCOPE =
  "[--sidebar-row-content-inset:--spacing(2)] [--sidebar-control-gap:--spacing(2)] [&_:where([data-sidebar=menu-button])]:font-normal [&_:where([data-sidebar=menu-button])]:text-sidebar-muted-foreground";

/** A Papero's face slot: the icon size, so names line up with other labels; the duck overflows it a little. */
export const SIDEBAR_FACE_SLOT =
  "relative flex size-(--sidebar-icon-size) shrink-0 items-center justify-center";

export const SIDEBAR_LIST_ROW = cn(
  "group/sidebar-row relative flex w-full cursor-pointer items-center overflow-hidden rounded-lg text-left text-sm outline-none select-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring gap-2",
  SIDEBAR_ROW_HEIGHT,
  SIDEBAR_ROW_INSET,
);
export const SIDEBAR_LIST_ROW_ACTIVE = "bg-sidebar-row-active text-sidebar-foreground";
export const SIDEBAR_LIST_ROW_REST = "text-sidebar-foreground hover:bg-sidebar-row-hover";

export function sidebarListRowTitleClassName(isActive: boolean) {
  return cn(
    "min-w-0 flex-1 truncate text-sm",
    isActive ? "text-foreground" : cn(SIDEBAR_ROW_TEXT, "group-hover/sidebar-row:text-foreground"),
  );
}

// Keyboard focus only: a clicked row keeps focus and would pin the button.
const SHOW_WHEN_REVEALED =
  "pointer-events-none opacity-0 group-any-hover/sidebar-row:pointer-events-auto group-any-hover/sidebar-row:opacity-100 group-focus-visible/sidebar-row:pointer-events-auto group-focus-visible/sidebar-row:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:opacity-100";

/** The action button at the row's end, shown while the row is hovered or focused. */
export const SIDEBAR_LIST_ROW_ACTION = cn("ml-auto", SIDEBAR_ACTION_BUTTON, SHOW_WHEN_REVEALED);

/**
 * Header of a collapsible sidebar section: the title with its chevron, turned down while
 * open, and an optional action at the right. Everything but the action toggles the section.
 */
export function SidebarSectionHeader(props: {
  readonly title: string;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly action?: ReactNode;
}) {
  const { title, open, onToggle, action } = props;
  return (
    <div
      className={cn(
        "group/sidebar-section-header flex items-center gap-1 pe-2",
        SIDEBAR_ROW_HEIGHT,
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={cn(
          "flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1 rounded-md text-left text-sm outline-none hover:text-sidebar-muted-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70",
          SIDEBAR_DIM_TEXT,
          SIDEBAR_ROW_INSET,
        )}
      >
        <span className="min-w-0 truncate">{title}</span>
        <ChevronRightIcon
          aria-hidden
          className={cn(
            "size-3.5 shrink-0 transition-transform duration-200 ease-drawer motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
      </button>
      {action}
    </div>
  );
}

/** Icon button in a section header, revealed while the header is hovered or focused. */
export function SidebarSectionHeaderAction(props: {
  readonly label: string;
  readonly onClick: (event: ReactMouseEvent) => void;
  readonly children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={props.label}
            onClick={props.onClick}
            className={cn(
              SIDEBAR_ACTION_BUTTON,
              "opacity-0 focus-visible:opacity-100 group-focus-within/sidebar-section-header:opacity-100 group-any-hover/sidebar-section-header:opacity-100 pointer-coarse:opacity-100",
            )}
          />
        }
      >
        {props.children}
      </TooltipTrigger>
      <TooltipPopup side="top">{props.label}</TooltipPopup>
    </Tooltip>
  );
}

/** The one row of an empty section: what to add first, as a row like the section's others. */
export function SidebarEmptyRow(props: { readonly label: string; readonly onClick: () => void }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton onClick={props.onClick}>
        <PlusIcon />
        <span className="flex-1 truncate">{props.label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
