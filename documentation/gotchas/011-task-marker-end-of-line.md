---
type: gotcha
date: 2026-12-01
tags: [notes, tasks, blocks, editor]
---

# task-marker-end-of-line

**Symptom:** after splitting or joining a `#task` block (Enter or Backspace in the editor) the task is duplicated, loses its id, or the marker ends up in the middle of the text.

**Cause:** the marker `#task ^t-<uuid>` lives at the end of the line and identifies the block. If it is moved or copied to the new block, two blocks share one id, or the original block stops being a task.

**Fix:** always separate the marker with `splitTaskMarker` (`packages/shared/src/quackNotes.ts`), as `apps/web/src/quack/notes/lib/blocks.ts` and `ui/BlockRow.tsx` do. Split and join keep the marker on the original block, at the end. Never move it mid-line.
