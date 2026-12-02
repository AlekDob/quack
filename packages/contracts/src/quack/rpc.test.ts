import { describe, expect, it } from "vite-plus/test";

import { AuthOrchestrationOperateScope } from "../auth.ts";
import { clientRpcRequiredScopes } from "../clientRpcPermissions.ts";
import { WsRpcGroup } from "../rpc.ts";
import { QUACK_RPC_SCOPES, QUACK_WS_METHODS, QUACK_WS_RPCS } from "./rpc.ts";

describe("Quack RPC methods", () => {
  it("are all in the WebSocket group with a declared scope", () => {
    const methods = Object.values(QUACK_WS_METHODS);
    expect(QUACK_WS_RPCS.map((rpc) => rpc._tag).toSorted()).toEqual(methods.toSorted());
    expect(methods.filter((method) => !WsRpcGroup.requests.has(method))).toEqual([]);
    expect(Object.keys(QUACK_RPC_SCOPES).toSorted()).toEqual(methods.toSorted());
  });

  it("make clients check operate access before every write", () => {
    expect(clientRpcRequiredScopes(QUACK_WS_METHODS.tasksCreate, undefined)).toEqual([
      AuthOrchestrationOperateScope,
    ]);
    expect(clientRpcRequiredScopes(QUACK_WS_METHODS.tasksSubscribe, undefined)).toEqual([]);
  });
});
