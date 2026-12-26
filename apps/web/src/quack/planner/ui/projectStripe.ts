// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/projectStripe.ts
import type { ProjectIconColor } from "@t3tools/contracts/project";

import { projectIconColorClassName } from "~/projectIconColors";
import { deriveProjectIdentity } from "~/projectIdentity";
import type { PlannerProject } from "./ProjectChip.tsx";

/**
 * The color of a project's badge in the sidebar: the color picked for its
 * icon, else the one its generated monogram takes from the title. No project
 * has none.
 */
function plannerProjectColor(project: PlannerProject | null): ProjectIconColor | null {
  if (!project) return null;
  const icon = project.favicon.projectIcon;
  if (icon && icon.kind !== "emoji" && "color" in icon) return icon.color;
  return deriveProjectIdentity(project.favicon.title).color;
}

/** A card's stripe: its project's badge color, neutral without one. */
export function projectStripeClassName(project: PlannerProject | null): string {
  const color = plannerProjectColor(project);
  return color ? `bg-current ${projectIconColorClassName(color)}` : "bg-muted-foreground/60";
}

/**
 * A modern card's surface: its project's badge color mixed into the card
 * color; neutral without one. Opaque, so the hover actions can wear the same
 * surface over the title.
 */
export function projectTintClassName(project: PlannerProject | null): string {
  const color = plannerProjectColor(project);
  const tint = color ? projectIconColorClassName(color) : "text-muted-foreground";
  return `${tint} bg-[color-mix(in_srgb,currentColor_12%,var(--card))]`;
}
