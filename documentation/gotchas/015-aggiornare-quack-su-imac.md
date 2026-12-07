---
type: gotcha
date: 2026-12-02
tags: [linux, appimage, omarchy, deploy]
---

# Aggiornare Quack sull'iMac Omarchy fa crashare t3code

**Sintomo**: notifica "Process crashed: t3code" su Omarchy subito dopo un aggiornamento di Quack. `coredumpctl` mostra SIGBUS (BUS_ADRERR) per tutti i processi `/t3code` e per `t3-resource-monitor`, 2-3 secondi dopo il cambio di `~/.local/share/quack-app/Quack.AppImage`.

**Causa**: un AppImage legge di continuo dal proprio file, montato in `/tmp/.mount_Quack.*`. Se il file viene sovrascritto (`cp`/`scp` sopra), o si uccide il processo runtime `Quack.AppImage`, mentre Quack gira, il mount sparisce e tutti i processi muoiono. Non è la GPU: `--disable-gpu` non serve. Stesso problema per Tubo (`~/Applications/Tubo.AppImage`).

**Soluzione**: sull'iMac usare sempre

    ~/.local/bin/quack-update <nuovo Quack.AppImage>

Chiude Quack con SIGTERM, aspetta che esca, sposta la build vecchia in `Quack.old.AppImage`, mette la nuova con `mv` e riapre l'app. Mai `cp`/`scp` direttamente sopra `Quack.AppImage`.
