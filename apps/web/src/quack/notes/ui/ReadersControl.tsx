// Quack: "La leggono", who among the agents reads this note (frontmatter `agenti`), and whose
// memory it is. The server enforces it; a Papero never sees a note it may not read.
import type { QuackNoteAgents } from "@t3tools/contracts";
import { readNoteReaders, writeNoteReaders } from "@t3tools/shared/quackNotes";
import { useGT } from "gt-react";
import { useState } from "react";

import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { DuckImage, paperoDuckId } from "../../PaperoDuck";
import {
  noteOwner,
  readersForMode,
  readersMode,
  toggleReader,
  type ReadersMode,
} from "../lib/visibility.ts";
import { useNotes } from "./NotesContext.ts";
import { PaperoFace } from "./PaperoBadges.tsx";

const asMode = (value: unknown): ReadersMode | null =>
  value === "all" || value === "some" || value === "none" ? value : null;

export function ReadersControl({
  path,
  body,
  onChange,
}: {
  readonly path: string;
  readonly body: string;
  readonly onChange: (change: (body: string) => string) => void;
}) {
  const gt = useGT();
  const { paperi } = useNotes();
  const readers: QuackNoteAgents = readNoteReaders(body);
  // "Some" with no Papero picked yet is written as "nobody"; the chips stay open meanwhile.
  const [picking, setPicking] = useState(false);
  const mode = picking && readers === "nessuno" ? "some" : readersMode(readers);
  const pick = (next: ReadersMode) => {
    setPicking(next === "some");
    onChange((current) =>
      writeNoteReaders(current, readersForMode(next, readNoteReaders(current))),
    );
  };
  const toggle = (paperoId: string) =>
    onChange((current) =>
      writeNoteReaders(current, toggleReader(readNoteReaders(current), paperoId)),
    );
  return (
    <div data-n="readers" role="group" aria-label={gt("Who reads it")}>
      <OwnerLine path={path} />
      <div data-n="readers-row">
        <span data-n="readers-label">
          {gt("Read by", { $context: "which agents read a note" })}
        </span>
        <ToggleGroup
          aria-label={gt("Who reads it")}
          value={[mode]}
          onValueChange={(value) => {
            const next = asMode(value[0]);
            if (next) pick(next);
          }}
        >
          <ToggleGroupItem value="all">{gt("All agents")}</ToggleGroupItem>
          <ToggleGroupItem value="some">
            {gt("Only some", { $context: "only some agents read the note" })}
          </ToggleGroupItem>
          <ToggleGroupItem value="none">{gt("No agent")}</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {mode === "some" && (
        <div data-n="readers-chips">
          {paperi.length === 0 ? (
            <span data-n="readers-empty">{gt("You have no Paperi yet.")}</span>
          ) : (
            paperi.map((papero) => (
              <button
                key={papero.id}
                type="button"
                data-n="papero-chip"
                aria-pressed={Array.isArray(readers) && readers.includes(papero.id)}
                onClick={() => toggle(papero.id)}
              >
                <PaperoFace papero={papero} />
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/** "Written by you", or "Memory of <Papero>" with its duck. */
function OwnerLine({ path }: { readonly path: string }) {
  const gt = useGT();
  const { paperi } = useNotes();
  const owner = noteOwner(path, paperi);
  if (!owner) return <p data-n="owner-line">{gt("Written by you")}</p>;
  return (
    <p data-n="owner-line">
      <DuckImage duck={paperoDuckId(owner)} className="size-4.5" />
      <span>
        {gt("Memory of {name}", { name: owner.name, $context: "a note a Papero (agent) keeps" })}
      </span>
    </p>
  );
}
