---
type: gotcha
date: 2026-12-02
tags: [vps, environments, paperi, notes, pairing]
---

# vps-ha-due-server

**Symptom:** Mac, iMac and iPhone show different Paperi and Notes even though "the VPS" is linked.

**Cause:** the VPS runs two servers. `vps-7f2831dd` (`t3code.service`, port 3773) is stock T3 0.1.7 with no Paperi or Notes. "Quack VPS" (`quack-vps.service`, port 3774, tailnet https port 4774, code in `/mnt/data/quack/src`, data in `/mnt/data/quack/home`) has them. Devices were linked only to the first one, so each used its own local server.

**Fix:** on each device add "Quack VPS" as an environment, then pick it in Settings > Display > Quack server. Pairing link: on the VPS run `cd /mnt/data/quack/src/apps/server && PATH=/mnt/data/quack/node-v26.13.1-linux-x64/bin:$PATH node src/bin.ts auth pairing create --base-dir /mnt/data/quack/home --ttl 30m --label <device> --base-url https://vps-7f2831dd.tail9152bc.ts.net:4774`, then open the printed `Pair URL`. A link works for one device only.
