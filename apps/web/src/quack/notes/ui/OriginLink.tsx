// Adapted from Alek Notes, src/components/OriginLink.tsx
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useGT } from "gt-react";

import { Icon } from "./Icon.tsx";

/**
 * Reached through a cross link ([[link]], backlink, search, lists): shows where you came from and
 * goes back there. Not a parent, so it stays out of the breadcrumb.
 */
export function OriginLink() {
  const gt = useGT();
  const location = useLocation();
  const navigate = useNavigate();
  const router = useRouter();
  const from = location.state.quackNotesNav?.from;
  if (!from) return null;
  const label = from.label ?? gt("previous page");
  // Same tab, one step later: real Back keeps scroll and selection of the origin.
  const back = () =>
    location.state.__TSR_index === from.idx + 1
      ? router.history.back()
      : void navigate({ to: "/notes", search: from.target });
  return (
    <button
      type="button"
      data-n="origin"
      onClick={back}
      aria-label={gt("Back to {label}", { label })}
    >
      <Icon name="back" />
      <span>{gt("from {label}", { label, $context: "the page a link was followed from" })}</span>
    </button>
  );
}
