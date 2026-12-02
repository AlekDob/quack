import { createFileRoute } from "@tanstack/react-router";

import { PaperoPage, type PaperiSearch } from "../quack/paperi/PaperoPage";

export const Route = createFileRoute("/_chat/paperi")({
  validateSearch: (raw: Record<string, unknown>): PaperiSearch =>
    typeof raw.id === "string" && raw.id ? { id: raw.id.slice(0, 200) } : {},
  component: PaperoPage,
});
