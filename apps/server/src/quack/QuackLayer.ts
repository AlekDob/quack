import * as Layer from "effect/Layer";

import * as Paperi from "./PaperiService.ts";
import * as Planner from "./PlannerService.ts";

/** Paperi and the planner, built once and shared by WebSocket clients and MCP tools. */
export const layer = Layer.mergeAll(Paperi.layer, Planner.layer);
