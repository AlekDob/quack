import { useAtomValue } from "@effect/atom-react";
import { toServerClock } from "@t3tools/client-runtime/clock";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { part, plural, useGT } from "gt-react-native";
import { PlatformColor } from "react-native";

import * as Dialog from "../../components/ui/Dialog";
import { Toolbar } from "../../components/ui/Toolbar";
import { readEnvironmentScope } from "../../state/session";
import { threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import {
  allThreadsSelected,
  planThreadBulkAction,
  selectedThreads,
  threadAllowsBulkAction,
  type ThreadBulkAction,
} from "./thread-selection";
import {
  endThreadSelection,
  threadSelectionAtom,
  toggleAllThreadsSelected,
} from "./thread-selection-store";
import { useThreadListActions } from "./useThreadListActions";

const DESTRUCTIVE_TINT = PlatformColor("systemRed");

const planFor = (threads: ReadonlyArray<EnvironmentThreadShell>, action: ThreadBulkAction) =>
  planThreadBulkAction(threads, (thread) =>
    threadAllowsBulkAction(
      thread,
      action,
      readEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope),
    ),
  );

/**
 * Quack: the iOS header and bottom toolbar of the thread list's Mail-style Edit mode. Each
 * selected thread goes through its own environment's command; threads whose connection cannot
 * change them are skipped and counted.
 */
export function ThreadSelectionToolbar() {
  const gt = useGT();
  const selection = useAtomValue(threadSelectionAtom);
  const { archiveThread, deleteThread } = useThreadListActions();
  const visitThread = useAtomCommand(threadEnvironment.visit, { reportFailure: false });
  const markThreadUnread = useAtomCommand(threadEnvironment.markUnread, { reportFailure: false });
  const threads = selection === null ? [] : selectedThreads(selection);
  const allSelected = selection !== null && allThreadsSelected(selection);

  const apply = (action: ThreadBulkAction, thread: EnvironmentThreadShell) => {
    const { environmentId } = thread;
    if (action === "read") {
      const visitedAt = new Date(toServerClock(environmentId, Date.now())).toISOString();
      void visitThread({ environmentId, input: { threadId: thread.id, visitedAt } });
    } else if (action === "unread") {
      void markThreadUnread({ environmentId, input: { threadId: thread.id } });
    } else if (action === "archive") {
      void archiveThread(thread);
    } else {
      deleteThread(thread);
    }
  };
  const run = (action: ThreadBulkAction) => {
    const plan = planFor(threads, action);
    const perform = () => {
      for (const thread of plan.targets) apply(action, thread);
      endThreadSelection();
      if (plan.skipped === 0) return;
      Dialog.alert(
        gt`Some threads were skipped`,
        gt`${plural(
          { count: plan.skipped },
          {
            one: part`${{ count: plan.skipped }} thread was skipped: its connection cannot change threads.`,
            other: part`${{ count: plan.skipped }} threads were skipped: their connection cannot change threads.`,
          },
        )}`,
      );
    };
    if (action !== "delete" || plan.targets.length < 2) return perform();
    Dialog.confirm({
      title: gt`Delete ${{ count: plan.targets.length }} threads?`,
      message: gt`They will be permanently deleted, including their terminal history.`,
      confirmText: gt({ context: "verb, confirms deleting a thread" })`Delete`,
      destructive: true,
      onConfirm: perform,
    });
  };
  const unavailable = (action: ThreadBulkAction) => planFor(threads, action).targets.length === 0;

  return (
    <>
      <Toolbar placement="left">
        <Toolbar.Button
          label={allSelected ? gt`Deselect All` : gt`Select All`}
          accessibilityLabel={allSelected ? gt`Deselect all threads` : gt`Select all threads`}
          onPress={toggleAllThreadsSelected}
        />
      </Toolbar>
      <Toolbar placement="right">
        <Toolbar.Button
          label={gt({ context: "button, leaves thread selection" })`Done`}
          accessibilityLabel={gt`Stop selecting threads`}
          variant="done"
          // Beside the vertical tab bar the bottom actions join this bar; Done must not overflow.
          visibilityPriority="high"
          onPress={endThreadSelection}
        />
      </Toolbar>
      <Toolbar placement="bottom">
        <Toolbar.Menu
          title={gt({ context: "button, marks selected threads as read or unread" })`Mark`}
          accessibilityLabel={gt`Mark selected threads`}
          disabled={unavailable("read") && unavailable("unread")}
        >
          <Toolbar.MenuAction
            icon="envelope.open"
            disabled={unavailable("read")}
            onPress={() => run("read")}
          >
            {gt`Mark as Read`}
          </Toolbar.MenuAction>
          <Toolbar.MenuAction
            icon="envelope.badge"
            disabled={unavailable("unread")}
            onPress={() => run("unread")}
          >
            {gt`Mark as Unread`}
          </Toolbar.MenuAction>
        </Toolbar.Menu>
        <Toolbar.Spacer flexible />
        <Toolbar.Button
          label={gt({ context: "verb, thread action" })`Archive`}
          accessibilityLabel={gt`Archive selected threads`}
          disabled={unavailable("archive")}
          onPress={() => run("archive")}
        />
        <Toolbar.Spacer flexible />
        <Toolbar.Button
          label={gt({ context: "verb, swipe action that deletes a thread" })`Delete`}
          accessibilityLabel={gt`Delete selected threads`}
          disabled={unavailable("delete")}
          tintColor={DESTRUCTIVE_TINT}
          onPress={() => run("delete")}
        />
      </Toolbar>
    </>
  );
}
