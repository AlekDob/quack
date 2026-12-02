---
type: gotcha
date: 2026-12-02
tags: [quack, sync, i18n]
---

# 010: upstream passa a General Translation v12 (chiavi nuove, formato nuovo, `gt("...")` non più estratto)

**Sintomo.** Dopo il merge `it.json` ha pochissime chiavi in comune con `en.json` (web 1396 su 10613) e `gt generate` avvisa "Skipped a string call of a translation function" sui nostri file.

**Causa.** Upstream ha spostato GT a v12: gli hash delle chiavi sono cambiati, le stringhe con variabili sono array (`["Thread on ", ["machine"]]`, plural `["n", "plural", {one, other}]`, rich text con `d.b`), e vengono estratti solo i template: `gt\`...\``, `gt({ context: "..." })\`...\``, `plural`/`part`.

**Soluzione.** (1) Converti i nostri `gt("testo {x}", { x })` in template (duck, Sidebar, ComposerPlanModeChip, lista thread mobile, ThreadSelectionToolbar...), `$context` diventa `gt({ context })`; plural con `plural({ count }, { one: part\`..\`, other: part\`..\` })`. (2) `gt generate`in web, mobile, desktop. (3) Rimappa`it.json`dal vecchio testo inglese al nuovo (solo le stringhe semplici), poi`translate-it.mjs`per il resto: ora capisce il formato v12, accetta le voci buone di un batch e ritenta solo le sbagliate. Le chiavi con`"=1"` nei plural spesso falliscono: traducile a mano.
