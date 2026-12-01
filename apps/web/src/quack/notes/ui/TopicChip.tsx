// Adapted from Alek Notes, src/components/TopicChip.tsx
import { Link } from "@tanstack/react-router";

import { searchTarget } from "../lib/routes.ts";
import { topicStyle } from "../lib/typeColors.ts";

/** A coloured hashtag: tapping it shows every note with this topic. */
export function TopicChip({ topic }: { readonly topic: string }) {
  return (
    <Link data-n="topic" to="/notes" search={searchTarget(`#${topic}`)} style={topicStyle(topic)}>
      #{topic}
    </Link>
  );
}
