import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";

import { useNewThreadHandler } from "~/hooks/useHandleNewThread";
import { useProjects } from "~/state/entities";
import { useEnvironments } from "~/state/environments";
import { usePaperi, useQuackEnvironmentId } from "../state";
import type { MentionOption, MentionRef } from "./lib/mentions";

/** What "@" can mention: the Paperi first, then the projects of every linked environment. */
export function useMentionOptions(): MentionOption[] {
  const gt = useGT();
  const { paperi } = usePaperi(useQuackEnvironmentId());
  const projects = useProjects();
  const { environments } = useEnvironments();
  const machineOf = (id: string) =>
    environments.find((environment) => environment.environmentId === id)?.label ?? "";
  return [
    ...(paperi ?? []).map((papero) => ({
      ref: { kind: "papero" as const, paperoId: papero.id },
      label: papero.name,
      detail: gt`Duck`,
    })),
    ...projects
      .filter((project) => !project.isScratch)
      .map((project) => ({
        ref: {
          kind: "project" as const,
          environmentId: project.environmentId,
          projectId: project.id,
        },
        label: project.title,
        detail: machineOf(project.environmentId),
      })),
  ];
}

/**
 * Opens a mention: a Papero's permanent chat, or a new chat in the project (a draft, so nothing is
 * created until something is sent). False when its target is gone or its server is not linked.
 */
export function useOpenMention() {
  const navigate = useNavigate();
  const handleNewThread = useNewThreadHandler();
  const quackEnvironmentId = useQuackEnvironmentId();
  const { paperi } = usePaperi(quackEnvironmentId);
  const projects = useProjects();
  return (ref: MentionRef): boolean => {
    if (ref.kind === "project") {
      const found = projects.some(
        (p) => p.environmentId === ref.environmentId && p.id === ref.projectId,
      );
      if (!found) return false;
      void handleNewThread({
        environmentId: EnvironmentId.make(ref.environmentId),
        projectId: ProjectId.make(ref.projectId),
      });
      return true;
    }
    const papero = paperi?.find((candidate) => candidate.id === ref.paperoId);
    if (!papero || quackEnvironmentId === null) return false;
    void navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: quackEnvironmentId, threadId: ThreadId.make(papero.threadId) },
    });
    return true;
  };
}
