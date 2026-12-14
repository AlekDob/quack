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

**2026-12-12**: tre trappole nuove nel sync a mano.
- Il typecheck non e' piu' `vp run typecheck` nei pacchetti: ora e' `pnpm exec effect-tsgo tsrs --noEmit` dentro `packages/shared`, `apps/web`, `apps/desktop`, `apps/server` (e `apps/mobile`). `sync-upstream.sh` e' aggiornato.
- Dopo il merge con conflitti, `vp run i18n:generate` riempie `it.json` con il testo inglese delle chiavi nuove, e `translate-it.mjs` poi dice "0 keys to translate". Prima di tradurre togli da `it.json` le chiavi nuove uguali a `en.json` (web e mobile), poi lancia lo script.
- L'hook di pre-commit `vp staged` si pianta su un merge da centinaia di file. Commit del merge con `git commit --no-verify` (i cataloghi sono gia' formattati con `vp fmt`).
- Conflitti di codice: se T3 e noi aggiungiamo funzioni sorelle nello stesso punto (es. Claude: categorie del contesto nostre e soglia di compattazione di T3) tieni tutte e due. Dopo, il typecheck trova i pezzi sparsi (nomi rinominati come `routeThreadRef` -> `panelThreadRef`, `archivedShellSnapshot` doppio).

**2026-12-13**: stessi passi a mano, nuovi conflitti di codice.
- T3 ha tolto `ClientSettingsPatch` come Schema (ora `type ClientSettingsPatch = Partial<ClientSettings>`): prendi il lato T3 e tieni solo il nostro campo dentro `ClientSettingsSchema`.
- Claude adapter: T3 ha sostituito `announceMcpSignIns` con `reportMcpStartupFailures`. Tieni la sua e il nostro `readContextCategories`, togli la vecchia.
- `pnpm exec vp fmt` va lanciato anche sui file di codice toccati dal merge, non solo sui json.


**2026-12-14**: nuovi conflitti di codice.
- T3 ha riscritto `ClaudeAdapterV2.test.ts` (suite su `makeClaudeHarness` e `ClaudeQueryFake`). Prendi il lato T3 (`git checkout --theirs`) e riporta i nostri test dentro la nuova suite; per il test del contesto basta `query: { contextUsage }` e l'opzione `contextUsage` in `ClaudeQueryFake.ts`.
- Lista thread mobile: `resolveThreadListV2SwipeActions` ora sta in `@t3tools/client-runtime/state/thread-list`, e T3 ha i pulsanti di scorrimento scelti dall'utente (`resolveThreadSwipeButtons`). I gesti Mail nostri restano; il menu "Altro" si costruisce da `[buttons.primary, buttons.secondary]`. Senza pulsanti configurati la riga non scorre (come in T3).
- `BranchToolbar`: T3 ha un solo `runContextProps` con `mode` "machine"/"workspace". Prendi il suo lato e rinomina dentro `runContextProps` le nostre prop (`worktreeSeeds`, `onUseWorktree`).
