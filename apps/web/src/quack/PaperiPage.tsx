import type { EnvironmentId, Papero } from "@t3tools/contracts";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { MessageCircleIcon, PlusIcon } from "lucide-react";

import { Button } from "~/components/ui/button";
import { toastManager } from "~/components/ui/toast";
import { cn } from "~/lib/utils";
import { useAtomCommand } from "~/state/use-atom-command";
import { DuckImage, paperoDuckId } from "./PaperoDuck";
import { PaperoForm } from "./PaperoForm";
import { PaperoMemoryEditor } from "./PaperoMemoryEditor";
import { QuackPageShell, QuackRowsSkeleton } from "./QuackPageShell";
import { quackEnvironment, usePaperi, useQuackEnvironmentId } from "./state";
import { usePaperoDefaults } from "./usePaperoDefaults";

export interface PaperiSearch {
  readonly id?: string;
}

/** Quack: the person's Paperi on the left, the chosen one (or a new one) on the right. */
export function PaperiPage() {
  const gt = useGT();
  const navigate = useNavigate();
  const { id } = useSearch({ from: "/_chat/paperi" });
  const environmentId = useQuackEnvironmentId();
  const { paperi } = usePaperi(environmentId);
  const selected = paperi?.find((papero) => papero.id === id) ?? null;
  const select = (next: string | undefined) =>
    void navigate({ to: "/paperi", search: next === undefined ? {} : { id: next } });
  return (
    <QuackPageShell title={gt("Paperi")}>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:flex-row md:p-6">
        <aside className="flex w-full shrink-0 flex-col gap-2 md:w-64">
          <Button variant="outline" onClick={() => select(undefined)}>
            <PlusIcon />
            <T>New Papero</T>
          </Button>
          {paperi === null ? (
            <QuackRowsSkeleton rows={3} label={gt("Loading your Paperi")} />
          ) : (
            paperi.map((papero) => (
              <PaperoListItem
                key={papero.id}
                papero={papero}
                active={papero.id === id}
                onSelect={() => select(papero.id)}
              />
            ))
          )}
        </aside>
        <main className="min-w-0 flex-1">
          {environmentId === null ? null : selected === null ? (
            <PaperoCreate environmentId={environmentId} onCreated={select} />
          ) : (
            <PaperoDetail key={selected.id} environmentId={environmentId} papero={selected} />
          )}
        </main>
      </div>
    </QuackPageShell>
  );
}

function PaperoListItem({
  papero,
  active,
  onSelect,
}: {
  papero: Papero;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex h-10 items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-accent",
        active && "bg-accent",
      )}
    >
      <DuckImage duck={paperoDuckId(papero)} className="size-7" />
      <span className="truncate">{papero.name}</span>
    </button>
  );
}

function PaperoCreate({
  environmentId,
  onCreated,
}: {
  environmentId: EnvironmentId;
  onCreated: (id: string) => void;
}) {
  const gt = useGT();
  const defaults = usePaperoDefaults(environmentId);
  const create = useAtomCommand(quackEnvironment.createPapero);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-semibold text-lg">
        <T>New Papero</T>
      </h2>
      <p className="text-muted-foreground text-sm">
        <T>A Papero is an assistant with its own chat and memory. It remembers what you tell it.</T>
      </p>
      <PaperoForm
        initial={{ name: "", instructions: "", duck: "duck1" }}
        submitLabel={<T>Create Papero</T>}
        onSubmit={async (values) => {
          if (defaults.modelSelection === null) {
            toastManager.add({ type: "error", title: gt("Set up a model provider first.") });
            return;
          }
          const result = await create({
            environmentId,
            input: {
              ...values,
              modelSelection: defaults.modelSelection,
              runtimeMode: defaults.runtimeMode,
            },
          });
          if (result._tag === "Success") onCreated(result.value.id);
        }}
      />
    </div>
  );
}

function PaperoDetail({ environmentId, papero }: { environmentId: EnvironmentId; papero: Papero }) {
  const navigate = useNavigate();
  const update = useAtomCommand(quackEnvironment.updatePapero);
  const remove = useAtomCommand(quackEnvironment.removePapero);
  const openChat = () =>
    void navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId, threadId: papero.threadId },
    });
  const removePapero = async () => {
    const result = await remove({ environmentId, input: { id: papero.id } });
    if (result._tag === "Success") void navigate({ to: "/paperi", search: {} });
  };
  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center gap-3">
        <DuckImage duck={paperoDuckId(papero)} className="size-14 rounded-xl" />
        <h2 className="min-w-0 flex-1 truncate font-semibold text-lg">{papero.name}</h2>
        <Button onClick={openChat}>
          <MessageCircleIcon />
          <T>Open chat</T>
        </Button>
      </div>
      <PaperoForm
        initial={{
          name: papero.name,
          instructions: papero.instructions,
          duck: paperoDuckId(papero),
        }}
        submitLabel={<T>Save</T>}
        onSubmit={async (values) => {
          await update({ environmentId, input: { id: papero.id, ...values } });
        }}
        extraActions={
          <Button type="button" variant="destructive-outline" onClick={() => void removePapero()}>
            <T>Delete Papero</T>
          </Button>
        }
      />
      <PaperoMemoryEditor environmentId={environmentId} papero={papero} />
    </div>
  );
}
