import { useScratchProject } from "~/hooks/useScratchProject";

/** The duck lives where project-less chats run: the primary (local) environment when it can. */
export function useDuckEnvironmentId() {
  return useScratchProject().scratchEnvironmentId(null);
}
