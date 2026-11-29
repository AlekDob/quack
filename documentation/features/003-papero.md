---
type: feature
date: 2026-11-29
tags: [quack, web, papero, mascotte]
---

# 003: il tuo Papero, il compagno delle chat

Prima si chiamava Astro (astronauta con volto LED). Dal 2026-11-29 è un papero scelto dalla persona.

| Campo                 | Valore                                                                                                                                                                                                                                 |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cosa fa               | Un papero (uno dei 36 avatar di Quack) è la faccia delle chat senza progetto                                                                                                                                                           |
| Dove si vede          | Sopra il titolo di ogni nuova chat. Nella barra laterale accanto a "Quack" c'è il logo papero (`QuackLogo`), non cliccabile                                                                                                            |
| Saluto                | Nelle chat senza progetto il titolo dice "Ciao, sono {nome}. Da dove partiamo?" (nome di default "Papero")                                                                                                                             |
| Personalizza          | Bottone "Personalizza" sotto il papero, oppure Impostazioni > Papero (`/settings/papero`): nome e "Scegli il tuo Papero" (griglia dei 36 paperi)                                                                                       |
| Salvataggio           | Per dispositivo, in localStorage (`quack:papero`: `name`, `duck`, `onboarded`, `pendingAbout`). Le preferenze del vecchio Astro (`astronave:astro`) non vengono lette: il primo avvio ricompare                                        |
| Codice                | `apps/web/src/duck/` (cervello puro in `duckBrain.ts`, RPC in `duckBrainFiles.ts`, preferenze e immagini in `duckPrefs.ts`, avatar in `ducks/*.webp` a 256 px)                                                                         |
| Primo avvio           | Prima della schermata "Su cosa lavoriamo?": "Crea il tuo Papero" (nome, papero, "Due righe su di te"), poi "Avanti". Il testo resta in coda (`pendingAbout`) finché una sincronizzazione riuscita non lo aggiunge a `USER.md`          |
| Impostazioni > Papero | Aspetto; "Chi è il tuo Papero", "Cosa sa di te" e "Memoria" con Salva e "Versioni"; "Archivio" in sola lettura; "Abilità imparate"                                                                                                     |
| Cervello              | Nella cartella `scratch`: `CLAUDE.md` e `AGENTS.md` gestiti dall'app, più la cartella `astro/` (`ASTRO.md`, `USER.md`, `MEMORY.md`, `skills/`, `archivio/`, `versioni/`). La cartella tiene il vecchio nome per non perdere la memoria |
| Agenti supportati     | Claude Code legge `CLAUDE.md` nella cartella `scratch`, che importa i file con `@astro/...`. Gli altri agenti leggono la copia di `AGENTS.md` che il server mette nella cartella della chat                                            |
| Quando si aggiorna    | `syncDuckBrain()`: prima chat senza progetto della sessione, apertura di Impostazioni > Papero, fine del primo avvio. Cambio nome: riscrive solo `CLAUDE.md`/`AGENTS.md`                                                               |
| File di T3 toccati    | `DraftHeroHeadline.tsx`, `SidebarChrome.tsx`, `NoProjectsHero.tsx`, nav delle impostazioni (vedi `QUACK.md`)                                                                                                                           |
