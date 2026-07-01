import { UReal } from "./ureal.ts";
import { coverageFactor } from "./stats.ts";

/** One line of an uncertainty budget: a single independent source's contribution. */
export interface BudgetEntry {
  tag?: string;
  /** standard-uncertainty contribution u_i = |∂y/∂x_i| · σ_i */
  contribution: number;
  /** share of the combined variance, in percent */
  percent: number;
  /** degrees of freedom of this source (Infinity for Type B / directly given) */
  dof: number;
}

export interface Budget {
  /** combined standard uncertainty u_c */
  uc: number;
  /** sources sorted by descending contribution */
  entries: BudgetEntry[];
  /** the largest contributor (undefined if there is no uncertainty) */
  dominant?: BudgetEntry;
}

/** Decompose a result's combined standard uncertainty into per-source contributions. */
export function budget(u: UReal): Budget {
  let varSum = 0;
  const entries: BudgetEntry[] = [];
  for (const [src, partial] of u.terms) {
    const c = Math.abs(partial * src.sigma);
    if (c === 0) continue;
    varSum += c * c;
    entries.push({ tag: src.tag, contribution: c, percent: 0, dof: src.dof });
  }
  for (const e of entries) e.percent = varSum > 0 ? (e.contribution * e.contribution) / varSum * 100 : 0;
  entries.sort((a, b) => b.contribution - a.contribution);
  return { uc: Math.sqrt(varSum), entries, dominant: entries[0] };
}

/**
 * Welch–Satterthwaite effective degrees of freedom:
 *   ν_eff = u_c⁴ / Σ_i (u_i⁴ / ν_i),
 * where terms with ν_i = ∞ (Type B) drop out. Returns Infinity when every
 * contributing source has infinite dof (or there is no uncertainty at all).
 */
export function effectiveDof(u: UReal): number {
  let varSum = 0, denom = 0;
  for (const [src, partial] of u.terms) {
    const ui2 = (partial * src.sigma) ** 2;
    if (ui2 === 0) continue;
    varSum += ui2;
    if (isFinite(src.dof)) denom += (ui2 * ui2) / src.dof;
  }
  if (varSum === 0 || denom === 0) return Infinity;
  return (varSum * varSum) / denom;
}

export interface Expanded {
  /** combined standard uncertainty */
  uc: number;
  /** coverage factor applied */
  k: number;
  /** expanded uncertainty U = k · u_c */
  U: number;
  /** effective degrees of freedom (Infinity if all Type B) */
  nuEff: number;
  /** coverage probability, when k was derived from one */
  coverage?: number;
}

/**
 * Expanded uncertainty U = k · u_c. Either pass an explicit `k`, or a `coverage`
 * probability (default 0.95) from which k is derived via the Student-t coverage
 * factor at the effective degrees of freedom.
 */
export function expanded(u: UReal, opts: { k?: number; coverage?: number } = {}): Expanded {
  const uc = u.std;
  const nuEff = effectiveDof(u);
  if (opts.k !== undefined) {
    return { uc, k: opts.k, U: opts.k * uc, nuEff };
  }
  const coverage = opts.coverage ?? 0.95;
  const k = coverageFactor(coverage, nuEff);
  return { uc, k, U: k * uc, nuEff, coverage };
}
