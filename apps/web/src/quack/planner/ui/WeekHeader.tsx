// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/WeekHeader.tsx
import { part, plural, useGT, useLocale } from "gt-react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  MoreHorizontalIcon,
  XIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "~/components/ui/button";
import { Calendar } from "~/components/ui/calendar";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import type { PlannerPreferences } from "../data/preferences.ts";
import {
  DAY_COUNT_OPTIONS,
  dateKeyOf,
  dateOfKey,
  type DayCount,
} from "@t3tools/shared/planner/dates";
import { IconAction } from "./IconAction.tsx";
import { usePlanner } from "./plannerContext.ts";
import { PlannerHeader } from "./PlannerHeader.tsx";
import { PlannerSettings } from "./PlannerSettings.tsx";

export type WeekNavigation = "previous-week" | "previous-day" | "today" | "next-day" | "next-week";
type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** The week header's frame: the title bar row's right half, or its first row when stacked. */
const headerFrame = (leftEdge: boolean) => ({
  titleBar: true,
  clearCollapsedSidebar: leftEdge,
  reserveNativeControls: true,
  // A container, so the day steps give way when its full row does not fit.
  className: "@container justify-between",
});

function CopyPopover(props: {
  readonly disabled: boolean;
  readonly weekStartsOn: Weekday;
  readonly onCopy: (dates: readonly string[], at: "top" | "bottom") => void;
}) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const [dates, setDates] = useState<Date[]>([]);
  const [at, setAt] = useState<"top" | "bottom">("bottom");
  const copyLabel = gt({ context: "button that copies the selected entries to dates" })`Copy`;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setDates([]);
          setAt("bottom");
        }
      }}
    >
      <PopoverTrigger render={<Button size="sm" variant="ghost" disabled={props.disabled} />}>
        {copyLabel}
      </PopoverTrigger>
      <PopoverPopup align="end">
        <div className="flex flex-col gap-3">
          <Calendar
            mode="multiple"
            selected={dates}
            weekStartsOn={props.weekStartsOn}
            captionLayout="dropdown"
            onSelect={(next) => setDates(next ?? [])}
          />
          <Select
            value={at}
            onValueChange={(value) => {
              if (value === "top" || value === "bottom") setAt(value);
            }}
          >
            <SelectTrigger size="sm" aria-label={gt`Position`}>
              <SelectValue>
                {at === "top" ? gt`Position: At top` : gt`Position: At bottom`}
              </SelectValue>
            </SelectTrigger>
            <SelectPopup>
              <SelectItem value="bottom">{gt`At bottom`}</SelectItem>
              <SelectItem value="top">{gt`At top`}</SelectItem>
            </SelectPopup>
          </Select>
          <div className="flex gap-2">
            <Button
              className="flex-1"
              size="sm"
              variant="outline"
              disabled={dates.length === 0}
              onClick={() => setDates([])}
            >
              {gt`Clear`}
            </Button>
            <Button
              className="flex-1"
              size="sm"
              disabled={dates.length === 0}
              onClick={() => {
                props.onCopy(dates.map(dateKeyOf), at);
                setOpen(false);
                setDates([]);
              }}
            >
              {copyLabel}
            </Button>
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  );
}

/** The week header in selection mode: Move, Copy and Delete for the selected entries. */
function SelectionHeader(props: {
  readonly leftEdge: boolean;
  readonly selectedCount: number;
  readonly onExit: () => void;
  readonly onMoveSelected: (date: string) => void;
  readonly onCopySelected: (dates: readonly string[], at: "top" | "bottom") => void;
  readonly onDeleteSelected: () => void;
}) {
  const gt = useGT();
  const { preferences } = usePlanner();
  const [moveOpen, setMoveOpen] = useState(false);
  const weekStartsOn = preferences.weekStartDay as Weekday;
  const none = props.selectedCount === 0;
  return (
    <PlannerHeader {...headerFrame(props.leftEdge)}>
      <h2 className="text-sm font-semibold text-foreground">
        {gt({ context: "heading of the selected entries" })`Selected`}{" "}
        <span className="font-medium text-muted-foreground tabular-nums">
          {gt`${plural({ count: props.selectedCount }, { one: part`${{ count: props.selectedCount }} item`, other: part`${{ count: props.selectedCount }} items` })}`}
        </span>
      </h2>
      <div className="flex items-center gap-1">
        <Popover open={moveOpen} onOpenChange={setMoveOpen}>
          <PopoverTrigger render={<Button size="sm" variant="ghost" disabled={none} />}>
            {gt({ context: "button that moves the selected entries to a date" })`Move`}
          </PopoverTrigger>
          <PopoverPopup align="end">
            <Calendar
              mode="single"
              weekStartsOn={weekStartsOn}
              captionLayout="dropdown"
              onSelect={(date) => {
                if (!date) return;
                setMoveOpen(false);
                props.onMoveSelected(dateKeyOf(date));
              }}
            />
          </PopoverPopup>
        </Popover>
        <CopyPopover disabled={none} weekStartsOn={weekStartsOn} onCopy={props.onCopySelected} />
        <Button size="sm" variant="destructive" disabled={none} onClick={props.onDeleteSelected}>
          {gt`Delete`}
        </Button>
        <IconAction label={gt`Cancel`} size="icon-sm" onClick={props.onExit}>
          <XIcon />
        </IconAction>
      </div>
    </PlannerHeader>
  );
}

/** The three-dots popover: go to date, select items, settings, days shown, view. */
function ViewMenu(props: {
  readonly first: Date;
  readonly dayCount: DayCount;
  readonly onGoToDate: (date: string) => void;
  readonly onDayCountChange: (dayCount: DayCount) => void;
  readonly onPreferencesChange: (patch: Partial<PlannerPreferences>) => void;
  readonly onSelect: () => void;
}) {
  const gt = useGT();
  const { preferences } = usePlanner();
  const [menuOpen, setMenuOpen] = useState(false);
  const [goToOpen, setGoToOpen] = useState(false);
  return (
    <Popover open={menuOpen} onOpenChange={setMenuOpen}>
      <PopoverTrigger
        render={<Button size="icon-sm" variant="outline" aria-label={gt`View options`} />}
      >
        <MoreHorizontalIcon />
      </PopoverTrigger>
      <PopoverPopup align="end" padding="compact">
        <div className="flex w-fit flex-col gap-1">
          <Popover open={goToOpen} onOpenChange={setGoToOpen}>
            <PopoverTrigger render={<Button size="sm" variant="ghost" className="justify-start" />}>
              {gt`Go to date`}
            </PopoverTrigger>
            <PopoverPopup align="end" side="left">
              <Calendar
                mode="single"
                weekStartsOn={preferences.weekStartDay as Weekday}
                captionLayout="dropdown"
                defaultMonth={props.first}
                onSelect={(date) => {
                  if (!date) return;
                  setGoToOpen(false);
                  setMenuOpen(false);
                  props.onGoToDate(dateKeyOf(date));
                }}
              />
            </PopoverPopup>
          </Popover>
          <Button
            size="sm"
            variant="ghost"
            className="justify-start"
            onClick={() => {
              setMenuOpen(false);
              props.onSelect();
            }}
          >
            {gt`Select items`}
          </Button>
          <PlannerSettings onChange={props.onPreferencesChange} />
          <span className="px-2 pt-2 text-xs font-semibold text-muted-foreground">
            {gt`Days shown`}
          </span>
          <ToggleGroup
            className="w-full"
            value={[String(props.dayCount)]}
            onValueChange={(value) => {
              const next = DAY_COUNT_OPTIONS.find((count) => String(count) === value[0]);
              if (next) props.onDayCountChange(next);
            }}
          >
            {DAY_COUNT_OPTIONS.map((count) => (
              <ToggleGroupItem key={count} value={String(count)} className="flex-1">
                {count}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <span className="px-2 pt-2 text-xs font-semibold text-muted-foreground">
            {gt({ context: "heading: how the week is shown" })`View`}
          </span>
          <ToggleGroup
            className="w-full"
            value={[preferences.weekViewMode]}
            onValueChange={(value) => {
              const next = value[0];
              if (next === "queue" || next === "calendar")
                props.onPreferencesChange({ weekViewMode: next });
            }}
          >
            <ToggleGroupItem value="queue" className="flex-1">
              {gt({ context: "week view that lists each day's entries in order" })`Queue`}
            </ToggleGroupItem>
            <ToggleGroupItem value="calendar" className="flex-1">
              {gt({ context: "week view with entries placed by time" })`Calendar`}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </PopoverPopup>
    </Popover>
  );
}

/**
 * The week header: month and year, `<< < Today > >>` and the three-dots
 * popover; in selection mode, Move, Copy and Delete for the selected entries.
 */
export function WeekHeader(props: {
  readonly startDate: string;
  readonly dayCount: DayCount;
  readonly onNavigate: (to: WeekNavigation) => void;
  readonly onGoToDate: (date: string) => void;
  readonly onDayCountChange: (dayCount: DayCount) => void;
  readonly onPreferencesChange: (patch: Partial<PlannerPreferences>) => void;
  readonly selectionMode: boolean;
  readonly selectedCount: number;
  readonly onSelectionModeChange: (active: boolean) => void;
  readonly onMoveSelected: (date: string) => void;
  readonly onCopySelected: (dates: readonly string[], at: "top" | "bottom") => void;
  readonly onDeleteSelected: () => void;
  /** Stacked: the planner's first row, so it clears the collapsed sidebar. */
  readonly leftEdge: boolean;
}) {
  const gt = useGT();
  const locale = useLocale();
  const first = dateOfKey(props.startDate);
  if (props.selectionMode)
    return (
      <SelectionHeader
        leftEdge={props.leftEdge}
        selectedCount={props.selectedCount}
        onExit={() => props.onSelectionModeChange(false)}
        onMoveSelected={props.onMoveSelected}
        onCopySelected={props.onCopySelected}
        onDeleteSelected={props.onDeleteSelected}
      />
    );
  const step = (to: WeekNavigation, label: string, icon: ReactNode, narrow = false) => (
    <IconAction
      label={label}
      variant="outline"
      size="icon-sm"
      className={narrow ? "@max-[22rem]:hidden" : undefined}
      onClick={() => props.onNavigate(to)}
    >
      {icon}
    </IconAction>
  );
  return (
    <PlannerHeader {...headerFrame(props.leftEdge)}>
      <h2 className="truncate text-sm font-semibold text-foreground">
        {first.toLocaleDateString(locale, { month: "long" })}{" "}
        <span className="text-muted-foreground">{first.getFullYear()}</span>
      </h2>
      <div className="flex items-center gap-1">
        {step("previous-week", gt`Previous week`, <ChevronsLeftIcon />)}
        {step("previous-day", gt`Previous day`, <ChevronLeftIcon />, true)}
        <Button size="sm" variant="outline" onClick={() => props.onNavigate("today")}>
          {gt`Today`}
        </Button>
        {step("next-day", gt`Next day`, <ChevronRightIcon />, true)}
        {step("next-week", gt`Next week`, <ChevronsRightIcon />)}
        <ViewMenu
          first={first}
          dayCount={props.dayCount}
          onGoToDate={props.onGoToDate}
          onDayCountChange={props.onDayCountChange}
          onPreferencesChange={props.onPreferencesChange}
          onSelect={() => props.onSelectionModeChange(true)}
        />
      </div>
    </PlannerHeader>
  );
}
