---
type: gotcha
date: 2026-12-09
tags: [sync, i18n, merge]
---

# Sync T3: conflitti nei cataloghi `translations/*.json`

**Sintomo**: il merge di upstream va in conflitto su tutti i cataloghi (de, en, es, fr, ja, ko, pl, pt-BR, ru, sv, zh) di web e mobile, con blocchi di migliaia di righe.

**Causa**: sono file generati da `gt generate`, e noi e T3 aggiungiamo/togliamo chiavi vicine tra loro.

**Soluzione**: non risolvere a mano. Unisci per chiave dai tre stage di git (base, nostro, loro): vince upstream, restano solo le chiavi aggiunte da noi. Poi `pnpm exec vp fmt` sui file (senza, il diff è enorme), commit del merge, `vp run i18n:generate` in `apps/web` e `apps/mobile`, `node scripts/quack/translate-it.mjs`, di nuovo `vp fmt` e `pnpm run i18n:check`.
Il merge va fatto nella cartella principale: `sync-upstream.sh` fa `git checkout main`, che in un worktree fallisce.

**2026-12-10**: la cartella principale aveva 294 file modificati a mano, quindi `sync-upstream.sh` si ferma (albero sporco). Il merge è stato fatto in un worktree pulito (HEAD = origin/main) con gli stessi passi a mano e poi `git push origin HEAD:main` (fast-forward). Non toccare il lavoro non committato della cartella principale.
