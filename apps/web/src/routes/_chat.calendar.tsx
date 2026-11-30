import { createFileRoute } from "@tanstack/react-router";

import { CalendarPage } from "../quack/CalendarPage";

export const Route = createFileRoute("/_chat/calendar")({ component: CalendarPage });
