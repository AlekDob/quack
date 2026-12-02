// Loading shapes of the final page (title and block rows), never a "Loading…" text.
import { useGT } from "gt-react";

import { Skeleton } from "~/components/ui/skeleton";

function Rows({ count }: { readonly count: number }) {
  return Array.from({ length: count }, (_, i) => <Skeleton key={i} className="mb-1 h-7" />);
}

export function NotePageSkeleton() {
  const gt = useGT();
  return (
    <div role="status" aria-label={gt("Loading the note")}>
      <Skeleton className="mb-4 h-9 w-56" />
      <Rows count={8} />
    </div>
  );
}

export function NoteListSkeleton({ label }: { readonly label: string }) {
  return (
    <div role="status" aria-label={label}>
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="mb-1 h-10" />
      ))}
    </div>
  );
}

export function JournalSkeleton() {
  const gt = useGT();
  return (
    <div role="status" aria-label={gt("Loading the journal")} className="min-h-60 pb-10">
      <Skeleton className="mt-4 mb-4 h-7 w-40" />
      <Rows count={5} />
    </div>
  );
}
