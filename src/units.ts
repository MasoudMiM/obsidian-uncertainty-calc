import { type Dim, DIMLESS, dimAdd, dimSub, dimScale } from "./dim.ts";

/** Build a Dim from named base exponents. Indices: kg m s A K mol cd. */
function D(o: Partial<Record<"kg" | "m" | "s" | "A" | "K" | "mol" | "cd", number>>): Dim {
  return [o.kg ?? 0, o.m ?? 0, o.s ?? 0, o.A ?? 0, o.K ?? 0, o.mol ?? 0, o.cd ?? 0];
}

export interface UnitDef {
  scale: number; // factor to convert a magnitude in this unit into SI base units
  dim: Dim;
}

/** Unit table. Scale is the multiplier into SI base units. Affine units (°C/°F) are deferred. */
export const UNITS: Record<string, UnitDef> = {
  "1": { scale: 1, dim: DIMLESS },
  rad: { scale: 1, dim: DIMLESS },
  // length
  m: { scale: 1, dim: D({ m: 1 }) },
  cm: { scale: 1e-2, dim: D({ m: 1 }) },
  mm: { scale: 1e-3, dim: D({ m: 1 }) },
  um: { scale: 1e-6, dim: D({ m: 1 }) },
  nm: { scale: 1e-9, dim: D({ m: 1 }) },
  km: { scale: 1e3, dim: D({ m: 1 }) },
  inch: { scale: 0.0254, dim: D({ m: 1 }) },
  ft: { scale: 0.3048, dim: D({ m: 1 }) },
  // mass
  kg: { scale: 1, dim: D({ kg: 1 }) },
  g: { scale: 1e-3, dim: D({ kg: 1 }) },
  mg: { scale: 1e-6, dim: D({ kg: 1 }) },
  t: { scale: 1e3, dim: D({ kg: 1 }) },
  // time
  s: { scale: 1, dim: D({ s: 1 }) },
  ms: { scale: 1e-3, dim: D({ s: 1 }) },
  us: { scale: 1e-6, dim: D({ s: 1 }) },
  min: { scale: 60, dim: D({ s: 1 }) },
  h: { scale: 3600, dim: D({ s: 1 }) },
  hr: { scale: 3600, dim: D({ s: 1 }) },
  day: { scale: 86400, dim: D({ s: 1 }) },
  // current, temperature, amount, luminous
  A: { scale: 1, dim: D({ A: 1 }) },
  mA: { scale: 1e-3, dim: D({ A: 1 }) },
  K: { scale: 1, dim: D({ K: 1 }) },
  mol: { scale: 1, dim: D({ mol: 1 }) },
  cd: { scale: 1, dim: D({ cd: 1 }) },
  // derived
  N: { scale: 1, dim: D({ kg: 1, m: 1, s: -2 }) },
  kN: { scale: 1e3, dim: D({ kg: 1, m: 1, s: -2 }) },
  Pa: { scale: 1, dim: D({ kg: 1, m: -1, s: -2 }) },
  kPa: { scale: 1e3, dim: D({ kg: 1, m: -1, s: -2 }) },
  MPa: { scale: 1e6, dim: D({ kg: 1, m: -1, s: -2 }) },
  bar: { scale: 1e5, dim: D({ kg: 1, m: -1, s: -2 }) },
  J: { scale: 1, dim: D({ kg: 1, m: 2, s: -2 }) },
  kJ: { scale: 1e3, dim: D({ kg: 1, m: 2, s: -2 }) },
  W: { scale: 1, dim: D({ kg: 1, m: 2, s: -3 }) },
  kW: { scale: 1e3, dim: D({ kg: 1, m: 2, s: -3 }) },
  V: { scale: 1, dim: D({ kg: 1, m: 2, s: -3, A: -1 }) },
  ohm: { scale: 1, dim: D({ kg: 1, m: 2, s: -3, A: -2 }) },
  C: { scale: 1, dim: D({ s: 1, A: 1 }) },
  F: { scale: 1, dim: D({ kg: -1, m: -2, s: 4, A: 2 }) },
  Hz: { scale: 1, dim: D({ s: -1 }) },
  L: { scale: 1e-3, dim: D({ m: 3 }) },
  mL: { scale: 1e-6, dim: D({ m: 3 }) },
};

// ---- unit-expression parser: "kg*m/s**2", "m^-2", "N*m" ----
type UTok = { t: "name" | "num" | "op" | "(" | ")"; v: string };

function ulex(src: string): UTok[] {
  const toks: UTok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " ") { i++; continue; }
    if (/[A-Za-z]/.test(c)) {
      let j = i + 1;
      while (j < src.length && /[A-Za-z]/.test(src[j])) j++;
      toks.push({ t: "name", v: src.slice(i, j) }); i = j; continue;
    }
    if (/[0-9.]/.test(c) || (c === "-" && /[0-9.]/.test(src[i + 1]))) {
      let j = i + 1;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      toks.push({ t: "num", v: src.slice(i, j) }); i = j; continue;
    }
    if (c === "*" && src[i + 1] === "*") { toks.push({ t: "op", v: "**" }); i += 2; continue; }
    if ("*/^".includes(c)) { toks.push({ t: "op", v: c }); i++; continue; }
    if (c === "(") { toks.push({ t: "(", v: c }); i++; continue; }
    if (c === ")") { toks.push({ t: ")", v: c }); i++; continue; }
    throw new Error(`unexpected character '${c}' in unit '${src}'`);
  }
  return toks;
}

class UnitParser {
  private toks: UTok[];
  private pos = 0;
  constructor(toks: UTok[]) { this.toks = toks; }
  private peek() { return this.toks[this.pos]; }
  private next() { return this.toks[this.pos++]; }

  parse(): UnitDef {
    const u = this.product();
    if (this.peek()) throw new Error(`unexpected token '${this.peek()!.v}' in unit`);
    return u;
  }
  private product(): UnitDef {
    let acc = this.power();
    while (this.peek()?.t === "op" && (this.peek()!.v === "*" || this.peek()!.v === "/")) {
      const op = this.next()!.v;
      const rhs = this.power();
      acc = op === "*"
        ? { scale: acc.scale * rhs.scale, dim: dimAdd(acc.dim, rhs.dim) }
        : { scale: acc.scale / rhs.scale, dim: dimSub(acc.dim, rhs.dim) };
    }
    return acc;
  }
  private power(): UnitDef {
    const base = this.factor();
    if (this.peek()?.t === "op" && (this.peek()!.v === "^" || this.peek()!.v === "**")) {
      this.next();
      const e = this.next();
      if (!e || e.t !== "num") throw new Error("expected exponent in unit");
      const n = parseFloat(e.v);
      return { scale: Math.pow(base.scale, n), dim: dimScale(base.dim, n) };
    }
    return base;
  }
  private factor(): UnitDef {
    const tk = this.next();
    if (!tk) throw new Error("unexpected end of unit");
    if (tk.t === "(") { const u = this.product(); if (this.next()?.t !== ")") throw new Error("missing ')' in unit"); return u; }
    if (tk.t === "num") return { scale: parseFloat(tk.v), dim: DIMLESS };
    if (tk.t === "name") {
      const def = UNITS[tk.v];
      if (!def) throw new Error(`unknown unit '${tk.v}'`);
      return { scale: def.scale, dim: def.dim.slice() };
    }
    throw new Error(`unexpected token '${tk.v}' in unit`);
  }
}

/** Parse a unit expression into its SI scale factor and dimension. */
export function parseUnit(src: string): UnitDef {
  return new UnitParser(ulex(src)).parse();
}
