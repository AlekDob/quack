import type { EnvironmentId, Papero, PaperoMemory } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import { TrashIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { randomUUID } from "~/lib/utils";
import { useEnvironmentQuery } from "~/state/query";
import { useAtomCommand } from "~/state/use-atom-command";
import { QuackRowsSkeleton } from "./QuackPageShell";
import { quackEnvironment } from "./state";

/** What the Papero knows: the person's facts (it cannot change them) and its own notes. */
export function PaperoMemoryEditor({
  environmentId,
  papero,
}: {
  environmentId: EnvironmentId;
  papero: Papero;
}) {
  const gt = useGT();
  const query = useEnvironmentQuery(
    quackEnvironment.paperoMemory({ environmentId, input: { id: papero.id } }),
    useMessages(),
  );
  const forget = useAtomCommand(quackEnvironment.forgetForPapero);
  const entries = query.data?.entries ?? null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-medium text-sm">
        <T>Memory</T>
      </h2>
      <MemoryAddForm environmentId={environmentId} papero={papero} />
      {entries === null ? (
        <QuackRowsSkeleton rows={3} label={gt("Loading the memory")} />
      ) : entries.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          <T>Nothing yet. Add a fact, or ask the Papero to remember something in its chat.</T>
        </p>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border">
          {entries.map((entry) => (
            <MemoryRow
              key={entry.id}
              entry={entry}
              onForget={() =>
                void forget({ environmentId, input: { paperoId: papero.id, id: entry.id } })
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function MemoryRow({ entry, onForget }: { entry: PaperoMemory; onForget: () => void }) {
  const gt = useGT();
  return (
    <li className="flex items-start gap-2 px-3 py-2 text-sm">
      <span className="min-w-0 flex-1 whitespace-pre-wrap">{entry.text}</span>
      <span className="shrink-0 text-muted-foreground text-xs">
        {entry.owner === "user" ? <T>you</T> : <T>Papero</T>}
      </span>
      <Button size="icon-sm" variant="ghost" aria-label={gt("Forget")} onClick={onForget}>
        <TrashIcon />
      </Button>
    </li>
  );
}

function MemoryAddForm({
  environmentId,
  papero,
}: {
  environmentId: EnvironmentId;
  papero: Papero;
}) {
  const gt = useGT();
  const [text, setText] = useState("");
  const remember = useAtomCommand(quackEnvironment.rememberForPapero);
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const fact = text.trim();
    if (fact === "") return;
    setText("");
    void remember({
      environmentId,
      input: { paperoId: papero.id, id: `user-${randomUUID().slice(0, 8)}`, text: fact },
    });
  };
  return (
    <form onSubmit={submit} className="flex gap-2">
      <Input
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={gt("A fact the Papero should always know")}
        maxLength={2000}
      />
      <Button type="submit" variant="outline" disabled={text.trim() === ""}>
        <T>Add</T>
      </Button>
    </form>
  );
}
