import { createFileRoute, redirect } from "@tanstack/react-router";

// Tasks are notes: the planner is Brain's Task view, and old links land there.
export const Route = createFileRoute("/_chat/tasks")({
  beforeLoad: () => {
    throw redirect({ to: "/notes", search: { view: "tasks" }, replace: true });
  },
});
