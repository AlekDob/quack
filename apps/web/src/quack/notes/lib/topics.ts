// Adapted from Alek Notes, src/lib/topics.ts
// Topic = what a note is about (#design, #video); the type says what it is. Topics live in the
// frontmatter `tags:` list, the same one agents write and Obsidian reads.
import { frontmatterList, joinFrontmatter, splitFrontmatter } from "@t3tools/shared/quackNotes";

import { asSupertag } from "./records.ts";

const TAGS_LINE = /^tags:\s?(.*)$/i;
const LIST_ITEM = /^\s+-\s+(.*)$/;

/** '"#Design system"' → 'design-system': one spelling per topic, so queries and colours agree. */
export const cleanTopic = (topic: string) =>
  topic
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/^#/, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");

const rawTopics = (lines: readonly string[]) => [
  ...new Set(frontmatterList(lines, "tags").map(cleanTopic).filter(Boolean)),
];

/** Topics of a note. Type names (#bookmark) are left out: the type already says that. */
export const noteTopics = (body: string) =>
  rawTopics(splitFrontmatter(body).lines).filter((topic) => !asSupertag(topic));

/** Rewrite `tags:` as a YAML list, in place; hidden type names stay, every other line untouched. */
export function setTopics(body: string, topics: readonly string[]): string {
  const { lines, content } = splitFrontmatter(body);
  const next = [...lines];
  const kept = rawTopics(next).filter((topic) => asSupertag(topic));
  const all = [...new Set([...topics.map(cleanTopic).filter(Boolean), ...kept])];
  const replacement = all.length > 0 ? ["tags:", ...all.map((topic) => `  - ${topic}`)] : [];
  const at = next.findIndex((line) => TAGS_LINE.test(line));
  if (at < 0) next.push(...replacement);
  else {
    let end = at + 1;
    while (end < next.length && LIST_ITEM.test(next[end]!)) end++;
    next.splice(at, end - at, ...replacement);
  }
  return joinFrontmatter(next, content);
}

/** Every topic in the vault, most used first: autocomplete and search filters. */
export function collectTopics(notes: ReadonlyArray<{ readonly topics: readonly string[] }>) {
  const counts = new Map<string, number>();
  for (const note of notes)
    for (const topic of note.topics) counts.set(topic, (counts.get(topic) ?? 0) + 1);
  return [...counts]
    .map(([topic, count]) => ({ topic, count }))
    .toSorted((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}
