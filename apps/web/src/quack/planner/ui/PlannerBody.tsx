// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/PlannerView.tsx (PlannerBody)
import { DndContext } from "@dnd-kit/core";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useState } from "react";

import {
  listTasks,
  progressOf,
  usePlannerActions,
  usePlannerSnapshot,
  type PlannerActions,
  type PlannerEntry,
} from "../data/plannerData.ts";
import {
  usePlannerPreferences,
  usePlannerViewState,
  useTodayKey,
  type PlannerKind,
} from "../data/preferences.ts";
import { addDays, dateRange, viewStartFor } from "@t3tools/shared/planner/dates";
import { weekRangeOf } from "@t3tools/shared/planner/progress";
import { usePlannerWindows, windowStoreFor, type WindowStore } from "../windows/windowStore.ts";
import type { EntryCardHandlers } from "./EntryCard.tsx";
import type { EntryMenuTarget } from "./EntryMenu.tsx";
import { ListHeader } from "./ListHeader.tsx";
import { PlannerContext, type PlannerContextValue } from "./plannerContext.ts";
import { PlannerLayout } from "./PlannerLayout.tsx";
import { PlannerDragOverlay, PlannerWeek } from "./PlannerWeek.tsx";
import type { PlannerProject } from "./ProjectChip.tsx";
import { TaskList } from "./TaskList.tsx";
import { PlannerWindows } from "./TaskWindows.tsx";
import { usePlannerDnd } from "./usePlannerDnd.ts";
import { WeekHeader, type WeekNavigation } from "./WeekHeader.tsx";
import type { WeekSelection } from "./WeekQueue.tsx";

const NO_SELECTION: WeekSelection = { active: false, ids: new Set() };
const STEPS = { "previous-week": -7, "previous-day": -1, "next-day": 1, "next-week": 7 } as const;

const toggled = (ids: ReadonlySet<string>, id: string) => {
  const next = new Set(ids);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
};

function entryHandlers(
  store: PlannerActions,
  windows: WindowStore,
  setEntryMenu: (target: EntryMenuTarget) => void,
  setWeekSelection: (update: (current: WeekSelection) => WeekSelection) => void,
): EntryCardHandlers {
  return {
    onToggleStatus: (entry: PlannerEntry) =>
      void store.updateEntry({ id: entry.id, status: entry.status === "open" ? "done" : "open" }),
    onMenu: (entry, point) => setEntryMenu({ entry, point }),
    onOpen: (entry) => windows.openDetail(entry.taskId),
    onToggleSelected: (entryId) =>
      setWeekSelection((current) => ({ active: true, ids: toggled(current.ids, entryId) })),
  };
}

/** The selection of list rows; switching Tasks / Routines leaves select mode. */
function useListSelection(kind: PlannerKind) {
  const [listSelect, setListSelect] = useState<{ active: boolean; ids: ReadonlySet<string> }>({
    active: false,
    ids: new Set(),
  });
  const [selectionKind, setSelectionKind] = useState(kind);
  if (selectionKind !== kind) {
    setSelectionKind(kind);
    setListSelect({ active: false, ids: new Set() });
  }
  return {
    listSelect,
    setMode: (active: boolean) => setListSelect({ active, ids: new Set() }),
    toggle: (taskId: string) =>
      setListSelect((current) => ({ active: true, ids: toggled(current.ids, taskId) })),
  };
}

/**
 * The planner for one environment: the list of tasks or routines and the
 * week, one drag context over both, and the floating windows.
 */
export function PlannerBody(props: {
  readonly environmentId: EnvironmentId;
  /** List left and week right: the planner's own width, measured by `PlannerView`. */
  readonly wide: boolean;
  readonly plannerRoot: HTMLElement | null;
  readonly projects: readonly PlannerProject[];
  readonly kind: PlannerKind;
  readonly onKindChange: (kind: PlannerKind) => void;
  /** Brain's Calendar view: the week alone. */
  readonly weekOnly: boolean;
}) {
  const { wide, kind } = props;
  const today = useTodayKey();
  const [preferences, updatePreferences] = usePlannerPreferences();
  const [viewState, updateViewState] = usePlannerViewState();
  const dates = dateRange(viewState.startDate, viewState.dayCount);
  const snapshot = usePlannerSnapshot(
    props.environmentId,
    { from: dates[0] ?? viewState.startDate, to: dates.at(-1) ?? viewState.startDate },
    today,
  );
  const store = usePlannerActions(props.environmentId, snapshot);
  const windows = windowStoreFor(props.environmentId);
  const openWindows = usePlannerWindows(windows);
  const [markedDate, setMarkedDate] = useState<string | null>(today);
  const [showArchived, setShowArchived] = useState(false);
  const { listSelect, setMode: setListSelectMode, toggle } = useListSelection(kind);
  const [moving, setMoving] = useState<readonly string[] | null>(null);
  const [weekSelection, setWeekSelection] = useState<WeekSelection>(NO_SELECTION);
  const [entryMenu, setEntryMenu] = useState<EntryMenuTarget | null>(null);

  const active = listTasks(snapshot, kind, false);
  const list = showArchived ? listTasks(snapshot, kind, true) : active;
  const selectedTasks = list.filter((task) => listSelect.ids.has(task.id));
  const days = dates.map((date) => ({ date, entries: snapshot.view.days.get(date) ?? [] }));
  // Routines count the current week only.
  const progress = progressOf(
    snapshot,
    kind === "routine" ? weekRangeOf(today, preferences.weekStartDay) : null,
  );
  const exitWeekSelection = () => setWeekSelection(NO_SELECTION);
  const dnd = usePlannerDnd({
    store,
    tasks: snapshot.view.tasks,
    days: snapshot.view.days,
    listIds: showArchived ? null : active.map((task) => task.id),
    selection: weekSelection,
    onBlockMoved: exitWeekSelection,
    slotHeight: preferences.slotHeight,
    plannerRoot: props.plannerRoot,
  });
  const handlers = entryHandlers(store, windows, setEntryMenu, setWeekSelection);
  const context: PlannerContextValue = {
    environmentId: props.environmentId,
    store,
    windows,
    projects: props.projects,
    projectById: new Map(props.projects.map((project) => [project.id, project])),
    preferences,
    kind,
    today,
  };

  const navigate = (to: WeekNavigation) =>
    updateViewState({
      startDate:
        to === "today"
          ? viewStartFor(today, viewState.dayCount, preferences.weekStartDay)
          : addDays(viewState.startDate, STEPS[to]),
    });
  const selectedWeekIds = [...weekSelection.ids];
  const weekHidden = wide && viewState.rightPaneHidden;
  const toggleWeek = () => updateViewState({ rightPaneHidden: !viewState.rightPaneHidden });
  const toggleArchived = () => {
    setShowArchived((current) => !current);
    setListSelectMode(false);
  };
  return (
    <PlannerContext value={context}>
      <DndContext
        sensors={dnd.sensors}
        collisionDetection={dnd.collisionDetection}
        {...dnd.handlers}
      >
        <PlannerLayout
          wide={wide}
          listWidth={viewState.listWidth}
          onListWidthChange={(listWidth) => updateViewState({ listWidth })}
          weekHidden={weekHidden}
          weekOnly={props.weekOnly}
          weekHeader={
            <WeekHeader
              startDate={viewState.startDate}
              dayCount={viewState.dayCount}
              onNavigate={navigate}
              onGoToDate={(date) =>
                updateViewState({
                  startDate: viewStartFor(date, viewState.dayCount, preferences.weekStartDay),
                })
              }
              onDayCountChange={(dayCount) => updateViewState({ dayCount })}
              onPreferencesChange={updatePreferences}
              selectionMode={weekSelection.active}
              selectedCount={weekSelection.ids.size}
              onSelectionModeChange={(on) =>
                setWeekSelection(on ? { active: true, ids: new Set() } : NO_SELECTION)
              }
              onMoveSelected={(date) => {
                void store.moveEntries({ ids: selectedWeekIds, date, placement: { at: "bottom" } });
                exitWeekSelection();
              }}
              onCopySelected={(copyDates, at) => {
                void store.copyEntries({
                  ids: selectedWeekIds,
                  dates: copyDates,
                  placement: { at },
                });
                exitWeekSelection();
              }}
              onDeleteSelected={() => {
                void store.deleteEntries(selectedWeekIds);
                exitWeekSelection();
              }}
            />
          }
          week={
            <PlannerWeek
              days={days}
              tasks={snapshot.view.tasks}
              markedDate={markedDate}
              onMark={setMarkedDate}
              selection={weekSelection}
              handlers={handlers}
              indicators={dnd.indicators}
              entryMenu={entryMenu}
              onEntryMenuClose={() => setEntryMenu(null)}
            />
          }
          listHeader={
            <ListHeader
              onKindChange={props.onKindChange}
              showArchived={showArchived}
              onToggleArchived={toggleArchived}
              selectMode={listSelect.active}
              selected={selectedTasks}
              queueDate={markedDate}
              onSelectModeChange={setListSelectMode}
              onMoveUnder={() => setMoving(selectedTasks.map((task) => task.id))}
              canHideWeek={wide}
              weekHidden={weekHidden}
              onToggleWeek={toggleWeek}
            />
          }
          list={
            <TaskList
              tasks={list}
              loading={!snapshot.loaded}
              activeTasks={active}
              showArchived={showArchived}
              progress={progress}
              queueDate={markedDate}
              selectMode={listSelect.active}
              selectedIds={listSelect.ids}
              onSelectModeChange={setListSelectMode}
              onToggleSelected={toggle}
              indicator={dnd.indicators.list}
              moving={moving}
              onMovingChange={setMoving}
              centered={weekHidden}
            />
          }
        />
        <PlannerDragOverlay
          active={dnd.active}
          dropAnimation={dnd.dropAnimation}
          tasks={snapshot.view.tasks}
        />
      </DndContext>
      <PlannerWindows windows={openWindows} snapshot={snapshot} queueDate={markedDate} />
    </PlannerContext>
  );
}
