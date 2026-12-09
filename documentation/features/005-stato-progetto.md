---
type: feature
date: 2026-12-09
tags: [quack, web, brain, progetti, server]
---

# 005: Stato del progetto (stile Linear) nella chat nuova

Una chat nuova di progetto mostra lo stato del progetto al posto del Duck grande. Lo stato è una nota del Brain e si aggiorna da solo dopo i turni.

| Campo        | Valore                                                                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dove si vede | Pagina della chat nuova di un progetto (web e desktop). Le chat senza progetto tengono il Duck                                                                                              |
| La nota      | `Progetti/<nome>.md` con `tipo: progetto`, `progetto: <ProjectId>`, `salute: in linea / a rischio / in ritardo`, `aggiornato:`; poi l'ultimo aggiornamento e `## Prossimi passi`            |
| Card         | Pallino e salute, da quanto è aggiornata, primo paragrafo, fino a 3 prossimi passi, anello dei task del progetto (fatti / totali), "Apri nel Brain". Sta sotto il campo di testo; nelle finestre basse solo salute e testo. Senza nota: "Crea stato" |
| Automatico   | 2 minuti dopo l'ultimo turno finito del progetto il modello dei testi (Impostazioni, lo stesso dei titoli: metti Haiku) legge nota e ultimo lavoro e riscrive la nota, o risponde NO_CHANGE |
| Spegnerlo    | `auto: no` nella nota, oppure cancellare la nota                                                                                                                                            |
| Codice       | Server `apps/server/src/quack/ProjectStatusService.ts`; condiviso `packages/shared/src/projectStatus.ts`; web `apps/web/src/quack/projectStatus/ProjectStatusCard.tsx` (montata in `ChatView.tsx`)                      |

## Limiti noti

- L'aggiornamento gira sul server del progetto: se il Brain (server Quack) è su un'altra macchina, quel progetto non si aggiorna.
- L'attesa vive in memoria: un riavvio del server nei 2 minuti la perde.
- Le chat dei Duck non aggiornano lo stato. Mobile non ancora.
