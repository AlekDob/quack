---
type: gotcha
date: 2026-12-02
tags: [quack, mobile, ios, pairing, environments]
---

# iPhone: le chat del Mac o gli agenti non compaiono

## 1. Sul Mac ci sono due server chiamati "HQ-ALEDOB"

**Sintomo.** L'iPhone è abbinato al MacBook, ma le sessioni che vedi sul Mac (questa chat, wacebo…) non ci sono.

**Causa.** Sul MacBook girano due server, tutti e due con l'etichetta `HQ-ALEDOB`:

| App            | Dati           | Porta | Cosa contiene                            |
| -------------- | -------------- | ----- | ---------------------------------------- |
| T3 Code (Beta) | `~/.t3`        | 3773  | le sessioni di lavoro (circa 700 thread) |
| Quack.app      | `~/.astronave` | 3774  | i thread di Quack                        |

Per vederle sul telefono va abbinato quello giusto.

**Soluzione.** Il codice si crea per il server che contiene i thread:

- `T3CODE_HOME=~/.t3 /opt/homebrew/bin/t3 auth pairing create --ttl 30m --base-url http://100.89.38.120:3773`
- per Quack.app: `T3CODE_HOME=~/.astronave ~/.astronave/bin/t3 auth pairing create --ttl 30m --base-url http://100.89.38.120:3774`

`100.89.38.120` è l'IP Tailscale del Mac. Quack.app accetta connessioni dalla rete solo con `"serverExposureMode": "network-accessible"` in `~/.astronave/userdata/desktop-settings.json`. Quack va chiuso prima di cambiarlo e poi riaperto.

Quack VPS è un altro server ancora, diverso da T3 sul VPS: `quack-vps.service`, raggiungibile su `https://vps-7f2831dd.tail9152bc.ts.net:4774`. Il codice si crea con `node src/bin.ts auth pairing create --base-dir /mnt/data/quack/home` dentro `/mnt/data/quack/src/apps/server`.

## 2. Gli avatar degli agenti non compaiono

**Causa.** Il telefono usa come server Quack quello scelto in Impostazioni > Generale > Server Quack. Se non ne hai scelto uno, usa il **primo** ambiente collegato, che può essere un server senza agenti (per esempio T3 sul VPS).

**Soluzione.** Scegli Quack VPS in Impostazioni > Generale > Server Quack. Se il server scelto non risponde, la fila degli avatar mostra "Gli agenti non sono su questo server" e porta lì.

## 3. Il Brain su iPhone dice "Notes could not open"

**Causa.** Il Brain sul telefono è la pagina `/notes` del server Quack in una WebView. Quack VPS gira dal sorgente (`node src/bin.ts serve`): senza `apps/web/dist` risponde 503 "No static directory configured".

**Soluzione.** Sul VPS: `cd /mnt/data/quack/src/apps/web && PATH=/mnt/data/quack/node-v26.13.1-linux-x64/bin:$PATH ../../node_modules/.bin/vp build` (circa 2 minuti), poi `systemctl --user restart quack-vps.service`. Va rifatto dopo ogni aggiornamento del codice sul VPS.

## 4. Dopo aver aperto il Brain, il telefono perde il server ("environment credential is invalid")

**Causa.** La WebView del Brain usa `sharedCookiesEnabled`: su iOS il cookie della pagina finisce nel contenitore cookie dell'app, e le chiamate dell'app partono con quel cookie più la chiave DPoP. Il server sceglieva il cookie prima dell'header, trovava una sessione senza DPoP e rispondeva 401.

**Soluzione.** `selectRequestCredential` (`apps/server/src/auth/EnvironmentAuth.ts`) ora preferisce l'header `Authorization` (Bearer o DPoP) al cookie. Il server va aggiornato; l'app no.
