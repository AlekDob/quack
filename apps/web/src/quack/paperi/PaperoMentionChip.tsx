import { defaultPaperoDuck } from "@t3tools/contracts/quack/paperi";
import { useGT } from "gt-react";

import { ContextChipPopover } from "~/components/contextChipParts";
import { DuckImage, paperoDuckId } from "../PaperoDuck";
import { usePaperi, useQuackEnvironmentId } from "../state";

/** A `[Duck: name](duck:<id>)` mention: the Duck's face and name, its role on click. */
export function PaperoMentionChip(props: { paperoId: string; name: string; source: string }) {
  const gt = useGT();
  const { paperi } = usePaperi(useQuackEnvironmentId());
  const papero = paperi?.find((candidate) => candidate.id === props.paperoId);
  const name = papero?.name ?? props.name;
  const role = papero?.instructions.trim().split("\n")[0];
  return (
    <ContextChipPopover
      kind="neutral"
      icon={
        <DuckImage
          duck={papero ? paperoDuckId(papero) : defaultPaperoDuck(props.paperoId)}
          className="size-[1em] rounded-sm"
        />
      }
      label={name}
      accessibleLabel={gt`Duck ${{ name }}`}
      copyMarkdown={props.source}
    >
      <div className="space-y-1 p-2 text-sm">
        <p className="font-medium">{name}</p>
        {role ? <p className="text-muted-foreground">{role}</p> : null}
        {papero === undefined && paperi !== null ? (
          <p className="text-muted-foreground">{gt`This duck no longer exists.`}</p>
        ) : null}
      </div>
    </ContextChipPopover>
  );
}
