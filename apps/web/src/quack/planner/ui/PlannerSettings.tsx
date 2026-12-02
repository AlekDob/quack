// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/WeekHeader.tsx (PlannerSettings)
import { msg, useGT, useMessages } from "gt-react";
import { useId } from "react";

import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import type { PlannerPreferences } from "../data/preferences.ts";
import { formatDuration } from "@t3tools/shared/planner/time";
import { usePlanner } from "./plannerContext.ts";

/** By `Date.getDay`, Sunday first. */
const WEEKDAYS = [
  msg("Sunday"),
  msg("Monday"),
  msg("Tuesday"),
  msg("Wednesday"),
  msg("Thursday"),
  msg("Friday"),
  msg("Saturday"),
];
const DEFAULT_DURATIONS = [15, 20, 30, 45, 60, 90, 120];

function DurationSelect(props: {
  readonly label: string;
  readonly value: number;
  readonly onChange: (minutes: number) => void;
}) {
  const m = useMessages();
  return (
    <div className="flex flex-col gap-1.5">
      <Label>{props.label}</Label>
      <Select
        value={String(props.value)}
        onValueChange={(value) => {
          if (value !== null) props.onChange(Number(value));
        }}
      >
        <SelectTrigger size="sm">
          <SelectValue>{formatDuration(props.value, m)}</SelectValue>
        </SelectTrigger>
        <SelectPopup>
          {[...new Set([...DEFAULT_DURATIONS, props.value])]
            .toSorted((a, b) => a - b)
            .map((minutes) => (
              <SelectItem key={minutes} value={String(minutes)}>
                {formatDuration(minutes, m)}
              </SelectItem>
            ))}
        </SelectPopup>
      </Select>
    </div>
  );
}

/** The planner's view preferences, per device: a popover in the week header's menu. */
export function PlannerSettings(props: {
  readonly onChange: (patch: Partial<PlannerPreferences>) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const id = useId();
  const { preferences } = usePlanner();
  return (
    <Popover>
      <PopoverTrigger render={<Button size="sm" variant="ghost" className="justify-start" />}>
        {gt("Settings")}
      </PopoverTrigger>
      <PopoverPopup align="end" side="left" width="sm">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label>{gt("Week starts on")}</Label>
            <Select
              value={String(preferences.weekStartDay)}
              onValueChange={(value) => {
                if (value !== null) props.onChange({ weekStartDay: Number(value) });
              }}
            >
              <SelectTrigger size="sm">
                <SelectValue>{m(WEEKDAYS[preferences.weekStartDay])}</SelectValue>
              </SelectTrigger>
              <SelectPopup>
                {WEEKDAYS.map((day, index) => (
                  <SelectItem key={day} value={String(index)}>
                    {m(day)}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </div>
          <DurationSelect
            label={gt("Default task duration")}
            value={preferences.defaultTaskDuration}
            onChange={(defaultTaskDuration) => props.onChange({ defaultTaskDuration })}
          />
          <DurationSelect
            label={gt("Default routine duration")}
            value={preferences.defaultRoutineDuration}
            onChange={(defaultRoutineDuration) => props.onChange({ defaultRoutineDuration })}
          />
          <div className="flex flex-col gap-1.5">
            <Label>{gt("Card style")}</Label>
            <ToggleGroup
              value={[preferences.cardStyle]}
              onValueChange={(value) => {
                const next = value[0];
                if (next === "classic" || next === "modern") props.onChange({ cardStyle: next });
              }}
            >
              <ToggleGroupItem value="classic">
                {gt("Classic", { $context: "card style" })}
              </ToggleGroupItem>
              <ToggleGroupItem value="modern">
                {gt("Modern", { $context: "card style" })}
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>{gt("Calendar slot height")}</Label>
            <ToggleGroup
              value={[String(preferences.slotHeight)]}
              onValueChange={(value) => {
                const next = Number(value[0]);
                if (next) props.onChange({ slotHeight: next });
              }}
            >
              {[10, 15, 20, 30].map((height) => (
                <ToggleGroupItem key={height} value={String(height)}>
                  {height}px
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor={`${id}-progress`}>{gt("Show schedule counters")}</Label>
            <Switch
              id={`${id}-progress`}
              checked={preferences.showProgress}
              onCheckedChange={(checked) => props.onChange({ showProgress: checked })}
            />
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  );
}
