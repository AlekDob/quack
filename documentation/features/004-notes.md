---
type: feature
date: 2026-12-01
tags: [quack, web, notes, task, calendario]
---

# 004: Notes, la memoria condivisa (con Task e Calendario come viste)

Notes sta dentro Quack. Le note sono file markdown, uguali per la persona e per gli agenti (ognuno vede solo ciò che gli è permesso). Task e Calendario non sono più cose a parte: sono due viste di Notes.

| Campo          | Valore                                                                                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cosa fa        | Blocchi di testo con link `[[nota]]`, #tag, backlink, ricerca, grafo, daily (`Daily/AAAA-MM-GG`)                                                                                                                                     |
| Dove si vede   | `/notes`. Tab Task e Calendario con `/notes?view=tasks`; `/tasks` fa redirect lì. Nella barra laterale non c'è più la riga Task                                                                                                      |
| Task = nota    | Ogni task o routine è una nota in `Task/` o `Routine/` con frontmatter (`tipo`, `task_id`, `stato`, `progetto`, `non_prima`, `scadenza`, `completato`, ...). `quack_tasks` è solo un indice ricostruito dalle note                   |
| Blocco `#task` | Un blocco `- [ ] testo #task ^t-<uuid>` in qualsiasi nota è un task, e viceversa. Il task creato col + nasce nel daily di oggi                                                                                                       |
| Campi del task | Data, Scadenza, Stato: chip con input date nativo. Checkbox rossa custom. Il marcatore `#task ^t-...` è nascosto in modifica                                                                                                         |
| Aspetto        | Pallino semplice grande 0.9 x size, come quelli tipizzati. Più spazio tra i blocchi (`--n-row` 34px)                                                                                                                                 |
| Codice         | Web: `apps/web/src/quack/notes/` (`ui/BlockRow.tsx`, `lib/blocks.ts`, `ui/TaskFields.tsx`). Server: `apps/server/src/quack/notes/` (`taskNotes.ts`, `taskIndex.ts`, `blockTasks.ts`). Condiviso: `packages/shared/src/quackNotes.ts` |
| Come si cambia | Mai scrivere `quack_tasks`: usa `PlannerService` o `NotesService` (gotcha 010). Marcatore a fine riga: gotcha 011                                                                                                                    |

## Limiti noti

- Spostare un blocco tra note può perdere il task.
- Rinominare una nota non aggiorna i `[[link]]`.
- La vista Data vede solo 61 giorni.
- Titoli doppi diventano "Titolo 2".
- Nessuno zoom sui blocchi `#task`.
- In modifica il `[ ]` resta visibile.
- Cancellare una nota task, o cambiarne il tipo, cancella il task e le sue voci in calendario.
