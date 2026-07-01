/**
 * A physical dimension as a vector of exponents over the seven SI base dimensions.
 * Exponents are numbers (not just integers) so that e.g. sqrt of kg/s^2 yields the
 * half-integer dimension kg^0.5 * s^-1.
 */
export const BASE = ["kg", "m", "s", "A", "K", "mol", "cd"] as const;
export type Dim = number[]; // length 7, indexed by BASE

export const DIMLESS: Dim = [0, 0, 0, 0, 0, 0, 0];

export const dimAdd = (a: Dim, b: Dim): Dim => a.map((x, i) => x + b[i]);   // for multiplication
export const dimSub = (a: Dim, b: Dim): Dim => a.map((x, i) => x - b[i]);   // for division
export const dimScale = (a: Dim, n: number): Dim => a.map((x) => x * n);    // for powers

const TOL = 1e-9;
export const dimEqual = (a: Dim, b: Dim): boolean => a.every((x, i) => Math.abs(x - b[i]) < TOL);
export const dimIsZero = (a: Dim): boolean => a.every((x) => Math.abs(x) < TOL);

/** Human-readable dimension, e.g. "kg·m/s^2". For diagnostics and display. */
export function dimToString(d: Dim): string {
  const num: string[] = [];
  const den: string[] = [];
  d.forEach((e, i) => {
    if (Math.abs(e) < TOL) return;
    const base = BASE[i];
    const ae = Math.abs(e);
    const term = ae === 1 ? base : `${base}^${trim(ae)}`;
    (e > 0 ? num : den).push(term);
  });
  if (num.length === 0 && den.length === 0) return "(dimensionless)";
  const top = num.length ? num.join("·") : "1";
  return den.length ? `${top}/${den.join("·")}` : top;
}

function trim(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(6)));
}
