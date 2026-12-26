// Adapted from Up.computer (MIT), packages/tasks-web/src/bots/Bots.tsx (BotRow, SortableBotItem)
import { ContextMenu } from "@base-ui/react/context-menu";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { Papero } from "@t3tools/contracts/quack/paperi";
import { useGT, useMessages } from "gt-react";
import { PencilIcon, SettingsIcon } from "lucide-react";
import {
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";

import { resolveThreadLastVisitedAt, resolveThreadStatusPill } from "~/components/Sidebar.logic";
import { MenuItem, MenuPopup } from "~/components/ui/menu";
import { SidebarMenuItem } from "~/components/ui/sidebar";
import { toastManager } from "~/components/ui/toast";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import { useThreadShell } from "~/state/entities";
import { useAtomCommand } from "~/state/use-atom-command";
import { useUiStateStore } from "~/uiStateStore";
import { DuckImage, paperoDuckId } from "../PaperoDuck";
import { quackEnvironment } from "../state";
import {
  SIDEBAR_FACE_SLOT,
  SIDEBAR_LIST_ROW,
  SIDEBAR_LIST_ROW_ACTION,
  SIDEBAR_LIST_ROW_ACTIVE,
  SIDEBAR_LIST_ROW_REST,
  sidebarListRowTitleClassName,
} from "./sidebarParts";

/**
 * A row the pointer drags. The rename field keeps the pointer for selecting text, and
 * dnd-kit's sensor swallows the click that ends a drag, so a drop never opens the Papero.
 */
export function SortablePaperoItem(props: { readonly id: string; readonly children: ReactNode }) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.id,
  });
  return (
    <SidebarMenuItem
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && "relative z-20")}
      data-dragging={isDragging || undefined}
      onPointerDown={(event) => {
        if ((event.target as Element).closest("input") === null) listeners?.onPointerDown?.(event);
      }}
    >
      {props.children}
    </SidebarMenuItem>
  );
}

/** The status of the Papero's chat as its thread row would show it, or null while idle. */
function usePaperoChatStatus(environmentId: EnvironmentId, papero: Papero) {
  const ref = scopeThreadRef(environmentId, papero.threadId);
  const thread = useThreadShell(ref);
  const localLastVisitedAt = useUiStateStore(
    (state) => state.threadLastVisitedAtById[scopedThreadKey(ref)],
  );
  if (thread === null) return null;
  const lastVisitedAt = resolveThreadLastVisitedAt(thread.lastVisitedAt, localLastVisitedAt);
  return resolveThreadStatusPill({ thread: { ...thread, lastVisitedAt } });
}

/**
 * A Papero's sidebar row: duck face with its chat's status dot, name, and settings where a
 * thread row has "…". Double-click renames; right-click offers settings and rename.
 */
export function PaperoSidebarRow({
  environmentId,
  papero,
  active,
  onOpen,
  onSettings,
}: {
  readonly environmentId: EnvironmentId;
  readonly papero: Papero;
  readonly active: boolean;
  readonly onOpen: () => void;
  readonly onSettings: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const status = usePaperoChatStatus(environmentId, papero);
  const label = status ? m(status.label) : null;
  // Pulse marks Working and Connecting: both mean the agent is busy.
  const working = status?.pulse === true;
  const rename = useRenamePapero(environmentId, papero);
  const isRowEvent = (event: ReactMouseEvent | ReactKeyboardEvent) =>
    (event.target as Element).closest("button, input") === null;
  const nameClassName = sidebarListRowTitleClassName(active);
  return (
    <ContextMenu.Root disabled={rename.value !== null}>
      <ContextMenu.Trigger
        render={
          <div
            role="button"
            tabIndex={0}
            aria-current={active ? "page" : undefined}
            className={cn(
              SIDEBAR_LIST_ROW,
              active ? SIDEBAR_LIST_ROW_ACTIVE : SIDEBAR_LIST_ROW_REST,
              // Lifted under the pointer, as a dragged thread row is.
              "group-data-[dragging]/menu-item:bg-sidebar group-data-[dragging]/menu-item:shadow-lg",
            )}
            onClick={(event) => {
              if (isRowEvent(event)) onOpen();
            }}
            onDoubleClick={(event) => {
              if (rename.value !== null || !isRowEvent(event)) return;
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              rename.start();
            }}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return;
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              onOpen();
            }}
          >
            <span className={SIDEBAR_FACE_SLOT}>
              {/* Quack: a working agent gets a pulsing yellow ring, visible at a glance. */}
              {working ? (
                <span
                  aria-hidden
                  className="absolute -inset-0.5 rounded-md ring-2 ring-warning motion-safe:animate-status-pulse"
                />
              ) : null}
              <DuckImage duck={paperoDuckId(papero)} className="size-5" />
              {status ? (
                <span
                  aria-hidden
                  className={cn(
                    "absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-sidebar",
                    working ? "bg-warning" : status.dotClass,
                    status.pulse && "motion-safe:animate-status-pulse",
                  )}
                />
              ) : null}
            </span>
            {rename.value !== null ? (
              <RenameField rename={rename} />
            ) : label ? (
              <Tooltip>
                <TooltipTrigger render={<span className={nameClassName} />}>
                  {papero.name}
                </TooltipTrigger>
                <TooltipPopup side="top">{label}</TooltipPopup>
              </Tooltip>
            ) : (
              <span className={nameClassName}>{papero.name}</span>
            )}
            <button
              type="button"
              aria-label={gt`Settings for ${{ name: papero.name }}`}
              className={SIDEBAR_LIST_ROW_ACTION}
              onClick={onSettings}
            >
              <SettingsIcon />
            </button>
          </div>
        }
      />
      {/* A sibling of the row: clicks in the portaled menu do not bubble to the row. */}
      {/* No focus return on close, so Rename's field keeps the focus it takes. */}
      <MenuPopup align="start" sideOffset={2} finalFocus={false}>
        <MenuItem onClick={onSettings}>
          <SettingsIcon />
          {gt`Settings`}
        </MenuItem>
        <MenuItem onClick={rename.start}>
          <PencilIcon />
          {gt`Rename`}
        </MenuItem>
      </MenuPopup>
    </ContextMenu.Root>
  );
}

type Rename = ReturnType<typeof useRenamePapero>;

function useRenamePapero(environmentId: EnvironmentId, papero: Papero) {
  const gt = useGT();
  const update = useAtomCommand(quackEnvironment.updatePapero);
  const [value, setValue] = useState<string | null>(null);
  // Saving or cancelling removes the field, which can blur it once more.
  const done = useRef(false);
  const start = () => {
    done.current = false;
    setValue(papero.name);
  };
  const cancel = () => {
    done.current = true;
    setValue(null);
  };
  const commit = (name: string) => {
    cancel();
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      toastManager.add({ type: "warning", title: gt`Duck name cannot be empty` });
      return;
    }
    if (trimmed !== papero.name)
      void update({ environmentId, input: { id: papero.id, name: trimmed } });
  };
  return { value, setValue, start, cancel, commit, done };
}

function RenameField({ rename }: { readonly rename: Rename }) {
  const gt = useGT();
  const value = rename.value ?? "";
  return (
    <input
      autoFocus
      value={value}
      maxLength={80}
      aria-label={gt`Duck name`}
      onChange={(event) => rename.setValue(event.target.value)}
      onFocus={(event) => event.currentTarget.select()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === "Enter") {
          event.preventDefault();
          rename.commit(value);
        } else if (event.key === "Escape") {
          event.preventDefault();
          rename.cancel();
        }
      }}
      onBlur={() => {
        if (!rename.done.current) rename.commit(value);
      }}
      className="min-w-0 flex-1 rounded-sm border border-input bg-card px-1 text-sm text-card-foreground outline-none focus:border-foreground"
    />
  );
}
