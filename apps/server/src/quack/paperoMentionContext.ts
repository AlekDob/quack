import { collectPaperoMentions } from "@t3tools/shared/paperoMentions";

const DESCRIPTION_MAX_CHARS = 200;

// User-written text goes in as one JSON string: no newline, no `<` to close the block.
const inert = (text: string) =>
  JSON.stringify(text.replace(/\s+/g, " ").trim()).replace(/</g, "\\u003c");

type MentionablePapero = { readonly [K in "id" | "name" | "instructions" | "threadId"]: string };

function mentionLine(
  mention: { readonly paperoId: string; readonly name: string },
  papero: MentionablePapero | undefined,
  currentThreadId: string,
): string {
  if (papero === undefined) {
    return `The mentioned Duck ${inert(mention.name)} (paperoId ${inert(mention.paperoId)}) does not exist. Tell the user it can't be reached; don't call papero_ask.`;
  }
  if (papero.threadId === currentThreadId) {
    return `${inert(papero.name)} is the Duck this chat belongs to, so it can't be asked from here. Tell the user it can't be reached; don't call papero_ask.`;
  }
  const description = papero.instructions.trim().split("\n")[0]!.slice(0, DESCRIPTION_MAX_CHARS);
  return `${inert(papero.name)} is the user's Duck (${inert(description)}). To ask it, call papero_ask with paperoId ${inert(papero.id)}; mode "question" waits for its answer, "handoff" hands the work over and returns at once. Don't message it unless the user asked.`;
}

/** The `<quack_context>` block for a user message that mentions Ducks; empty when it names none. */
export function paperoMentionContext(
  text: string,
  paperi: ReadonlyArray<MentionablePapero>,
  currentThreadId: string,
): string {
  const mentions = collectPaperoMentions(text);
  if (mentions.length === 0) return "";
  const seen = new Set<string>();
  const lines = mentions.flatMap((mention) => {
    if (seen.has(mention.paperoId)) return [];
    seen.add(mention.paperoId);
    const papero = paperi.find((candidate) => candidate.id === mention.paperoId);
    return [mentionLine(mention, papero, currentThreadId)];
  });
  return ["<quack_context>", ...lines, "</quack_context>"].join("\n");
}
