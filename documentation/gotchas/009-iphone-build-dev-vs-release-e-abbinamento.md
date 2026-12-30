---
type: gotcha
date: 2026-11-30
tags: [quack, mobile, ios, pairing]
---

# 009: su iPhone compare "Searching for development servers" e il QR non si può scansionare

**Sintomo.** Aprendo Quack su iPhone si vede la schermata Expo "Development Servers / npx expo start". Poi, in "Aggiungi ambiente", l'app chiede di scansionare un QR che sta solo sullo schermo del server.

**Causa.** La build installata era la variante `development` (`com.studiofuturo.quack.dev`, `developmentClient: true`): non contiene il JS e lo scarica da Metro. Il QR di abbinamento si scansiona da un altro schermo, non dallo stesso telefono.

**Soluzione.**

- App che funziona da sola: dal Mac con l'iPhone collegato, in `apps/mobile`, `APP_VARIANT=production EXPO_NO_GIT_STATUS=1 npx expo prebuild --clean --platform ios && npx expo run:ios --configuration Release --no-bundler --device <udid>` (udid da `xcrun devicectl list devices`). Firma col team `FC38UVV3V3`, si installa accanto alla dev build. Se il telefono è bloccato, l'installazione riesce lo stesso, ma l'avvio automatico fallisce.
- Abbinamento senza QR: sul server `T3CODE_HOME=/home/ubuntu/.t3 t3 auth pairing create --ttl 30m --label "iPhone" --base-url <indirizzo>`, poi in "Aggiungi ambiente" scrivi a mano Indirizzo e Codice. L'indirizzo T3 Connect del VPS (`https://prod-…t3coderelay.com`) si verifica con `curl <url>/.well-known/t3/environment`, che risponde col `label` della macchina.

**Build lanciata via SSH dal VPS (2026-12-30).**

- `codesign` fallisce con `errSecInternalComponent`: via SSH il Portachiavi è chiuso. Va aperto nella stessa sessione SSH della build con `security -i`, passando `unlock-keychain -p "<password>" <login.keychain-db>` da stdin (mai come argomento). La password si chiede ad Alek con `request_secret`, file, e si cancella dopo.
- L'iPhone riceve l'app anche via Wi-Fi, senza cavo: `xcrun devicectl list devices` deve dire "available (paired)".
- Metti pnpm 12.26 di vite-plus davanti al PATH e copia il `.env` della cartella principale nel worktree, altrimenti l'app resta senza T3 Connect.
- La build occupa circa 12 GB (worktree e DerivedData): toglili alla fine.
