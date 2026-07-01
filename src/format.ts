/**
 * Display a value with its uncertainty following the standard convention:
 *   1. round the uncertainty to `sigFigs` significant figures,
 *   2. round the value to the same decimal place,
 *   3. render long form "v ± u" and compact form "v(u)".
 *
 * Rounding the uncertainty can carry it across a decade (0.096 → 0.1), so the
 * rounding place is recomputed from the rounded uncertainty. v0 uses plain decimal
 * notation; scientific-notation factoring (e.g. (3.00 ± 0.01)×10⁸) is a later add.
 */
export interface Formatted {
  long: string;
  compact: string;
}

const EPS = 1e-12; // guards floor(log10(0.1)) landing on -2 instead of -1

export function format(value: number, std: number, sigFigs = 1): Formatted {
  if (std === Infinity) {
    const s = `${value} ± ∞`;
    return { long: s, compact: s };
  }
  if (!isFinite(std) || std <= 0) {
    const s = String(value);
    return { long: s, compact: s };
  }

  // 1) round the uncertainty to `sigFigs` significant figures
  let e = Math.floor(Math.log10(std) + EPS); // decimal place of leading digit
  let factor = Math.pow(10, e - (sigFigs - 1)); // place we round to
  let uRound = Math.round(std / factor) * factor;

  // rounding may bump across a decade; recompute the place and re-round
  e = Math.floor(Math.log10(uRound) + EPS);
  factor = Math.pow(10, e - (sigFigs - 1));
  uRound = Math.round(std / factor) * factor;

  const decimals = Math.max(0, -(e - (sigFigs - 1)));

  // 2) round the value to the same place
  const vRound = factor >= 1
    ? Math.round(value / factor) * factor
    : Number(value.toFixed(decimals));

  const valStr = vRound.toFixed(decimals);
  const uncStr = uRound.toFixed(decimals);
  const uncDigits = Math.round(uRound / factor); // integer digit(s) for compact form

  return {
    long: `${valStr} ± ${uncStr}`,
    compact: `${valStr}(${uncDigits})`,
  };
}
