import { parseNoteInline } from "@t3tools/shared/quackNotes";

import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";

const HEADING = /^(#{1,6})\s+(.*)$/s;

/** One block's text: [[links]] open their note, #tags read as tags, "# x" lines as headings. */
export function NoteInlineText(props: {
  readonly text: string;
  readonly onOpenTitle: (title: string) => void;
  readonly className?: string;
}) {
  const heading = HEADING.exec(props.text);
  const parts = parseNoteInline(heading?.[2] ?? props.text);
  return (
    <Text
      className={cn(
        "text-base leading-6 text-foreground",
        heading !== null && "font-t3-bold text-lg",
        props.className,
      )}
    >
      {parts.map((part, index) =>
        part.kind === "text" ? (
          part.text
        ) : part.kind === "tag" ? (
          // oxlint-disable-next-line react/no-array-index-key -- parts are positional slices of one string
          <Text key={index} className="font-t3-medium text-primary">
            #{part.tag}
          </Text>
        ) : (
          <Text
            // oxlint-disable-next-line react/no-array-index-key -- parts are positional slices of one string
            key={index}
            accessibilityRole="link"
            className="text-md-link underline"
            onPress={() => props.onOpenTitle(part.title)}
          >
            {part.label}
          </Text>
        ),
      )}
    </Text>
  );
}
