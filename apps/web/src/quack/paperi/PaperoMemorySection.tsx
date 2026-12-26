// Adapted from Up.computer (MIT), packages/tasks-web/src/bots/BotPage.tsx (MemorySections, MemoryEntry)
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  PAPERO_MEMORY_LIMIT,
  paperoMemoryContext,
  type Papero,
  type PaperoMemory,
} from "@t3tools/contracts/quack/paperi";
import { part, plural, useGT, useMessages } from "gt-react";
import { InfoIcon, XIcon } from "lucide-react";
import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";

import { SettingsRow, SettingsSection } from "~/components/settings/settingsLayout";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Skeleton } from "~/components/ui/skeleton";
import { Textarea } from "~/components/ui/textarea";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { cn, randomUUID } from "~/lib/utils";
import { ensureLocalApi } from "~/localApi";
import { useEnvironmentQuery } from "~/state/query";
import { useAtomCommand } from "~/state/use-atom-command";
import { formatRelativeTimeLabel } from "@t3tools/client-runtime/relative-time";
import { quackEnvironment } from "../state";

/** The Papero's memory, null until the first read returns. */
export function usePaperoMemory(environmentId: EnvironmentId, papero: Papero) {
  const query = useEnvironmentQuery(
    quackEnvironment.paperoMemory({ environmentId, input: { id: papero.id } }),
    useMessages(),
  );
  return query.data?.entries ?? null;
}

export function PaperoMemorySection({
  environmentId,
  papero,
}: {
  readonly environmentId: EnvironmentId;
  readonly papero: Papero;
}) {
  const gt = useGT();
  const entries = usePaperoMemory(environmentId, papero);
  const remember = useAtomCommand(quackEnvironment.rememberForPapero);
  const forget = useAtomCommand(quackEnvironment.forgetForPapero);
  const save = (id: string, text: string) =>
    void remember({ environmentId, input: { paperoId: papero.id, id, text } });
  // The same selection the server makes for the chat, so the marks match its context.
  const context = paperoMemoryContext(entries ?? []);
  const inContext = new Set(context.selected.map((entry) => entry.id));
  const outside = context.entries.length - context.selected.length;
  const confirmDelete = (entry: PaperoMemory) => {
    const text = entry.text.length > 200 ? `${entry.text.slice(0, 199)}…` : entry.text;
    void ensureLocalApi()
      .dialogs.confirm(gt`Delete this memory?\n${{ text }}`, { variant: "destructive" })
      .then((confirmed) => {
        if (confirmed) void forget({ environmentId, input: { paperoId: papero.id, id: entry.id } });
      });
  };
  return (
    <SettingsSection
      title={gt`Memory`}
      titleAction={
        <InfoTip label={gt`About memory`}>
          {gt`Up to ${{ limit: PAPERO_MEMORY_LIMIT }} facts the duck saves in its chat. The chat's context holds what fits, your facts first, and the duck reads the rest when needed. It cannot change or forget facts you wrote.`}
        </InfoTip>
      }
    >
      {outside > 0 ? (
        <p className="px-3 pt-3 pb-1 text-xs text-muted-foreground sm:px-4">
          {gt`${{ outside }} of ${plural({ count: context.entries.length }, { one: part`${{ count: context.entries.length }} fact`, other: part`${{ count: context.entries.length }} facts` })} ${plural({ outside }, { one: "doesn't fit the chat's context. The duck can still look it up.", other: "don't fit the chat's context. The duck can still look them up." })}`}
        </p>
      ) : null}
      {entries === null ? (
        <div role="status" aria-label={gt`Loading the memory`} className="grid gap-2 p-3 sm:p-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : (
        context.entries.map((entry) => (
          <MemoryEntry
            key={`${entry.id}:${entry.updatedAt}`}
            entry={entry}
            inContext={inContext.has(entry.id)}
            onSave={(text) => save(entry.id, text)}
            onDelete={() => confirmDelete(entry)}
          />
        ))
      )}
      {entries?.length === 0 ? (
        <p className="px-3 py-3 text-sm text-muted-foreground sm:px-4">
          {gt`No memories yet. Add one below, or say “Remember: …” in the chat.`}
        </p>
      ) : null}
      <SettingsRow title={gt`New memory`}>
        <MemoryAddField onAdd={(text) => save(`user-${randomUUID().slice(0, 8)}`, text)} />
      </SettingsRow>
    </SettingsSection>
  );
}

function InfoTip({ label, children }: { readonly label: string; readonly children: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        delay={200}
        render={
          <Button size="icon-micro" variant="ghost-muted" aria-label={label}>
            <InfoIcon className="size-3.5" />
          </Button>
        }
      />
      <TooltipPopup side="top">{children}</TooltipPopup>
    </Tooltip>
  );
}

function MemoryAddField({ onAdd }: { readonly onAdd: (text: string) => void }) {
  const gt = useGT();
  const [text, setText] = useState("");
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const fact = text.trim();
    if (fact === "") return;
    setText("");
    onAdd(fact);
  };
  return (
    <form onSubmit={submit} className="flex gap-2 pt-1 pb-2">
      <Input
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={gt`A fact the duck should always know`}
        maxLength={2000}
      />
      <Button type="submit" variant="outline" disabled={text.trim() === ""}>
        {gt`Add`}
      </Button>
    </form>
  );
}

/** Enter or leaving the field saves; Shift+Enter starts a new line; Escape cancels. */
function handleMemoryKey(
  event: ReactKeyboardEvent<HTMLTextAreaElement>,
  onSave: () => void,
  onCancel: () => void,
) {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    onCancel();
  } else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
    event.preventDefault();
    onSave();
  }
}

/** One fact: click the text to edit it in place; delete shows on hover. */
function MemoryEntry({
  entry,
  inContext,
  onSave,
  onDelete,
}: {
  readonly entry: PaperoMemory;
  /** Facts past the context budget reach the Papero only when it looks them up. */
  readonly inContext: boolean;
  readonly onSave: (text: string) => void;
  readonly onDelete: () => void;
}) {
  const gt = useGT();
  const [text, setText] = useState<string | null>(null);
  // Saving or cancelling removes the field, which can blur it once more.
  const open = useRef(false);
  const editing = text !== null;
  const close = (save: boolean) => {
    if (!open.current) return;
    open.current = false;
    const value = text?.trim() ?? "";
    setText(null);
    if (save && value !== "" && value !== entry.text) onSave(value);
  };
  const messages = useMessages();
  const owner = entry.owner === "user" ? gt`You` : gt`Duck`;
  return (
    <div
      className={cn(
        "group/memory flex items-start gap-3 px-3 py-2.5 sm:px-4",
        editing && "bg-muted/40",
      )}
    >
      <div className="grid min-w-0 flex-1 gap-0.5">
        {editing ? (
          <div className="text-sm text-foreground [&_textarea]:min-h-0 [&_textarea]:resize-none [&_textarea]:p-0">
            <Textarea
              unstyled
              aria-label={gt`Memory text`}
              autoFocus
              maxLength={2000}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onBlur={() => close(true)}
              onKeyDown={(event) =>
                handleMemoryKey(
                  event,
                  () => close(true),
                  () => close(false),
                )
              }
            />
          </div>
        ) : (
          <button
            type="button"
            className={cn(
              "cursor-text whitespace-pre-wrap break-words text-left text-sm outline-none",
              !inContext && "text-muted-foreground",
            )}
            onClick={() => {
              open.current = true;
              setText(entry.text);
            }}
          >
            {entry.text}
          </button>
        )}
        <p className="truncate text-xs text-muted-foreground">
          {editing
            ? gt`Enter to save · Esc to cancel`
            : `${owner} · ${formatRelativeTimeLabel(entry.updatedAt, messages)}`}
        </p>
      </div>
      {editing ? null : (
        <span className="opacity-0 group-focus-within/memory:opacity-100 group-any-hover/memory:opacity-100 pointer-coarse:opacity-100">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  size="icon-xs"
                  variant="ghost-muted"
                  aria-label={gt`Delete memory`}
                  onClick={onDelete}
                >
                  <XIcon />
                </Button>
              }
            />
            <TooltipPopup side="top">{gt`Delete memory`}</TooltipPopup>
          </Tooltip>
        </span>
      )}
    </div>
  );
}
