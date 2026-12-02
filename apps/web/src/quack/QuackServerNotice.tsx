import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { CloudOffIcon } from "lucide-react";

import { Button } from "~/components/ui/button";
import { updateClientSettings } from "~/hooks/useSettings";

/**
 * Shown in place of the Quack pages when their server is unreachable: what is wrong and the two
 * ways out (fix the link, or read this device's data). `compact` fits the sidebar.
 */
export function QuackServerNotice(props: {
  readonly server: { readonly label: string; readonly error: string | null };
  readonly compact?: boolean;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const title = gt`${{ server: props.server.label }} is not reachable`;
  const openEnvironments = () => void navigate({ to: "/settings/connections" });
  if (props.compact) {
    return (
      <button
        type="button"
        onClick={openEnvironments}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-muted-foreground text-sm hover:bg-accent"
      >
        <CloudOffIcon className="size-4 shrink-0" />
        <span className="truncate">{title}</span>
      </button>
    );
  }
  return (
    <div
      role="status"
      className="mx-auto flex max-w-md flex-col items-center gap-3 p-8 text-center"
    >
      <CloudOffIcon className="size-6 text-muted-foreground" />
      <p className="font-medium">{title}</p>
      {props.server.error ? (
        <p className="text-muted-foreground text-sm">{props.server.error}</p>
      ) : null}
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="sm" onClick={openEnvironments}>
          {gt`Open environments`}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void updateClientSettings({ quackEnvironmentId: null })}
        >
          {gt`Use this device`}
        </Button>
      </div>
    </div>
  );
}
