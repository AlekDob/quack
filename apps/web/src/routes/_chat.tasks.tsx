import { createFileRoute } from "@tanstack/react-router";

import { TasksPage } from "../quack/TasksPage";

export const Route = createFileRoute("/_chat/tasks")({ component: TasksPage });
