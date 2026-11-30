import { createFileRoute } from "@tanstack/react-router";

import { PaperiPage, type PaperiSearch } from "../quack/PaperiPage";

export const Route = createFileRoute("/_chat/paperi")({
  validateSearch: (raw: Record<string, unknown>): PaperiSearch =>
    typeof raw.id === "string" && raw.id ? { id: raw.id.slice(0, 200) } : {},
  component: PaperiPage,
});
