---
type: gotcha
date: 2026-12-01
tags: [notes, tasks, quack_tasks, planner]
---

# task-notes-index

**Symptom:** you edit `quack_tasks` directly (SQL or a quick fix) and the change is overwritten. Or a task disappears.

**Cause:** the task note is the source of truth. `quack_tasks` is an index rebuilt from the notes, so any row written by hand is replaced on the next sync.

**Fix:** change tasks through `PlannerService`, or by writing the note through `NotesService`. Never write the table.
