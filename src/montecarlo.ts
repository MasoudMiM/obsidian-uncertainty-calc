import { parse, evalAst, type Node, type Algebra } from "./parser.ts";
import { UReal } from "./ureal.ts";
import { Rng } from "./random.ts";

/**
 * Monte Carlo propagation of distributions (GUM Supplement 1, JCGM 101).
 *
 * Each independent input is given a probability distribution (Gaussian, uniform,
 * triangular, or scaled Student-t) implied by how it was written; M samples are drawn,
 * the function is evaluated for each, and the output distribution is summarised. Unlike
 * the linear (GUM) method this needs no first-order approximation, so it is correct for
 * strongly nonlinear functions and reports asymmetric coverage intervals.
 *
 * Each `measure` literal is an independent input that is resampled every trial — so two
 * separate `±` literals stay independent, exactly as in the linear engine. A reused
 * named scope variable is sampled once per trial, so it stays correlated with itself.
 */

export interface MCResult {
  trials: number;
  coverage: number;
  /** mean of the output samples (the Monte Carlo estimate of the value) */
  mean: number;
  /** standard deviation of the output samples (the combined standard uncertainty) */
  std: number;
  /** probabilistically symmetric (percentile) coverage interval */
  intervalSym: [number, number];
  /** shortest coverage interval (narrowest window holding `coverage` of the samples) */
  intervalShortest: [number, number];
  /** sample skewness — a quick read on output asymmetry (0 ≈ symmetric) */
  skewness: number;
  min: number;
  max: number;
}

const MATHFN: Record<string, (x: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos,
  atan: Math.atan, exp: Math.exp, log: Math.log, ln: Math.log, log10: Math.log10,
  sqrt: Math.sqrt, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
};
const NCONST: Record<string, number> = { pi: Math.PI, e: Math.E };

/** Plain-number algebra that samples each measurement literal as it is evaluated. */
function samplingAlgebra(rng: Rng): Algebra<number> {
  return {
    constant: (v) => v,
    measure: (value, sigma, _dof, dist) => value + rng.sampleCentered(dist, sigma),
    neg: (a) => -a,
    add: (a, b) => a + b,
    sub: (a, b) => a - b,
    mul: (a, b) => a * b,
    div: (a, b) => a / b,
    pow: (a, b) => Math.pow(a, b),
    fn: (name, a) => { const f = MATHFN[name]; if (!f) throw new Error(`unknown function '${name}'`); return f(a); },
    lookupConst: (name) => (name in NCONST ? NCONST[name] : undefined),
  };
}

/** Draw one sample of a scope variable. Leaf measurements use their own distribution;
 *  a derived (multi-source) variable is approximated as Gaussian with its combined std. */
function sampleUReal(rng: Rng, u: UReal): number {
  const terms = [...u.terms.entries()];
  if (terms.length === 1 && Math.abs(terms[0][1] - 1) < 1e-12) {
    const src = terms[0][0];
    return u.value + rng.sampleCentered(src.dist, src.sigma);
  }
  return u.value + u.std * rng.normal();
}

/** numpy-compatible linear-interpolation quantile (p in [0, 1]) on a sorted array. */
function quantile(sorted: Float64Array, p: number): number {
  const n = sorted.length;
  if (n === 1) return sorted[0];
  const pos = p * (n - 1);
  const lo = Math.floor(pos), frac = pos - lo;
  return lo + 1 < n ? sorted[lo] + frac * (sorted[lo + 1] - sorted[lo]) : sorted[lo];
}

function summarize(ys: Float64Array, coverage: number, trials: number): MCResult {
  let s = 0;
  for (let i = 0; i < trials; i++) s += ys[i];
  const mean = s / trials;
  let s2 = 0, s3 = 0;
  for (let i = 0; i < trials; i++) { const d = ys[i] - mean; s2 += d * d; s3 += d * d * d; }
  const variance = s2 / trials;
  const std = Math.sqrt(variance);
  const skewness = std > 0 ? (s3 / trials) / (std * std * std) : 0;

  const sorted = Float64Array.from(ys).sort();
  const alpha = (1 - coverage) / 2;
  const intervalSym: [number, number] = [quantile(sorted, alpha), quantile(sorted, 1 - alpha)];

  // shortest interval: narrowest window containing k = round(coverage·M) samples
  const k = Math.max(2, Math.round(coverage * trials));
  let bi = 0, bw = Infinity;
  for (let i = 0; i + k - 1 < trials; i++) {
    const w = sorted[i + k - 1] - sorted[i];
    if (w < bw) { bw = w; bi = i; }
  }
  const intervalShortest: [number, number] = [sorted[bi], sorted[bi + k - 1]];

  return { trials, coverage, mean, std, intervalSym, intervalShortest, skewness, min: sorted[0], max: sorted[trials - 1] };
}

export interface MCOptions {
  trials?: number;
  seed?: number;
  coverage?: number;
  scope?: Map<string, UReal>;
}

/** Draw the raw output samples of a Monte Carlo propagation (no summarising). */
export function monteCarloSamples(src: string, opts: MCOptions = {}): Float64Array {
  const trials = opts.trials ?? 200_000;
  const rng = new Rng(opts.seed ?? 0x1234abcd);
  const ast: Node = parse(src);
  const alg = samplingAlgebra(rng);
  const scopeVars = opts.scope ?? new Map<string, UReal>();
  const numScope = new Map<string, number>();
  const ys = new Float64Array(trials);
  for (let i = 0; i < trials; i++) {
    for (const [name, u] of scopeVars) numScope.set(name, sampleUReal(rng, u));
    ys[i] = evalAst(ast, numScope, alg);
  }
  return ys;
}

/** Run a Monte Carlo propagation of `src` and summarise the output distribution. */
export function monteCarlo(src: string, opts: MCOptions = {}): MCResult {
  const trials = opts.trials ?? 200_000;
  const coverage = opts.coverage ?? 0.95;
  return summarize(monteCarloSamples(src, opts), coverage, trials);
}
