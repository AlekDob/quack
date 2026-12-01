import * as Layer from "effect/Layer";

import * as Notes from "./NotesService.ts";
import * as Paperi from "./PaperiService.ts";
import * as Planner from "./PlannerService.ts";

/** Paperi, the planner and Notes, built once and shared by WebSocket clients and MCP tools. */
export const layer = Layer.mergeAll(Paperi.layer, Planner.layer).pipe(
  Layer.provideMerge(Notes.layer),
);
