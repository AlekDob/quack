import {
  type ContextWindowSnapshot,
  deriveContextBreakdown,
  deriveContextWindowGauge,
} from "@t3tools/client-runtime/state/context-window";
import { useGT, useMessages } from "gt-react";

import { formatContextWindowTokens } from "../../lib/contextWindow";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { formatContextWindowCompactionMessage } from "./compaction.logic";
import { AutoCompactTick, ContextBreakdownList, ContextBreakdownTrack } from "./ContextBreakdown";

const FILL_TONE_CLASS = {
  error: "bg-error",
  warning: "bg-warning",
  normal: "bg-primary",
} as const;

/**
 * A thin gauge on the composer's bottom edge, with a tick where auto-compaction starts.
 * Clicking it opens the context details; Claude adds a per-category breakdown.
 */
export function ComposerContextBar(props: {
  readonly contextWindow: ContextWindowSnapshot | null;
  readonly compactDisabled: boolean;
  readonly onCompact: () => void;
}) {
  const gt = useGT();
  const gauge = props.contextWindow ? deriveContextWindowGauge(props.contextWindow) : null;
  const label =
    gauge?.used != null ? gt`Context: ${{ used: gauge.used }}% used` : gt`Context window`;
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={label}
            data-chat-composer-context-bar="true"
            className="group/context-bar absolute inset-x-5 -bottom-1.5 z-30 flex h-3 cursor-pointer items-center outline-none"
          />
        }
      >
        <span className="relative h-0.5 w-full rounded-full bg-muted-foreground/15 transition-[height] group-hover/context-bar:h-1 group-focus-visible/context-bar:h-1 group-data-popup-open/context-bar:h-1">
          <span className="absolute inset-0 overflow-hidden rounded-full">
            <span
              className={cn(
                "absolute inset-0 origin-left rounded-full transition-transform duration-500 ease-out motion-reduce:transition-none",
                FILL_TONE_CLASS[gauge?.tone ?? "normal"],
              )}
              style={{ transform: `scaleX(${(gauge?.used ?? 0) / 100})` }}
            />
          </span>
          <AutoCompactTick tick={gauge?.tick ?? null} />
        </span>
      </PopoverTrigger>
      <PopoverPopup width="md" padding="compact">
        {props.contextWindow && gauge ? (
          <ContextBarDetails
            usage={props.contextWindow}
            used={gauge.used}
            maxTokens={gauge.maxTokens}
            tick={gauge.tick}
            compactDisabled={props.compactDisabled}
            onCompact={props.onCompact}
          />
        ) : (
          <p className="text-xs text-muted-foreground">{gt`No context usage reported yet.`}</p>
        )}
      </PopoverPopup>
    </Popover>
  );
}

function ContextBarDetails(props: {
  readonly usage: ContextWindowSnapshot;
  readonly used: number | null;
  readonly maxTokens: number | null;
  readonly tick: number | null;
  readonly compactDisabled: boolean;
  readonly onCompact: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const breakdown = deriveContextBreakdown(props.usage.contextCategories);
  const usedTokens = formatContextWindowTokens(props.usage.usedTokens);
  return (
    <div className="flex flex-col gap-2.5 text-xs">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium text-foreground tabular-nums">
          {props.maxTokens !== null
            ? gt`${{ used: usedTokens }} / ${{ max: formatContextWindowTokens(props.maxTokens) }} tokens`
            : gt`${{ usedTokens }} tokens used`}
        </span>
        {props.used !== null ? (
          <span className="text-muted-foreground tabular-nums">{`${props.used}%`}</span>
        ) : null}
      </div>
      <ContextBreakdownTrack rows={breakdown} used={props.used} tick={props.tick} />
      {breakdown ? <ContextBreakdownList rows={breakdown} /> : null}
      <span className="text-muted-foreground">
        {formatContextWindowCompactionMessage(props.usage.autoCompactThreshold, m)}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        disabled={props.compactDisabled}
        onClick={props.onCompact}
      >
        {gt({ context: "verb, compact the conversation context now" })`Compact now`}
      </Button>
    </div>
  );
}
