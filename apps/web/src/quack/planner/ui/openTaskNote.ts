import { useNavigate } from "@tanstack/react-router";

import type { PlannerTask } from "../data/plannerData.ts";

/** A task is a note: this opens it in Brain. */
export function useOpenTaskNote() {
  const navigate = useNavigate();
  return (task: PlannerTask) => {
    if (task.notePath) void navigate({ to: "/notes", search: { path: task.notePath } });
  };
}
