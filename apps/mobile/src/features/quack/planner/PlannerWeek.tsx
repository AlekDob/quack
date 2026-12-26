import type { MenuAction } from "@react-native-menu/menu";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type {
  QuackScheduleEntry,
  QuackScheduleRangeResult,
  QuackScheduleStatus,
  QuackTask,
} from "@t3tools/contracts/quack/planner";
import {
  addDays,
  dateRange,
  todayKey,
  weekStartOf,
  type DateKey,
} from "@t3tools/shared/planner/dates";
import { entryTimingLabel } from "@t3tools/shared/planner/time";
import { useGT, useLocale, useMessages } from "gt-react-native";
import { useState } from "react";
import { View } from "react-native";

import { AppText as Text } from "../../../components/ui/AppText";
import { ControlPill } from "../../../components/ui/ControlPill";
import { Menu } from "../../../components/ui/Menu";
import { useQuackEnvironmentId } from "../../../state/quack";
import { QuackSkeleton } from "../QuackSkeleton";
import { PlannerRow, PlannerRowMenu } from "./PlannerRow";
import {
  WEEK_START_DAY,
  dayMenuAction,
  dayOfAction,
  formatDay,
  queueOf,
  useDayLabel,
  usePlannerWrites,
  useQuackSchedule,
  useQuackTasks,
  type PlannerWrites,
} from "./plannerData";

const STATUS_ICON = {
  open: "circle",
  done: "checkmark.circle",
  skipped: "slash.circle",
} as const satisfies Record<QuackScheduleStatus, string>;

/**
 * Quack's calendar: one week, Monday to Sunday, a section per day that scrolls with the screen.
 * Moving goes through a "Move to" menu: a drag inside the screen's scroll fights the scroll itself.
 */
export function PlannerWeek() {
  const gt = useGT();
  const environmentId = useQuackEnvironmentId();
  const [weekStart, setWeekStart] = useState(() => weekStartOf(todayKey(), WEEK_START_DAY));
  const { schedule, error } = useQuackSchedule(environmentId, weekStart, addDays(weekStart, 6));
  return (
    <View>
      <WeekNav weekStart={weekStart} onChange={setWeekStart} />
      {error !== null && schedule === null ? (
        <Text className="px-5 py-3 text-sm text-danger-foreground">{error}</Text>
      ) : environmentId === null || schedule === null ? (
        <QuackSkeleton label={gt`Loading your week`} rows={7} />
      ) : (
        <WeekDays environmentId={environmentId} weekStart={weekStart} schedule={schedule} />
      )}
    </View>
  );
}

function WeekNav(props: {
  readonly weekStart: DateKey;
  readonly onChange: (start: DateKey) => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const thisWeek = weekStartOf(todayKey(), WEEK_START_DAY);
  const range = `${formatDay(props.weekStart, locale)} – ${formatDay(addDays(props.weekStart, 6), locale)}`;
  return (
    <View className="flex-row items-center gap-2 px-4 pb-1 pt-2">
      <ControlPill
        icon="chevron.left"
        accessibilityLabel={gt`Previous week`}
        onPress={() => props.onChange(addDays(props.weekStart, -7))}
      />
      <Text className="flex-1 text-center font-t3-medium text-foreground" numberOfLines={1}>
        {range}
      </Text>
      {props.weekStart === thisWeek ? null : (
        <ControlPill
          variant="pill"
          label={gt`This week`}
          onPress={() => props.onChange(thisWeek)}
        />
      )}
      <ControlPill
        icon="chevron.right"
        accessibilityLabel={gt`Next week`}
        onPress={() => props.onChange(addDays(props.weekStart, 7))}
      />
    </View>
  );
}

function WeekDays(props: {
  readonly environmentId: EnvironmentId;
  readonly weekStart: DateKey;
  readonly schedule: QuackScheduleRangeResult;
}) {
  const writes = usePlannerWrites(props.environmentId);
  const queue = useQuackTasks(props.environmentId, false).tasks ?? [];
  const open = [...queueOf(queue, "task", false), ...queueOf(queue, "routine", false)];
  const taskById = new Map(props.schedule.tasks.map((task) => [task.id, task]));
  // This week and the next, so an entry can move past Sunday.
  const moveDays = dateRange(props.weekStart, 14);
  return dateRange(props.weekStart, 7).map((day) => (
    <View key={day} className="pt-3">
      <DayHeader day={day} open={open} writes={writes} />
      <DayEntries
        entries={props.schedule.entries.filter((entry) => entry.date === day)}
        taskById={taskById}
        moveDays={moveDays}
        writes={writes}
      />
    </View>
  ));
}

/** The day's name and its "+" menu, which plans any open task or routine on that day. */
function DayHeader(props: {
  readonly day: DateKey;
  readonly open: ReadonlyArray<QuackTask>;
  readonly writes: PlannerWrites;
}) {
  const gt = useGT();
  const dayLabel = useDayLabel();
  const label = gt`Add to ${{ day: dayLabel(props.day) }}`;
  const pick = (id: string) => {
    const task = props.open.find((item) => item.id === id);
    if (task) props.writes.schedule(task.id, props.day);
  };
  return (
    <View className="flex-row items-center gap-3 px-4 pb-1">
      <Text className="flex-1 font-t3-bold text-sm text-foreground-muted">
        {dayLabel(props.day)}
      </Text>
      {props.open.length === 0 ? (
        <ControlPill icon="plus" accessibilityLabel={label} disabled />
      ) : (
        <Menu
          accessible
          accessibilityRole="button"
          accessibilityLabel={label}
          title={label}
          actions={props.open.map((task) => ({ id: task.id, title: task.title }))}
          onPressAction={({ nativeEvent }) => pick(nativeEvent.event)}
        >
          <ControlPill icon="plus" accessibilityLabel={label} />
        </Menu>
      )}
    </View>
  );
}

function DayEntries(props: {
  readonly entries: ReadonlyArray<QuackScheduleEntry>;
  readonly taskById: ReadonlyMap<string, QuackTask>;
  readonly moveDays: ReadonlyArray<DateKey>;
  readonly writes: PlannerWrites;
}) {
  const gt = useGT();
  if (props.entries.length === 0) {
    return <Text className="px-5 py-2 text-sm text-foreground-muted">{gt`Nothing planned`}</Text>;
  }
  return props.entries.map((entry) => (
    <EntryRow
      key={entry.id}
      entry={entry}
      title={props.taskById.get(entry.taskId)?.title ?? gt`Deleted task`}
      moveDays={props.moveDays}
      writes={props.writes}
    />
  ));
}

/** A planned entry: tap the circle for done or not done, the menu to move or remove it. */
function EntryRow(props: {
  readonly entry: QuackScheduleEntry;
  readonly title: string;
  readonly moveDays: ReadonlyArray<DateKey>;
  readonly writes: PlannerWrites;
}) {
  const gt = useGT();
  const m = useMessages();
  const locale = useLocale();
  const { entry, writes } = props;
  const toggleLabel = entry.status === "open" ? gt`Mark as done` : gt`Mark as not done`;
  const actions = useEntryActions(entry, props.moveDays, toggleLabel);
  const toggle = () => writes.setEntryStatus(entry.id, entry.status === "open" ? "done" : "open");
  const onAction = (id: string) => {
    const day = dayOfAction(id);
    if (day !== null) writes.moveEntry(entry.id, day);
    else if (id === "toggle") toggle();
    else if (id === "remove") writes.removeEntry(entry.id);
  };
  return (
    <PlannerRow
      title={props.title}
      detail={entryTimingLabel(entry, locale, m)}
      struck={entry.status !== "open"}
      leading={
        <ControlPill
          icon={STATUS_ICON[entry.status]}
          accessibilityLabel={toggleLabel}
          onPress={toggle}
        />
      }
      trailing={<PlannerRowMenu title={props.title} onAction={onAction} actions={actions} />}
    />
  );
}

function useEntryActions(
  entry: QuackScheduleEntry,
  moveDays: ReadonlyArray<DateKey>,
  toggleLabel: string,
): MenuAction[] {
  const gt = useGT();
  const dayLabel = useDayLabel();
  return [
    {
      id: "toggle",
      title: toggleLabel,
      image: entry.status === "open" ? "checkmark.circle" : "circle",
    },
    dayMenuAction(
      gt({ context: "menu that moves a planned task to another day" })`Move to`,
      moveDays.filter((day) => day !== entry.date),
      dayLabel,
    ),
    {
      id: "remove",
      title: gt`Remove from calendar`,
      image: "trash",
      attributes: { destructive: true },
    },
  ];
}
