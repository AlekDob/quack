import { createFileRoute, redirect } from "@tanstack/react-router";

// Tasks are notes now: the planner is the Notes page's Task tab; old links land there.
export const Route = createFileRoute("/_chat/tasks")({
  beforeLoad: () => {
    throw redirect({ to: "/notes", search: { view: "tasks" }, replace: true });
  },
});
