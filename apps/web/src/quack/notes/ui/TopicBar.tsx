// Adapted from Alek Notes, src/components/TopicBar.tsx
import { useGT } from "gt-react";
import { useId, useState, type KeyboardEvent } from "react";

import { cleanTopic } from "../lib/topics.ts";
import { TopicChip } from "./TopicChip.tsx";

/** The topic row under the title: coloured chips, × removes one, "+ topic" with the vault's suggestions. */
export function TopicBar({
  topics,
  suggestions,
  onChange,
}: {
  readonly topics: readonly string[];
  /** Topics already in the vault, for the autocomplete. */
  readonly suggestions: readonly string[];
  readonly onChange: (topics: readonly string[]) => void;
}) {
  const gt = useGT();
  const listId = useId();
  const [adding, setAdding] = useState(false);
  const add = (value: string) => {
    setAdding(false);
    const topic = cleanTopic(value);
    if (topic && !topics.includes(topic)) onChange([...topics, topic]);
  };
  return (
    <div data-n="topic-bar" role="group" aria-label={gt("Topics")}>
      {topics.map((topic) => (
        <span key={topic} data-n="topic-item">
          <TopicChip topic={topic} />
          <button
            type="button"
            data-n="topic-remove"
            aria-label={gt("Remove #{topic}", { topic })}
            onClick={() => onChange(topics.filter((item) => item !== topic))}
          >
            ×
          </button>
        </span>
      ))}
      {adding ? (
        <input
          data-n="topic-input"
          autoFocus
          list={listId}
          placeholder={gt("topic", { $context: "placeholder of a new note topic (hashtag)" })}
          aria-label={gt("New topic")}
          onBlur={(event) => add(event.target.value)}
          onKeyDown={onInputKey}
        />
      ) : (
        <button type="button" data-n="btn-text topic-add" onClick={() => setAdding(true)}>
          {gt("+ topic", { $context: "adds a topic (hashtag) to a note" })}
        </button>
      )}
      {/* Native autocomplete: no custom popup needed for a short list. */}
      <datalist id={listId}>
        {suggestions
          .filter((suggestion) => !topics.includes(suggestion))
          .map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
      </datalist>
    </div>
  );
}

// Enter saves (via blur), Escape drops what was typed.
function onInputKey(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key === "Escape") event.currentTarget.value = "";
  if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
}
