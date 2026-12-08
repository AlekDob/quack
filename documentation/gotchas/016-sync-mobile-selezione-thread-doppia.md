---
type: gotcha
date: 2026-12-07
tags: [quack, sync, mobile, git]
---

# Sync notturno: selezione thread su mobile esiste due volte

**Sintomo**: `git merge upstream/main` dà conflitti pesanti in `apps/mobile/src/features/threads/thread-list-v2-items.tsx` (8 zone), `threadListV2.ts`, `HomeScreen.tsx`, `HomeRouteScreen.tsx`, `WorkspaceToolbar.tsx` e relativi test.

**Causa**: upstream ha aggiunto la propria selezione multipla dei thread (#49756: `packages/client-runtime/src/state/threadSelection.ts`, `apps/mobile/src/state/use-thread-selection.ts`). Noi abbiamo la modalità Modifica stile Mail (`features/home/thread-selection*.ts`, `ThreadSelectionToolbar.tsx`, pallino non letto, swipe). Sono due implementazioni della stessa cosa nei stessi file.

**Soluzione** (presa nel merge dell'8/12): teniamo la selezione di upstream e ci rimettiamo sopra pallino non letto, swipe stile Mail, anteprima su due righe e `PaperiStories`. I vecchi file della modalità Modifica Quack restano ma non sono più usati: da togliere.

Altri conflitti dello stesso merge, tutti meccanici: `mobileTheme.ts` ora è un re-export di `@t3tools/shared/mobileTheme` (rimettere l'etichetta "Quack" lì), `brandAssets.ts` e `android-splash-icon-prod.png` cancellati da noi e toccati da upstream (tenere cancellati), `packages/shared/package.json` (tenere entrambi gli export), `formatContextWindowTokens` ora prende anche la lingua, `ComposerSurface.Main` non esiste più (usare `composerMainSurfaceClassName`).

Cataloghi lingua: merge a livello di chiavi (base/ours/theirs con `git show :1/:2/:3`), poi `pnpm run i18n:generate` in web e mobile, `scripts/quack/translate-it.mjs` e `vp fmt` sui JSON. Il merge di testo `--union` rompe i plurali.
