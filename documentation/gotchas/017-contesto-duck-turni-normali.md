---
type: gotcha
date: 2026-12-07
tags: [papero, duck, mention, server, dev]
---

# Il contesto dei Duck si perde sui turni normali

**Sintomo**: un Duck chiamato con `@` in chat di progetto risponde come un Claude generico ("Mi chiamo Claude"), senza identità né memoria. Nei trace `.t3/userdata/logs/server.trace.ndjson` non compare nessuno span `PaperoTurnContext.prepare`.

**Causa**: in `ProviderTurnStartService` il turno passa da `startWithHandoffs` solo se c'è contesto in sospeso (`carriesPendingContext`). Un messaggio normale non ha contesto in sospeso, quindi va dritto a `session.startTurn` e salta `PaperoTurnContext.prepare`.

**Soluzione**: il controllo `paperoPending` manda il turno da `startWithHandoffs` anche quando `prepare` restituisce testo. Test in `ProviderTurnStartService.test.ts`.

**Dev da worktree**: le chat senza progetto risultano spente, perché la cartella `.t3` sta dentro il repo git. Per provare un Duck bisogna dargli un progetto.
