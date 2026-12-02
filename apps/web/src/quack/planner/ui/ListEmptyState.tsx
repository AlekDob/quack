// Adapted from Up.computer (MIT), packages/tasks-web/src/ui/ListEmptyState.tsx
/** An empty list's note, centered in the space the list would fill. */
export function ListEmptyState(props: { readonly title: string; readonly hint?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-1 px-6 py-10 text-center">
      <p className="text-sm font-medium text-foreground">{props.title}</p>
      {props.hint ? (
        <p className="max-w-md text-sm text-balance text-muted-foreground">{props.hint}</p>
      ) : null}
    </div>
  );
}
