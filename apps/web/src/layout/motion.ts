import type { CSSProperties } from "react";

const REVEAL_STEP_MS = 70;

/** Delays a `.reveal` entrance by `step` steps so a page arrives in sequence. */
export function stagger(step: number): CSSProperties {
  return { animationDelay: `${step * REVEAL_STEP_MS}ms` };
}

/**
 * Inline custom properties for style objects.
 * `CSSProperties` has no keys for the `--*` names that CSS animations read, so
 * this cast widens the key type only; every value is already a string or number.
 */
export function cssVars(vars: Record<`--${string}`, string | number>): CSSProperties {
  return vars as CSSProperties;
}
