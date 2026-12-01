// Adapted from Alek Notes, src/components/Nav.tsx (Icon)
import type { ReactNode } from "react";

// Stroke icons, 24px grid: one source for every Notes control.
const ICONS = {
  back: <path d="M10 6l-6 6 6 6M4 12h16" />,
  more: <path d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth="3" />,
} satisfies Record<string, ReactNode>;

export function Icon({ name }: { readonly name: keyof typeof ICONS }) {
  return (
    <svg
      data-n="n-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}
