import { type Dist } from "./sources.ts";

/**
 * A small, fast, seedable PRNG (mulberry32) with the continuous samplers the Monte
 * Carlo method needs. Seeding makes Monte Carlo runs reproducible, which keeps the
 * cross-checks against the numpy oracle deterministic.
 */
export class Rng {
  private s: number;
  private spare: number | null = null;

  constructor(seed = 0x9e3779b9) { this.s = seed >>> 0; }

  /** Uniform in [0, 1). */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Standard normal N(0, 1) via Box–Muller (the paired value is cached). */
  normal(): number {
    if (this.spare !== null) { const v = this.spare; this.spare = null; return v; }
    let u1 = 0;
    do { u1 = this.next(); } while (u1 <= 1e-12);
    const u2 = this.next();
    const r = Math.sqrt(-2 * Math.log(u1));
    this.spare = r * Math.sin(2 * Math.PI * u2);
    return r * Math.cos(2 * Math.PI * u2);
  }

  /** Gamma(shape, scale = 1) via Marsaglia–Tsang, with the U^(1/shape) boost for shape < 1. */
  gamma(shape: number): number {
    if (shape < 1) {
      let u = this.next();
      if (u <= 1e-12) u = 1e-12;
      return this.gamma(shape + 1) * Math.pow(u, 1 / shape);
    }
    const d = shape - 1 / 3;
    const c = 1 / Math.sqrt(9 * d);
    for (;;) {
      let x: number, v: number;
      do { x = this.normal(); v = 1 + c * x; } while (v <= 0);
      v = v * v * v;
      const u = this.next();
      if (u < 1 - 0.0331 * x * x * x * x) return d * v;
      if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
  }

  /** Chi-square with nu degrees of freedom = 2·Gamma(nu/2, 1). */
  chi2(nu: number): number { return 2 * this.gamma(nu / 2); }

  /** Standard Student-t with nu degrees of freedom (normal as nu → ∞). */
  standardT(nu: number): number {
    if (!isFinite(nu)) return this.normal();
    return this.normal() / Math.sqrt(this.chi2(nu) / nu);
  }

  /**
   * A zero-mean sample from a source's distribution. For gaussian/uniform/triangular the
   * sample's standard deviation equals `sigma`; for the t-distribution it is sigma·t_ν,
   * whose standard deviation is sigma·√(ν/(ν−2)) for ν > 2 (the GUM-S1 inflation that
   * reflects a standard uncertainty estimated from finite data).
   */
  sampleCentered(dist: Dist, sigma: number): number {
    if (sigma === 0) return 0; // avoids 0·NaN when a degenerate t has ν = 0
    switch (dist.kind) {
      case "gaussian": return sigma * this.normal();
      case "uniform": return sigma * Math.sqrt(3) * (2 * this.next() - 1);
      case "triangular": return sigma * Math.sqrt(6) * (this.next() - this.next());
      case "t": return sigma * this.standardT(dist.dof);
    }
  }
}
