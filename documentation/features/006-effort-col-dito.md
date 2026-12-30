---
type: feature
date: 2026-12-30
tags: [quack, mobile, composer, effort]
---

# 006: cambiare effort col dito (app telefono)

Tieni premuto il pulsante del modello nel campo di scrittura e scorri: a destra l'effort sale, a sinistra scende. Il tocco breve apre le impostazioni come prima.

| Campo        | Valore                                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Dove si vede | Chat aperte e chat nuove, in `apps/mobile` (iPhone e Android)                                                            |
| Cosa mostra  | Una bolla sopra il campo con nome del livello e barrette; una vibrazione a ogni livello                                  |
| Salvataggio  | Una volta sola, quando alzi il dito. Se il gesto viene interrotto non cambia niente                                      |
| Quando manca | Modelli senza livelli di effort, o messaggio che contiene "Ultrathink"                                                   |
| Codice       | `apps/mobile/src/features/quack/effort/` (`effortLevels.ts` regole, `EffortScrub.tsx` gesto e bolla), montato in `ThreadComposer.tsx` |

## Limiti noti

- Non c'è in `apps/mobile-nitro`, che Quack non distribuisce.
- 20 px per livello: il pulsante è vicino al bordo destro e lo spazio per salire è poco.
