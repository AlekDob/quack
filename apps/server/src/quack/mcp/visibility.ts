import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
// oxlint-disable-next-line t3code/no-raw-mcp-registration -- registers nothing: only hides Papero tools outside a Papero's chat
import { McpServer } from "effect/ai";

import * as McpInvocationContext from "../../mcp/McpInvocationContext.ts";
import * as Paperi from "../PaperiService.ts";
import { PAPERO_ONLY_TOOLS } from "./tools.ts";

/** Memory and history tools are listed only in a Papero's own chat; handlers refuse them elsewhere too. */
export const layer = McpServer.visibility(
  Effect.map(Paperi.PaperiService, (paperi) =>
    // Untraced: it runs once per tool on every list request.
    Effect.fnUntraced(function* ({ target }: McpServer.MiddlewareOptions) {
      if (!PAPERO_ONLY_TOOLS.has(target)) return true;
      const scope = yield* Effect.serviceOption(McpInvocationContext.McpInvocationContext);
      const threadId = Option.getOrUndefined(scope)?.thread?.threadId;
      if (threadId === undefined) return false;
      return yield* paperi.forThread(threadId).pipe(
        Effect.map((papero) => papero !== undefined),
        Effect.orElseSucceed(() => false),
      );
    }),
  ),
  { global: true },
);
