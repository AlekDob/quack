import { useNavigate } from "@tanstack/react-router";

import { noteTarget } from "../../notes/lib/routes.ts";
import type { PlannerTask } from "../data/plannerData.ts";

/** A task is a note: this opens it on the Notes page. */
export function useOpenTaskNote() {
  const navigate = useNavigate();
  return (task: PlannerTask) => {
    if (task.notePath) void navigate({ to: "/notes", search: noteTarget(task.notePath) });
  };
}
