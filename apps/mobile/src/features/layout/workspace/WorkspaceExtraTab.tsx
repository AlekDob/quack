import type { ReactNode } from "react";
import { NativeStackScreenOptions } from "../../../native/StackHeader";
import { QuackScreen } from "../../quack/QuackScreen";
import { UsageRouteScreen } from "../../usage/UsageRouteScreen";
import { WorkflowsScreen } from "../../workflows/WorkflowsScreen";
import type { WorkspacePageTab } from "./workspace-tabs-state";

export function WorkspaceExtraTab(props: {
  readonly tab: WorkspacePageTab;
  readonly headerTrailing?: ReactNode;
}) {
  return (
    <>
      <NativeStackScreenOptions options={{ headerSearchBarOptions: undefined }} />
      {props.tab === "workflows" ? (
        <WorkflowsScreen />
      ) : props.tab === "quack" ? (
        <QuackScreen />
      ) : (
        <UsageRouteScreen workspace headerTrailing={props.headerTrailing} />
      )}
    </>
  );
}
