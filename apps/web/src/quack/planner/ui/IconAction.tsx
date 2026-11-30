// Adapted from Up.computer (MIT), packages/tasks-web/src/planner/ui/IconAction.tsx
import type { MouseEvent, ReactNode } from "react";

import { Button, type ButtonSize, type ButtonVariant } from "~/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";

/** An icon button with its name in a tooltip. */
export function IconAction(props: {
  readonly label: string;
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly children: ReactNode;
  readonly variant?: ButtonVariant | undefined;
  readonly size?: ButtonSize | undefined;
  readonly disabled?: boolean | undefined;
  readonly pressed?: boolean | undefined;
  readonly className?: string | undefined;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={props.label}
            aria-pressed={props.pressed}
            className={props.className}
            disabled={props.disabled}
            size={props.size ?? "icon-xs"}
            variant={props.variant ?? "ghost"}
            onClick={props.onClick}
            data-prevent-drag
          />
        }
      >
        {props.children}
      </TooltipTrigger>
      <TooltipPopup>{props.label}</TooltipPopup>
    </Tooltip>
  );
}
