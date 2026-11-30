---
type: gotcha
date: 2026-11-30
tags: [quack, sync, mobile]
---

# 008: il sync va in conflitto sulla lista thread mobile (swipe, riga, contesto tab)

**Sintomo.** Conflitti in `thread-list-v2-items.tsx`, `thread-swipe-actions.tsx`, `WorkspaceRootScreen.tsx`, `HomeRouteScreen.tsx`, oltre ai cataloghi (gotcha 006).

**Causa.** Upstream ha rifatto quei file: la riga usa `ThreadRowLines` (con `belowTitle`, `topTrailing`), lo stato col helper `threadRowStatusLabel`, le azioni di swipe stanno in `SwipeActionSlot`, il contesto tab è `useWorkspaceTabControls` + `useWorkspaceTabsSelector` (non più `useWorkspaceTabs` con lo stato dentro).

**Soluzione.** Prendi la struttura di upstream e rimetti i nostri pezzi: puntino non letto (`ThreadUnreadDot` in un `View` attorno a `ThreadRowLines`, `unread: false` in `threadRowStatusLabel` perché niente "Done"), anteprima a due righe e `ThreadSearchMatchExcerpt` dentro `belowTitle`, `closingMenu(...)` sul `primaryAction`, azione sinistra in `SwipeActionSlot`, `{ ...controls, bottomClearance }` col titolo "N selected". `DONE_STATUS_LABEL` deve restare (la usa upstream). Limite noto: il titolo segue la forma del layout (1 o 2 righe), non sempre 1 riga come prima con l'anteprima.
