---
type: gotcha
date: 2026-12-03
tags: [quack, sync, git]
---

# Sync notturno: il checkout principale è sporco e indietro

**Sintomo**: `scripts/quack/sync-upstream.sh` in `~/projects/astronave` si ferma ("working tree is not clean"). Lì ci sono centinaia di file non committati (indici rigenerati, lavoro in corso) e `main` locale è molto indietro rispetto a `origin/main`.

**Causa**: il checkout principale non viene tenuto allineato; il lavoro vero passa dai worktree T3 (`~/.t3/worktrees/astronave/*`), che partono da `origin/main`.

**Soluzione**: fare il sync in un worktree pulito alla punta di `origin/main`: `git merge --no-edit upstream/main`, risolvere, poi i passi dello script (`pnpm install --frozen-lockfile`, `translate-it.mjs`, `vp fmt` sui tre `it.json`, `i18n:check`, typecheck) e `git push origin HEAD:main` (fast-forward). Senza `vp fmt` il traduttore riscrive gli `it.json` con altra indentazione e il diff esplode (28000 righe).

Conflitti ricorrenti: i cataloghi `translations/*.json` (upstream e noi aggiungiamo chiavi in fondo: si tengono entrambe le parti) e i file nostri che upstream sposta (es. `ScratchThreadPromotion.ts` finito in `ThreadWorkspaceService.ts`: cercare dove è andata la logica e rimettere lì la modifica).
