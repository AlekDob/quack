// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/HeaderSwitchLabel.tsx
import type { LucideIcon } from "lucide-react";

/** The list header's container, so its switch reads the width its row has. */
export const TASKS_HEADER_CONTAINER_CLASS = "@container/tasks-header";

/**
 * A switch item's content: the name, or on a header narrower than the list
 * header's measured width (324px, a phone) its icon. The item carries the
 * name as its aria-label.
 */
export function HeaderSwitchLabel(props: { readonly icon: LucideIcon; readonly label: string }) {
  const Icon = props.icon;
  return (
    <>
      <Icon aria-hidden className="@min-[20.25rem]/tasks-header:hidden" />
      <span className="@max-[20.25rem]/tasks-header:hidden">{props.label}</span>
    </>
  );
}
