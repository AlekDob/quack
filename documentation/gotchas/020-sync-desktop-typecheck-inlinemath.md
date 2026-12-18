---
type: gotcha
date: 2026-12-18
tags: [sync, typecheck, desktop]
---

# Sync T3: typecheck desktop si rompe su `inlineMath` in `markdownLinks.ts`

**Sintomo**: dopo il merge del 2026-12-18, `pnpm exec effect-tsgo tsrs --noEmit` in `apps/desktop` dice `packages/shared/src/markdownLinks.ts(535,9): error TS2367 ... '"inlineMath"' have no overlap`. Shared, web, server e mobile passano.

**Causa**: T3 ha aggiunto il confronto con `"inlineMath"` in `markdownLinks.ts`. Il tipo arriva dall'aggiunta di `remark-math` ai tipi mdast, ma il programma di desktop raggiunge il file (via `client-runtime` `state/server.ts` -> `workflows.ts`) senza mai caricarla. Non e' nostro: `package.json`, lockfile e tsconfig sono uguali a upstream e le nostre modifiche in `shared` aggiungono solo file.

**Soluzione**: non risolto, il sync non e' stato pushato. Da decidere: aspettare che T3 lo sistemi, oppure un import di soli tipi di `remark-math` in `markdownLinks.ts` (un file di T3 in piu' da tenere nei conflitti).

**Altro dello stesso sync**: il nostro `SkillsPanel` vuole `ServerProviderSkill[]` (con `enabled`), ma `timelineSkills` ora e' `ProviderMentionSkill[]` (T3 l'ha ristretto): in `ChatView.tsx` usa `resolveProviderSkillsForCwd` per il pannello.
