import { useGT } from "gt-react-native";
import { useState } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";

import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { webViewDecelerationRate } from "../../../lib/webViewDecelerationRate";
import { useQuackEnvironmentId, useUnreachableQuackServer } from "../../../state/quack";
import { QuackSkeleton } from "../QuackSkeleton";
import { useNotesPageUrl } from "./useNotesPageUrl";

/**
 * Quack's Notes: the environment's own Notes page in a WebView, so the phone gets the same
 * editor and graph as the computer without a native port.
 */
export function QuackNotes() {
  const [attempt, setAttempt] = useState(0);
  // A new key mints a fresh sign-in code, which a retry needs because each code works once.
  return <NotesLoader key={attempt} onRetry={() => setAttempt((current) => current + 1)} />;
}

function NotesLoader(props: { readonly onRetry: () => void }) {
  const gt = useGT();
  const environmentId = useQuackEnvironmentId();
  const unreachable = useUnreachableQuackServer(environmentId);
  const state = useNotesPageUrl(environmentId);
  if (environmentId === null) {
    return (
      <EmptyState
        variant="plain"
        title={gt`No environment connected`}
        detail={gt`Connect to your server to open your notes.`}
      />
    );
  }
  if (state.status === "failed") return <NotesError onRetry={props.onRetry} />;
  if (unreachable && state.status === "loading") {
    return (
      <EmptyState
        variant="plain"
        title={gt`${{ server: unreachable.label }} is not reachable`}
        detail={unreachable.error ?? gt`Check it in Settings, or choose another Quack server.`}
      />
    );
  }
  if (state.status === "loading") return <QuackSkeleton label={gt`Opening your notes`} rows={6} />;
  return <NotesWebView key={state.url} url={state.url} onRetry={props.onRetry} />;
}

function NotesWebView(props: { readonly url: string; readonly onRetry: () => void }) {
  const gt = useGT();
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  if (failed) return <NotesError onRetry={props.onRetry} />;
  return (
    <View className="flex-1">
      <WebView
        source={{ uri: props.url }}
        decelerationRate={webViewDecelerationRate}
        // The server's cookie is what keeps the session, so it must persist across loads.
        sharedCookiesEnabled
        setSupportMultipleWindows={false}
        onLoadEnd={() => setLoaded(true)}
        onError={() => setFailed(true)}
        // A refused code (expired or spent) comes back as an HTTP error on the page itself.
        onHttpError={() => setFailed(true)}
        style={{ flex: 1, backgroundColor: "transparent" }}
      />
      {loaded ? null : (
        <View pointerEvents="none" className="absolute inset-0 bg-screen">
          <QuackSkeleton label={gt`Opening your notes`} rows={6} />
        </View>
      )}
    </View>
  );
}

function NotesError(props: { readonly onRetry: () => void }) {
  const gt = useGT();
  return (
    <EmptyState
      variant="plain"
      title={gt`Notes could not open`}
      detail={gt`Check the connection to your server and try again.`}
      action={<Button label={gt`Retry`} tone="secondary" onPress={props.onRetry} />}
    />
  );
}
