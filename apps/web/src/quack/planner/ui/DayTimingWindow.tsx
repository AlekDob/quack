// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/WeekQueue.tsx (DayTimingWindow)
import { useGT } from "gt-react";
import { Trash2Icon, XIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import type { PlannerEntry, PlannerTask } from "../data/plannerData.ts";
import type { WindowPosition } from "../windows/windowStore.ts";
import { FloatingWindow } from "./FloatingWindow.tsx";
import { IconAction } from "./IconAction.tsx";
import { usePlanner } from "./plannerContext.ts";
import { DurationField, TimeField } from "./TimeField.tsx";

/** A day's "Set time & duration": every entry of one day with its time and duration. */
export function DayTimingWindow(props: {
  readonly entries: readonly PlannerEntry[];
  readonly tasks: ReadonlyMap<string, PlannerTask>;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const { store } = usePlanner();
  const [position, setPosition] = useState<WindowPosition | undefined>();
  return (
    <FloatingWindow
      width={580}
      zIndex={45}
      position={position}
      onFocus={() => undefined}
      onMove={setPosition}
      onDismiss={props.onClose}
      header={
        <>
          <h2 className="min-w-0 flex-1 truncate pt-1 text-base font-semibold text-foreground">
            {gt("Set time & duration")}
          </h2>
          <IconAction label={gt("Close")} variant="outline" size="icon-sm" onClick={props.onClose}>
            <XIcon />
          </IconAction>
        </>
      }
    >
      {props.entries.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {gt("No entries on this day.")}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                {gt("Entry", { $context: "column header: a planned day entry" })}
              </TableHead>
              <TableHead>{gt("Start time")}</TableHead>
              <TableHead>{gt("Duration")}</TableHead>
              <TableHead>
                <span className="sr-only">{gt("Delete")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {props.entries.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="max-w-40">
                  <span className="block truncate">{props.tasks.get(entry.taskId)?.title}</span>
                </TableCell>
                <TableCell className="w-32">
                  <TimeField
                    key={entry.startTime ?? ""}
                    value={entry.startTime ?? ""}
                    onChange={(value) => {
                      const startTime = value || null;
                      if (startTime !== entry.startTime)
                        void store.updateEntry({ id: entry.id, startTime });
                    }}
                  />
                </TableCell>
                <TableCell className="w-36">
                  <DurationField
                    value={entry.durationMinutes}
                    onChange={(durationMinutes) =>
                      void store.updateEntry({ id: entry.id, durationMinutes })
                    }
                  />
                </TableCell>
                <TableCell>
                  <Button
                    size="icon-xs"
                    variant="ghost-destructive"
                    aria-label={gt("Delete entry")}
                    onClick={() => void store.deleteEntries([entry.id])}
                  >
                    <Trash2Icon />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </FloatingWindow>
  );
}
