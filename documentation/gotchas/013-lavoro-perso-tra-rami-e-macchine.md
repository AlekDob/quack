---
type: gotcha
date: 2026-12-02
tags: [git, sync, deploy, brain]
---

# Lavoro perso tra rami e macchine

**Sintomo**: dopo un aggiornamento, su una macchina mancano funzioni che "c'erano" (Task e Calendario dentro Brain, #tag colorati, separatori della sidebar).

**Causa**: il 1° dicembre il VPS girava dal ramo `feat/bots-tasks-planner` e l'iMac aveva modifiche mai committate. Il sync con upstream ha rifatto Brain su `main` senza quei 14 commit. Aggiornando VPS e iMac a `main`, le funzioni sono sparite.

**Soluzione / regola**:

- Prima di un sync upstream o di riscrivere una feature: `git fetch && git branch -r --no-merged origin/main` e `git log origin/main..<ramo>` per ogni ramo vivo. Porta dentro o scarta in modo esplicito.
- Prima di aggiornare una macchina (VPS, iMac, MacBook): `git status` e `git log origin/main..HEAD` lì. Niente modifiche solo locali, niente macchine che girano da un ramo diverso da `main`.
- Si compila sempre da un checkout pulito di `main` (un worktree accanto al repo), mai da una cartella con lavoro di altre sessioni.
