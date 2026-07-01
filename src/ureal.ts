import { Source, newSource, type Dist, GAUSSIAN } from "./sources.ts";

/**
 * A real number with uncertainty, represented as a nominal value plus a map of
 * linear sensitivities to every independent Source it descends from:
 *
 *     terms[s] = d(this)/d(source s)
 *
 * This is the "affine scalar function" representation used by the Python
 * `uncertainties` package. Its key property: correlations are automatic. Because
 * `a - a` propagates the SAME source with derivatives +1 and -1, its terms cancel
 * to zero and its uncertainty is exactly zero — no special-casing. The standard
 * deviation is sqrt( Σ_s (terms[s] * s.sigma)^2 ) for independent sources.
 *
 * Operations build a new UReal by combining nominal values and propagating the
 * `terms` through the local partial derivative (the chain rule). This is forward
 * accumulation of first-order sensitivities — i.e. linear error propagation.
 */
export class UReal {
  value: number;
  terms: Map<Source, number>;

  constructor(value: number, terms?: Map<Source, number>) {
    this.value = value;
    this.terms = terms ?? new Map();
  }

  /** An exact constant (no uncertainty, no sources). */
  static constant(v: number): UReal {
    return new UReal(v);
  }

  /** A measured quantity: mints one fresh independent source. */
  static measured(value: number, sigma: number, tag?: string, dof = Infinity, dist: Dist = GAUSSIAN): UReal {
    const m = new Map<Source, number>();
    m.set(newSource(sigma, tag, dof, dist), 1);
    return new UReal(value, m);
  }

  /** Combined standard uncertainty (1 std dev), independent sources. */
  get std(): number {
    let varSum = 0;
    for (const [s, d] of this.terms) {
      const c = d * s.sigma;
      varSum += c * c;
    }
    return Math.sqrt(varSum);
  }
}

/**
 * Build a result from its nominal value and a list of (partial derivative, operand)
 * contributions. Accumulates sensitivities to each source via the chain rule.
 * Operands with no uncertainty (empty terms) or a zero partial contribute nothing,
 * which also shields against spurious NaNs (e.g. ln of a negative base whose
 * exponent happens to be exact).
 */
function combine(value: number, contributions: Array<[number, UReal]>): UReal {
  const terms = new Map<Source, number>();
  for (const [partial, u] of contributions) {
    if (partial === 0 || u.terms.size === 0) continue;
    for (const [s, d] of u.terms) {
      terms.set(s, (terms.get(s) ?? 0) + partial * d);
    }
  }
  return new UReal(value, terms);
}

// ---- arithmetic ----
export const neg = (a: UReal): UReal => combine(-a.value, [[-1, a]]);
export const add = (a: UReal, b: UReal): UReal => combine(a.value + b.value, [[1, a], [1, b]]);
export const sub = (a: UReal, b: UReal): UReal => combine(a.value - b.value, [[1, a], [-1, b]]);
export const mul = (a: UReal, b: UReal): UReal => combine(a.value * b.value, [[b.value, a], [a.value, b]]);
export const div = (a: UReal, b: UReal): UReal =>
  combine(a.value / b.value, [[1 / b.value, a], [-a.value / (b.value * b.value), b]]);

export function pow(a: UReal, b: UReal): UReal {
  const v = Math.pow(a.value, b.value);
  const contributions: Array<[number, UReal]> = [
    [b.value * Math.pow(a.value, b.value - 1), a], // d/da a^b = b*a^(b-1)
  ];
  if (b.terms.size > 0 && a.value > 0) {
    contributions.push([v * Math.log(a.value), b]); // d/db a^b = a^b·ln(a), real only for a>0
  }
  return combine(v, contributions);
}

// ---- elementary functions (value, derivative-at-value) ----
const fn = (value: number, deriv: number, a: UReal): UReal => combine(value, [[deriv, a]]);

export const sin = (a: UReal): UReal => fn(Math.sin(a.value), Math.cos(a.value), a);
export const cos = (a: UReal): UReal => fn(Math.cos(a.value), -Math.sin(a.value), a);
export const tan = (a: UReal): UReal => {
  const c = Math.cos(a.value);
  return fn(Math.tan(a.value), 1 / (c * c), a);
};
export const asin = (a: UReal): UReal => fn(Math.asin(a.value), 1 / Math.sqrt(1 - a.value * a.value), a);
export const acos = (a: UReal): UReal => fn(Math.acos(a.value), -1 / Math.sqrt(1 - a.value * a.value), a);
export const atan = (a: UReal): UReal => fn(Math.atan(a.value), 1 / (1 + a.value * a.value), a);
export const exp = (a: UReal): UReal => {
  const v = Math.exp(a.value);
  return fn(v, v, a);
};
export const log = (a: UReal): UReal => fn(Math.log(a.value), 1 / a.value, a); // natural log
export const log10 = (a: UReal): UReal => fn(Math.log10(a.value), 1 / (a.value * Math.LN10), a);
export const sqrt = (a: UReal): UReal => {
  const v = Math.sqrt(a.value);
  return fn(v, 0.5 / v, a);
};
export const sinh = (a: UReal): UReal => fn(Math.sinh(a.value), Math.cosh(a.value), a);
export const cosh = (a: UReal): UReal => fn(Math.cosh(a.value), Math.sinh(a.value), a);
export const tanh = (a: UReal): UReal => {
  const c = Math.cosh(a.value);
  return fn(Math.tanh(a.value), 1 / (c * c), a);
};
