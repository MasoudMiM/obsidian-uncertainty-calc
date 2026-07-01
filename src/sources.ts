/**
 * An independent source of uncertainty. Every leaf measurement mints exactly one
 * Source; derived quantities never do. Correlations between derived quantities are
 * represented by their shared dependence on the same Source objects (see UReal).
 *
 * `sigma` and `dof` drive the linear (GUM) machinery. `dist` additionally records the
 * *shape* of the input distribution, which the Monte Carlo method (GUM Supplement 1)
 * needs in order to draw samples — a rectangular Type B and a Gaussian Type B can share
 * the same standard uncertainty yet propagate differently through a nonlinear function.
 */

/** Shape of the distribution assigned to a source (all centred on the estimate). */
export type Dist =
  | { kind: "gaussian" }              // std = sigma
  | { kind: "uniform" }               // half-width = sigma·√3
  | { kind: "triangular" }            // half-width = sigma·√6
  | { kind: "t"; dof: number };       // scaled standard t_ν: sample = sigma·t_ν

export const GAUSSIAN: Dist = { kind: "gaussian" };

export class Source {
  readonly id: number;
  /** standard uncertainty (one standard deviation) of this source */
  sigma: number;
  /** degrees of freedom (Infinity for a directly-given or Type B standard uncertainty) */
  dof: number;
  /** distribution shape, for Monte Carlo sampling */
  dist: Dist;
  /** optional human label, e.g. the variable name it came from */
  tag?: string;

  constructor(id: number, sigma: number, dof: number, dist: Dist, tag?: string) {
    this.id = id;
    this.sigma = sigma;
    this.dof = dof;
    this.dist = dist;
    this.tag = tag;
  }
}

let _counter = 0;

/** Mint a fresh, globally-unique independent source. */
export function newSource(sigma: number, tag?: string, dof = Infinity, dist: Dist = GAUSSIAN): Source {
  return new Source(_counter++, sigma, dof, dist, tag);
}
