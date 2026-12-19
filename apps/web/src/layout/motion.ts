import type { CSSProperties } from "react";

/**
 * Inline custom properties for style objects.
 * `CSSProperties` has no keys for the `--*` names that CSS animations read, so
 * this cast widens the key type only; every value is already a string or number.
 */
export function cssVars(vars: Record<`--${string}`, string | number>): CSSProperties {
  return vars as CSSProperties;
}
