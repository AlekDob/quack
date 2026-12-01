import { Link } from "@tanstack/react-router";
import { T } from "gt-react";

import { isLocalEnvironmentDisabled } from "~/localEnvironment";

/** No Quack server to load from: the local one is off and no connected server serves Paperi. */
export function isQuackServerOff(environmentId: string | null): boolean {
  return environmentId === null && isLocalEnvironmentDisabled();
}

export function LocalServerOff({ className }: { className?: string }) {
  return (
    <p className={className ?? "p-6 text-sm text-muted-foreground"}>
      <T>
        Paperi and tasks need a Quack server: turn on the local environment or connect the Quack
        server on your VPS.{" "}
        <Link to="/settings/connections" className="underline underline-offset-2">
          Open Connections
        </Link>
        .
      </T>
    </p>
  );
}
