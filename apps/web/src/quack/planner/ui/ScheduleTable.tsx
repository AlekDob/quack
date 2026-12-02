// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/ScheduleTable.tsx
import { msg, useGT, useLocale, useMessages } from "gt-react";
import { useId, useState } from "react";

import { PlusIcon, Trash2Icon } from "lucide-react";

import { Button } from "~/components/ui/button";
import { Calendar } from "~/components/ui/calendar";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { Label } from "~/components/ui/label";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { Skeleton } from "~/components/ui/skeleton";
import type { PlannerEntry } from "../data/plannerData.ts";
import { dateKeyOf, dateOfKey } from "@t3tools/shared/planner/dates";
import { formatDuration, formatTime } from "@t3tools/shared/planner/time";
import { usePlanner } from "./plannerContext.ts";
import { DurationField, TimeField } from "./TimeField.tsx";

type EntryStatus = PlannerEntry["status"];

type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
const PAGE = 10;
const STATUS_LABELS: Record<EntryStatus, string> = {
  open: msg("Not done"),
  done: msg("Done", { $context: "status of a planned day entry" }),
  skipped: msg("Skipped"),
};

function formatEntryDate(key: string, today: string, locale: string) {
  const date = dateOfKey(key);
  return date.toLocaleDateString(locale, {
    day: "2-digit",
    month: "long",
    ...(date.getFullYear() === dateOfKey(today).getFullYear() ? {} : { year: "numeric" }),
  });
}

function TimeCell(props: { readonly entry: PlannerEntry }) {
  const gt = useGT();
  const locale = useLocale();
  const { store } = usePlanner();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(props.entry.startTime ?? "");
  const save = () => {
    setOpen(false);
    const startTime = value || null;
    if (startTime !== props.entry.startTime)
      void store.updateEntry({ id: props.entry.id, startTime });
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setValue(props.entry.startTime ?? "");
      }}
    >
      <PopoverTrigger render={<Button size="xs" variant="ghost" />}>
        {props.entry.startTime
          ? formatTime(props.entry.startTime, locale)
          : gt("Set", { $context: "button that sets a missing value" })}
      </PopoverTrigger>
      <PopoverPopup align="start" padding="compact">
        <form
          className="flex w-44 flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <TimeField value={value} onChange={setValue} autoFocus />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              {gt("Cancel")}
            </Button>
            <Button size="sm" type="submit">
              {gt("Save")}
            </Button>
          </div>
        </form>
      </PopoverPopup>
    </Popover>
  );
}

function DurationCell(props: { readonly entry: PlannerEntry }) {
  const gt = useGT();
  const m = useMessages();
  const { store } = usePlanner();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button size="xs" variant="ghost" />}>
        {props.entry.durationMinutes !== null
          ? formatDuration(props.entry.durationMinutes, m)
          : gt("Set", { $context: "button that sets a missing value" })}
      </PopoverTrigger>
      <PopoverPopup align="start" padding="compact">
        <div className="w-44">
          <DurationField
            value={props.entry.durationMinutes}
            onChange={(durationMinutes) =>
              void store.updateEntry({ id: props.entry.id, durationMinutes })
            }
          />
        </div>
      </PopoverPopup>
    </Popover>
  );
}

function DateCell(props: { readonly entry: PlannerEntry }) {
  const locale = useLocale();
  const { store, preferences, today } = usePlanner();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button size="xs" variant="ghost" />}>
        {formatEntryDate(props.entry.date, today, locale)}
      </PopoverTrigger>
      <PopoverPopup align="start">
        <Calendar
          mode="single"
          selected={dateOfKey(props.entry.date)}
          defaultMonth={dateOfKey(props.entry.date)}
          weekStartsOn={preferences.weekStartDay as Weekday}
          captionLayout="dropdown"
          onSelect={(date) => {
            setOpen(false);
            if (!date) return;
            const target = dateKeyOf(date);
            if (target !== props.entry.date)
              void store.moveEntries({ ids: [props.entry.id], date: target });
          }}
        />
      </PopoverPopup>
    </Popover>
  );
}

function AddEntryDialog(props: {
  readonly taskId: string;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const gt = useGT();
  const { store, preferences } = usePlanner();
  const id = useId();
  const [date, setDate] = useState<Date | undefined>();
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState<number | null>(null);
  const close = () => {
    props.onOpenChange(false);
    setDate(undefined);
    setTime("");
    setDuration(null);
  };
  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{gt("Add to the schedule")}</DialogTitle>
          <DialogDescription>
            {gt("Pick a day, and a time and duration if the task has them.")}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <div className="flex flex-wrap gap-4">
            <Calendar
              mode="single"
              selected={date}
              weekStartsOn={preferences.weekStartDay as Weekday}
              captionLayout="dropdown"
              onSelect={setDate}
            />
            <div className="flex w-44 flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-time`}>{gt("Time (optional)")}</Label>
                <TimeField id={`${id}-time`} value={time} onChange={setTime} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>{gt("Duration")}</Label>
                <DurationField value={duration} onChange={setDuration} />
              </div>
            </div>
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {gt("Cancel")}
          </Button>
          <Button
            disabled={!date}
            onClick={() => {
              if (!date) return;
              void store.addEntries({
                taskIds: [props.taskId],
                date: dateKeyOf(date),
                ...(time ? { startTime: time } : {}),
                ...(duration !== null ? { durationMinutes: duration } : {}),
              });
              close();
            }}
          >
            {gt("Add")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

/**
 * The detail window's schedule view: every entry of the task with its date,
 * time, duration and status, editable in place. Only entries from 30 days
 * back to 31 days ahead are loaded.
 */
export function ScheduleTable(props: {
  readonly taskId: string;
  readonly entries: readonly PlannerEntry[] | undefined;
}) {
  const gt = useGT();
  const m = useMessages();
  const { store } = usePlanner();
  const [visible, setVisible] = useState(PAGE);
  const [adding, setAdding] = useState(false);
  const entries = props.entries ?? [];
  const shown = entries.slice(0, visible);
  const remaining = entries.length - shown.length;
  return (
    <div className="flex flex-col gap-2">
      {props.entries === undefined ? (
        <div role="status" aria-label={gt("Loading the schedule")} className="flex flex-col gap-2">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : entries.length === 0 ? (
        <div className="flex justify-center py-6">
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <PlusIcon />
            {gt("Add first entry")}
          </Button>
        </div>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{gt("Date")}</TableHead>
                <TableHead>{gt("Start", { $context: "column header: start time" })}</TableHead>
                <TableHead>{gt("Duration")}</TableHead>
                <TableHead>{gt("Status")}</TableHead>
                <TableHead>
                  <span className="sr-only">{gt("Delete")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>
                    <DateCell entry={entry} />
                  </TableCell>
                  <TableCell>
                    <TimeCell entry={entry} />
                  </TableCell>
                  <TableCell>
                    <DurationCell entry={entry} />
                  </TableCell>
                  <TableCell>
                    <Select
                      value={entry.status}
                      onValueChange={(status) => {
                        if (status && status !== entry.status)
                          void store.updateEntry({ id: entry.id, status });
                      }}
                    >
                      <SelectTrigger size="xs" variant="ghost" className="w-28 min-w-0">
                        <SelectValue>{m(STATUS_LABELS[entry.status])}</SelectValue>
                      </SelectTrigger>
                      <SelectPopup>
                        {(Object.keys(STATUS_LABELS) as EntryStatus[]).map((status) => (
                          <SelectItem key={status} value={status}>
                            {m(STATUS_LABELS[status])}
                          </SelectItem>
                        ))}
                      </SelectPopup>
                    </Select>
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
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <PlusIcon />
            {gt("Add entry")}
          </Button>
          {remaining > 0 ? (
            <Button size="sm" variant="ghost" onClick={() => setVisible((count) => count + PAGE)}>
              {gt("Load more ({count})", { count: remaining })}
            </Button>
          ) : null}
        </>
      )}
      <AddEntryDialog taskId={props.taskId} open={adding} onOpenChange={setAdding} />
    </div>
  );
}
