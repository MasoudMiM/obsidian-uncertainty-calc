import {
  UReal, neg as rneg, add as radd, sub as rsub, mul as rmul, div as rdiv, pow as rpow,
  sin, cos, tan, asin, acos, atan, exp, log, log10, sqrt as rsqrt, sinh, cosh, tanh,
} from "./ureal.ts";
import { type Dim, DIMLESS, dimAdd, dimSub, dimScale, dimEqual, dimIsZero, dimToString } from "./dim.ts";
import { parseUnit } from "./units.ts";
import type { Algebra } from "./parser.ts";

/**
 * A physical quantity: an uncertain magnitude held internally in SI base units,
 * tagged with a dimension. Keeping the magnitude in base units means arithmetic
 * never has to track an arbitrary display unit through a calculation — units only
 * matter at input (parsing) and output (formatting). Correlation correctness comes
 * for free from the underlying UReal.
 */
export class UQuantity {
  mag: UReal; // value + uncertainty, in SI base units
  dim: Dim;

  constructor(mag: UReal, dim: Dim) {
    this.mag = mag;
    this.dim = dim;
  }

  /** Dimensionless exact constant. */
  static constant(v: number): UQuantity {
    return new UQuantity(UReal.constant(v), DIMLESS);
  }

  /**
   * A measured quantity with a unit, e.g. quantity(9.81, 0.02, "m/s**2").
   * The (exact) unit scale factor is folded into the magnitude, so uncertainty
   * scales with it correctly.
   */
  static measured(value: number, sigma: number, unit: string, tag?: string): UQuantity {
    const { scale, dim } = parseUnit(unit);
    const inUnit = UReal.measured(value, sigma, tag);
    const inSI = rmul(UReal.constant(scale), inUnit); // exact scaling
    return new UQuantity(inSI, dim);
  }

  /** Nominal value, standard uncertainty (both in SI base units), and dimension. */
  toBase(): { value: number; std: number; dim: Dim } {
    return { value: this.mag.value, std: this.mag.std, dim: this.dim };
  }

  /** Value and uncertainty expressed in a chosen unit (for display). */
  inUnit(unit: string): { value: number; std: number } {
    const { scale, dim } = parseUnit(unit);
    if (!dimEqual(dim, this.dim)) {
      throw new Error(`cannot express ${dimToString(this.dim)} in '${unit}' (${dimToString(dim)})`);
    }
    const conv = rdiv(this.mag, UReal.constant(scale));
    return { value: conv.value, std: conv.std };
  }
}

const requireSameDim = (a: UQuantity, b: UQuantity, op: string): void => {
  if (!dimEqual(a.dim, b.dim)) {
    throw new Error(`dimension mismatch in ${op}: ${dimToString(a.dim)} vs ${dimToString(b.dim)}`);
  }
};

export const qneg = (a: UQuantity): UQuantity => new UQuantity(rneg(a.mag), a.dim);
export const qadd = (a: UQuantity, b: UQuantity): UQuantity => { requireSameDim(a, b, "+"); return new UQuantity(radd(a.mag, b.mag), a.dim); };
export const qsub = (a: UQuantity, b: UQuantity): UQuantity => { requireSameDim(a, b, "-"); return new UQuantity(rsub(a.mag, b.mag), a.dim); };
export const qmul = (a: UQuantity, b: UQuantity): UQuantity => new UQuantity(rmul(a.mag, b.mag), dimAdd(a.dim, b.dim));
export const qdiv = (a: UQuantity, b: UQuantity): UQuantity => new UQuantity(rdiv(a.mag, b.mag), dimSub(a.dim, b.dim));

export function qpow(a: UQuantity, b: UQuantity): UQuantity {
  if (!dimIsZero(b.dim)) throw new Error("exponent must be dimensionless");
  if (dimIsZero(a.dim)) {
    // dimensionless base: full propagation, including uncertainty in the exponent
    return new UQuantity(rpow(a.mag, b.mag), DIMLESS);
  }
  // dimensioned base: exponent must be an exact constant so the dimension is well-defined
  if (b.mag.terms.size > 0) throw new Error("cannot raise a dimensioned quantity to an uncertain power");
  const n = b.mag.value;
  return new UQuantity(rpow(a.mag, UReal.constant(n)), dimScale(a.dim, n));
}

const TRANSCENDENTAL: Record<string, (a: UReal) => UReal> = {
  sin, cos, tan, asin, acos, atan, exp, log, ln: log, log10, sinh, cosh, tanh,
};

export function qfn(name: string, a: UQuantity): UQuantity {
  if (name === "sqrt") return new UQuantity(rsqrt(a.mag), dimScale(a.dim, 0.5));
  const f = TRANSCENDENTAL[name];
  if (!f) throw new Error(`unknown function '${name}'`);
  if (!dimIsZero(a.dim)) throw new Error(`${name}() requires a dimensionless argument, got ${dimToString(a.dim)}`);
  return new UQuantity(f(a.mag), DIMLESS);
}

const QCONST: Record<string, number> = { pi: Math.PI, e: Math.E };

export const uquantityAlgebra: Algebra<UQuantity> = {
  constant: (v) => UQuantity.constant(v),
  measure: (v, s, dof, dist) => new UQuantity(UReal.measured(v, s, undefined, dof, dist), DIMLESS),
  neg: qneg, add: qadd, sub: qsub, mul: qmul, div: qdiv, pow: qpow,
  fn: qfn,
  lookupConst: (name) => (name in QCONST ? UQuantity.constant(QCONST[name]) : undefined),
};
