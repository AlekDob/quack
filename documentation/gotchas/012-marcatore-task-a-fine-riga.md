---
type: gotcha
date: 2026-12-02
tags: [quack, brain, task, blocchi, editor]
---

# 012: il marcatore `^t-<id>` di un blocco #task resta a fine riga

**Sintomo.** Dopo Invio o Backspace in un blocco `#task` il task si duplica, perde il suo id, o il marcatore finisce in mezzo al testo.

**Causa.** Il server segna il blocco con `^t-<id>` a fine riga: è quello che lega il blocco al task. Se il marcatore passa al blocco nuovo, due blocchi hanno lo stesso id; se si perde, il blocco non è più quel task.

**Soluzione.** Separa sempre il marcatore con `splitTaskMarker` (`packages/shared/src/quackTaskBlocks.ts`), come fanno `splitBlock`/`joinWithPrevious` in `apps/web/src/quack/notes/lib/blocks.ts` e `BlockRow.tsx`. Non spostarlo mai a metà riga.
