---
type: feature
date: 2026-12-02
tags: [quack, web, brain, task, calendario]
---

# 004: Task e Calendario dentro Brain (i task sono note)

Task e Calendario non sono più pagine a parte: sono due viste di Brain, accanto a Journal, Search e Graph.

| Campo          | Valore                                                                                                                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dove si vede   | `/notes?view=tasks` e `/notes?view=calendar`; `/tasks` porta lì. Nella barra laterale c'è solo Brain. Sull'iPhone restano i Task e il Calendario nativi del tab Quack                             |
| Task = nota    | Ogni task o routine è una nota in `Task/` o `Routine/` con il frontmatter `tipo`, `task_id`, `stato`, `progetto`, `non_prima`, `scadenza`, `completato`, `archiviato`. Gotcha 011                 |
| Blocco `#task` | `- [ ] testo #task` in qualsiasi nota diventa un task (`^t-<id>` a fine riga, nascosto). Spunta, testo e togliere `#task` cambiano il task; il planner riscrive il blocco. Gotcha 012             |
| Task col +     | Un task creato dalla persona nel planner finisce anche nel journal di oggi come blocco `#task`; quelli dei Paperi no                                                                              |
| Campi          | Sotto il blocco: Data (giorno nel calendario), Scadenza, Stato. Una nota task ha il bottone Segna come fatto / Riapri. Dal planner, menu "Apri nota"                                              |
| Codice         | Server `apps/server/src/quack/tasks/`; web `apps/web/src/quack/notes/` (`BlockRow.tsx`, `TaskFields.tsx`, `TaskControl.tsx`, `lib/rebase.ts`); condiviso `packages/shared/src/quackTaskBlocks.ts` |

## Limiti noti

- Spostare un blocco `#task` in un'altra nota: il task si archivia quando sparisce dalla prima e torna attivo quando la seconda si salva.
- La Data vede i giorni fino a 61 giorni avanti.
- Titoli doppi diventano "Titolo 2" nel nome della nota e quindi nel task.
