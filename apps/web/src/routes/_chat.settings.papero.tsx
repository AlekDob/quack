import { createFileRoute } from "@tanstack/react-router";

import { DuckSettingsPanel } from "../duck/DuckSettingsPanel";

function SettingsPaperoRoute() {
  return <DuckSettingsPanel />;
}

export const Route = createFileRoute("/_chat/settings/papero")({
  component: SettingsPaperoRoute,
});
