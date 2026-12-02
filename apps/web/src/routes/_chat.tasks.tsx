import { createFileRoute } from "@tanstack/react-router";

import { PlannerView } from "../quack/planner/ui/PlannerView";

export const Route = createFileRoute("/_chat/tasks")({ component: PlannerView });
