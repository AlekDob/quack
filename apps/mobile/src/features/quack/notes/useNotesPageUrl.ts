import type { EnvironmentId } from "@t3tools/contracts";
import { setPairingTokenOnUrl } from "@t3tools/shared/remote";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { useEffect, useState } from "react";

import { mintWebSessionCodeOn } from "../../../state/peerPairingCode";
import { usePreparedConnection } from "../../../state/session";

export type NotesPageUrl =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly url: string }
  | { readonly status: "failed" };

/** The Notes page address with a one-use sign-in code in the hash, which the web app trades for a cookie. */
function buildNotesPageUrl(httpBaseUrl: string, code: string): string {
  const url = new URL(httpBaseUrl);
  url.pathname = "/notes";
  // The web page hides its sidebar and the Tasks/Calendar items the app already shows natively.
  url.searchParams.set("embed", "1");
  return setPairingTokenOnUrl(url, code).toString();
}

/**
 * Mints a sign-in code on mount. A code is one-use, so the caller remounts (new key) to retry
 * instead of reusing one a previous page load already spent.
 */
export function useNotesPageUrl(environmentId: EnvironmentId | null) {
  const prepared = usePreparedConnection(environmentId);
  const httpBaseUrl = Option.isSome(prepared) ? prepared.value.httpBaseUrl : null;
  const [state, setState] = useState<NotesPageUrl>({ status: "loading" });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- mints the sign-in code on the server, an external system
  useEffect(() => {
    if (environmentId === null || httpBaseUrl === null) return;
    let cancelled = false;
    void mintWebSessionCodeOn(environmentId).then((minted) => {
      if (cancelled) return;
      setState(
        Result.isSuccess(minted)
          ? { status: "ready", url: buildNotesPageUrl(httpBaseUrl, minted.success) }
          : { status: "failed" },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [environmentId, httpBaseUrl]);

  return state;
}
