---
type: gotcha
date: 2026-12-02
tags: [quack, brain, task, quack_tasks, planner]
---

# 011: un task è una nota, e le due copie si tengono allineate

**Sintomo.** Cambi `quack_tasks` a mano (SQL) o una nota `Task/*.md` a mano nel database, e al riavvio il cambio sparisce o torna indietro.

**Causa.** Ogni task ha due copie: la riga in `quack_tasks` (con l'ordine `rank` e il calendario) e la nota in `Task/` o `Routine/` (frontmatter `tipo`, `task_id`, `stato`, `scadenza`...). `PlannerService` e `NotesService` aggiornano l'altra copia nella stessa transazione (`apps/server/src/quack/tasks/`). All'avvio `reconcileTaskNotes` confronta le due: vince quella con `updated_at` più recente.

**Soluzione.** Cambia i task solo con `PlannerService` o scrivendo la nota con `NotesService`, mai la tabella o la nota direttamente. Cancellare una nota task, o togliere `#task` da un blocco, archivia il task (non lo cancella): si recupera dal planner.
