import { msg, useMessages } from "gt-react-native";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenScrollView } from "../../components/ui/ScreenScrollView";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { useContentTopInset } from "../../components/ui/useBarInset";
import { QuackNotes } from "./notes/QuackNotes";
import { PaperiList } from "./paperi/PaperiList";
import { PlannerWeek } from "./planner/PlannerWeek";
import { TaskQueue } from "./planner/TaskQueue";

type QuackSection = "paperi" | "tasks" | "calendar" | "notes";

const SECTIONS = [
  { value: "paperi", label: msg("Paperi", { $context: "Quack section, the person's bots" }) },
  { value: "tasks", label: msg("Tasks", { $context: "Quack section, the person's to-do list" }) },
  { value: "calendar", label: msg("Calendar", { $context: "Quack section, the planner week" }) },
  { value: "notes", label: msg("Notes", { $context: "Quack section, the person's notes" }) },
] as const satisfies ReadonlyArray<{ readonly value: QuackSection; readonly label: string }>;

/**
 * The Quack tab: one place for Paperi, tasks, calendar and notes, picked from a segmented control
 * so the phone's tab bar keeps a single slot for all four.
 */
export function QuackScreen() {
  const m = useMessages();
  const insets = useSafeAreaInsets();
  const topInset = useContentTopInset();
  const [section, setSection] = useState<QuackSection>("paperi");
  const picker = (
    <View className="px-5 pb-2 pt-3">
      <SegmentedControl
        options={SECTIONS.map((option) => ({ ...option, label: m(option.label) }))}
        selected={section}
        onSelect={setSection}
        role="tab"
      />
    </View>
  );
  // Notes is a WebView that scrolls on its own, so it cannot sit inside the scroll view.
  if (section === "notes") {
    return (
      <View className="flex-1" style={{ paddingTop: topInset, paddingBottom: insets.bottom + 96 }}>
        {picker}
        <QuackNotes />
      </View>
    );
  }
  return (
    <ScreenScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
    >
      {picker}
      {SECTION_VIEWS[section]}
    </ScreenScrollView>
  );
}

const SECTION_VIEWS: Record<QuackSection, ReactNode> = {
  paperi: <PaperiList />,
  tasks: <TaskQueue />,
  calendar: <PlannerWeek />,
  notes: null,
};
