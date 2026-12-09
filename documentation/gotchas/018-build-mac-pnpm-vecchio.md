---
type: gotcha
date: 2026-11-30
tags: [build, macos, pnpm, desktop]
---

# Build desktop sul MacBook: "packages field missing or empty"

**Sintomo**: `node scripts/build-desktop-artifact.ts --platform mac ...` si ferma a "Installing staged production dependencies" con `ERROR packages field missing or empty`.

**Causa**: sul MacBook c'è un pnpm 9.5 in `/usr/local/bin`. `vp install --prod` nella cartella di staging usa quello invece del pnpm 12.14 del progetto, e pnpm 9 vuole il campo `packages` in `pnpm-workspace.yaml`.

**Soluzione**: metti prima nel PATH il pnpm 12 di vite-plus:
`export PATH=$HOME/.local/share/vite-plus/package_manager/pnpm/12.14.0/pnpm/bin:$PATH`.
Non usare `node_modules/.bin` davanti al PATH: anche lì vp prende il pnpm 9.

Sull'iMac Omarchy invece `vp` non è nel PATH: lì va aggiunto `~/dev/astronave/node_modules/.bin`.
