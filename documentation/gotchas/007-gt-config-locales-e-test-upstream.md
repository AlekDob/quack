---
type: gotcha
date: 2026-11-29
tags: [astronave, sync, i18n, typecheck]
---

# 007: `gt.config.json` in conflitto e test di upstream che non compila

**Sintomo.** Il sync va in conflitto su `apps/{web,desktop}/gt.config.json` (riga `locales`), oltre ai cataloghi (gotcha 006). Dopo il merge, il typecheck di `apps/web` fallisce su un test nuovo di upstream.

**Causa.** Upstream aggiunge lingue (il 29/11 `pl`) sulla stessa riga dove noi abbiamo `it`. I test nuovi di upstream costruiscono oggetti senza i campi che abbiamo aggiunto noi (es. `togglePlanMode` in `composerCommandKey.ts`).

**Soluzione.** Nei `gt.config.json` tieni l'unione delle lingue, in ordine alfabetico, con `it` incluso. Sui cataloghi segui la 006. Per il test: aggiungi il campo mancante (`togglePlanMode: null`). Mobile non ha `it`: nessun conflitto lì.
