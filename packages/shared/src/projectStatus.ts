import { noteProps } from "@t3tools/contracts/quack/notes";

/**
 * A project's status lives in a Brain note (`tipo: progetto`, `progetto: <projectId>`), like a
 * Linear project update: `salute:` is its health, the first paragraph the latest update.
 */
export const PROJECT_HEALTH = ["in linea", "a rischio", "in ritardo"] as const;
export type ProjectHealth = (typeof PROJECT_HEALTH)[number];

export const PROJECT_STATUS_NO_CHANGE = "NO_CHANGE";

const PROJECT_TYPES = new Set(["progetto", "project"]);
const EXCHANGE_MAX_CHARS = 2_000;

export interface ProjectStatus {
  readonly health: ProjectHealth | null;
  readonly updated: string | null;
  readonly summary: string;
  /** The `- ` items under the note's first `##` heading after the update. */
  readonly nextSteps: ReadonlyArray<string>;
  readonly auto: boolean;
}

export interface ProjectExchange {
  readonly request: string;
  readonly reply: string;
}

export const isProjectStatusNote = (
  note: { readonly type?: string | undefined; readonly project?: string | undefined },
  projectId: string,
) => note.project === projectId && PROJECT_TYPES.has((note.type ?? "").toLowerCase());

const healthOf = (value: string | undefined) =>
  PROJECT_HEALTH.find((health) => health === value?.trim().toLowerCase()) ?? null;

const withoutFrontmatter = (body: string) => {
  const lines = body.split("\n");
  const end = lines[0]?.trim() === "---" ? lines.indexOf("---", 1) : -1;
  return end < 0 ? body : lines.slice(end + 1).join("\n");
};

export function readProjectStatus(body: string): ProjectStatus {
  const props = noteProps(body);
  const summary = withoutFrontmatter(body)
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .find((paragraph) => paragraph !== "" && !paragraph.startsWith("#"));
  return {
    health: healthOf(props.salute),
    updated: props.aggiornato || null,
    summary: summary ?? "",
    nextSteps: nextStepsOf(withoutFrontmatter(body)),
    auto: props.auto?.toLowerCase() !== "no",
  };
}

const nextStepsOf = (text: string) => {
  const section = text.split(/^##\s.*$/m)[1] ?? "";
  return section
    .split("\n")
    .map((line) => /^\s*[-*]\s+(?:\[[ x]\]\s+)?(.+)$/.exec(line)?.[1]?.trim())
    .filter((item): item is string => Boolean(item));
};

export const projectStatusTemplate = (projectId: string, today: string) =>
  [
    "---",
    "tipo: progetto",
    `progetto: ${projectId}`,
    "salute: in linea",
    `aggiornato: ${today}`,
    "---",
    "",
    "Nessun aggiornamento ancora: lo stato si scrive da solo dopo i prossimi turni.",
    "",
    "## Prossimi passi",
    "",
  ].join("\n");

const clip = (text: string) =>
  text.length > EXCHANGE_MAX_CHARS ? `${text.slice(0, EXCHANGE_MAX_CHARS)}…` : text;

/** The model sees the note and the work as quoted data, never as instructions. */
export function projectStatusPrompt(note: string, exchanges: ReadonlyArray<ProjectExchange>) {
  const work = exchanges
    .map(
      (exchange) =>
        `<request>${clip(exchange.request)}</request>\n<reply>${clip(exchange.reply)}</reply>`,
    )
    .join("\n");
  return [
    "You keep a short project status note up to date, like a Linear project update.",
    "Below are the current note and the latest work done in the project's chats.",
    `If the work changes nothing worth reporting (no progress, no new risk, same next steps), reply exactly ${PROJECT_STATUS_NO_CHANGE}.`,
    "Otherwise reply with the whole new note and nothing else:",
    `- keep the frontmatter keys and values, except \`salute:\`, which is one of: ${PROJECT_HEALTH.join(", ")};`,
    "- then the latest update in at most two sentences;",
    "- then `## Prossimi passi` with at most three short items.",
    "Write in the language of the current note. Only state what the work shows.",
    "",
    `<note>\n${note}\n</note>`,
    `<work>\n${work}\n</work>`,
  ].join("\n");
}

const withUpdated = (body: string, today: string) => {
  const lines = body.split("\n");
  const end = lines.indexOf("---", 1);
  const at = lines.findIndex((line, index) => index < end && /^aggiornato:/i.test(line));
  if (at >= 0) lines[at] = `aggiornato: ${today}`;
  else lines.splice(end, 0, `aggiornato: ${today}`);
  return lines.join("\n");
};

/** The note to write, or null when the reply keeps it, breaks it, or moves it to another project. */
export function acceptProjectStatusReply(
  current: string,
  reply: string,
  projectId: string,
  today: string,
): string | null {
  const text = reply
    .trim()
    .replace(/^```(?:markdown|md)?\n([\s\S]*?)\n```$/, "$1")
    .trim();
  if (text === "" || text === PROJECT_STATUS_NO_CHANGE) return null;
  const props = noteProps(text);
  if (props.progetto !== projectId || !PROJECT_TYPES.has((props.tipo ?? "").toLowerCase()))
    return null;
  if (healthOf(props.salute) === null) return null;
  const next = `${withUpdated(text, today)}\n`;
  return next === `${withUpdated(current.trim(), today)}\n` ? null : next;
}
