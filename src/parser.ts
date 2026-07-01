import {
  UReal, neg, add, sub, mul, div, pow,
  sin, cos, tan, asin, acos, atan, exp, log, log10, sqrt, sinh, cosh, tanh,
} from "./ureal.ts";
import { type Dist, GAUSSIAN } from "./sources.ts";

// ---- tokens ----
type Tok = { t: "num" | "id" | "op" | "(" | ")" | "," | "[" | "]"; v: string };

function lex(src: string): Tok[] {
  const toks: Tok[] = [];
  const isDigit = (c: string) => c >= "0" && c <= "9";
  const isIdStart = (c: string) => /[A-Za-z_]/.test(c);
  const isId = (c: string) => /[A-Za-z0-9_]/.test(c);
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r") { i++; continue; }
    if (c === "\u00b1") { toks.push({ t: "op", v: "\u00b1" }); i++; continue; }        // ±
    if (c === "+" && src[i + 1] === "-") { toks.push({ t: "op", v: "\u00b1" }); i += 2; continue; } // +- alias
    if (isDigit(c) || (c === "." && isDigit(src[i + 1]))) {
      let j = i;
      while (j < src.length && isDigit(src[j])) j++;
      if (src[j] === ".") { j++; while (j < src.length && isDigit(src[j])) j++; } // at most one dot
      if (src[j] === "e" || src[j] === "E") {
        j++;
        if (src[j] === "+" || src[j] === "-") j++;
        while (j < src.length && isDigit(src[j])) j++;
      }
      toks.push({ t: "num", v: src.slice(i, j) }); i = j; continue;
    }
    if (isIdStart(c)) {
      let j = i + 1;
      while (j < src.length && isId(src[j])) j++;
      toks.push({ t: "id", v: src.slice(i, j) }); i = j; continue;
    }
    if (c === "*" && src[i + 1] === "*") { toks.push({ t: "op", v: "**" }); i += 2; continue; }
    if ("+-*/^%=".includes(c)) { toks.push({ t: "op", v: c }); i++; continue; }
    if (c === "(") { toks.push({ t: "(", v: c }); i++; continue; }
    if (c === ")") { toks.push({ t: ")", v: c }); i++; continue; }
    if (c === ",") { toks.push({ t: ",", v: c }); i++; continue; }
    if (c === "[") { toks.push({ t: "[", v: c }); i++; continue; }
    if (c === "]") { toks.push({ t: "]", v: c }); i++; continue; }
    throw new Error(`unexpected character '${c}' at index ${i}`);
  }
  return toks;
}

// ---- AST ----
export type Node =
  | { type: "num"; value: number }
  | { type: "measure"; value: number; sigma: number; dof: number; dist: Dist }
  | { type: "var"; name: string }
  | { type: "neg"; arg: Node }
  | { type: "bin"; op: string; left: Node; right: Node }
  | { type: "call"; name: string; args: Node[] };

// number of decimal places written in a numeric token, e.g. "1.234" -> 3, "123" -> 0
function decimalsOf(raw: string): number {
  const mantissa = raw.split(/[eE]/)[0];
  const dot = mantissa.indexOf(".");
  return dot < 0 ? 0 : mantissa.length - dot - 1;
}

// Type B: a distribution annotation gives both the divisor that converts a half-width
// bound to a standard uncertainty (rectangular ÷√3, triangular ÷√6, normal ÷1) and the
// distribution shape used by Monte Carlo.
function distSpec(name: string): { factor: number; dist: Dist } {
  switch (name) {
    case "rect": case "rectangular": case "uniform": return { factor: Math.sqrt(3), dist: { kind: "uniform" } };
    case "tri": case "triangular": return { factor: Math.sqrt(6), dist: { kind: "triangular" } };
    case "normal": case "gauss": case "gaussian": return { factor: 1, dist: GAUSSIAN };
    default: throw new Error(`unknown distribution '${name}'`);
  }
}

class Parser {
  private toks: Tok[];
  private pos = 0;
  constructor(toks: Tok[]) { this.toks = toks; }

  private peek(o = 0): Tok | undefined { return this.toks[this.pos + o]; }
  private next(): Tok | undefined { return this.toks[this.pos++]; }
  private isOp(v: string, o = 0): boolean { const k = this.peek(o); return !!k && k.t === "op" && k.v === v; }
  private eat(t: Tok["t"]): Tok {
    const k = this.next();
    if (!k || k.t !== t) throw new Error(`expected '${t}' but got ${k ? `'${k.v}'` : "end of input"}`);
    return k;
  }

  parse(): Node {
    const n = this.additive();
    if (this.peek()) throw new Error(`unexpected trailing token '${this.peek()!.v}'`);
    return n;
  }

  private additive(): Node {
    let left = this.multiplicative();
    while (this.isOp("+") || this.isOp("-")) {
      const op = this.next()!.v;
      left = { type: "bin", op, left, right: this.multiplicative() };
    }
    return left;
  }

  private multiplicative(): Node {
    let left = this.unary();
    while (this.isOp("*") || this.isOp("/")) {
      const op = this.next()!.v;
      left = { type: "bin", op, left, right: this.unary() };
    }
    return left;
  }

  private unary(): Node {
    if (this.isOp("-") || this.isOp("+")) {
      const op = this.next()!.v;
      const arg = this.unary();
      return op === "-" ? { type: "neg", arg } : arg;
    }
    return this.power();
  }

  private power(): Node {
    const base = this.atom();
    if (this.isOp("**") || this.isOp("^")) {
      this.next();
      return { type: "bin", op: "**", left: base, right: this.unary() };
    }
    return base;
  }

  /** Read a signed numeric literal (used inside typeA reading lists). */
  private signedNumber(): number {
    let sign = 1;
    if (this.isOp("-")) { this.next(); sign = -1; } else if (this.isOp("+")) this.next();
    return sign * parseFloat(this.eat("num").v);
  }

  private atom(): Node {
    const tk = this.next();
    if (!tk) throw new Error("unexpected end of input");

    if (tk.t === "num") return this.measurementTail(parseFloat(tk.v), tk.v);

    if (tk.t === "(") { const e = this.additive(); this.eat(")"); return e; }

    if (tk.t === "id") {
      // Type A from repeated readings: typeA(r1, r2, ...) -> mean ± SEM
      if (tk.v === "typeA" && this.peek()?.t === "(") {
        this.next();
        const xs: number[] = [this.signedNumber()];
        while (this.peek()?.t === ",") { this.next(); xs.push(this.signedNumber()); }
        this.eat(")");
        return typeA(xs);
      }
      // ordinary function call
      if (this.peek()?.t === "(") {
        this.next();
        const args: Node[] = [];
        if (this.peek()?.t !== ")") {
          args.push(this.additive());
          while (this.peek()?.t === ",") { this.next(); args.push(this.additive()); }
        }
        this.eat(")");
        return { type: "call", name: tk.v, args };
      }
      return { type: "var", name: tk.v };
    }
    throw new Error(`unexpected token '${tk.v}'`);
  }

  /** After a number, parse an optional uncertainty: compact "(d)" or "± u [%] [dist]". */
  private measurementTail(value: number, raw: string): Node {
    // compact form: 1.23(4)
    if (this.peek()?.t === "(" && this.peek(1)?.t === "num" && !this.peek(1)!.v.includes(".") && this.peek(2)?.t === ")") {
      this.next(); // (
      const digits = this.eat("num").v;
      this.eat(")");
      const sigma = parseInt(digits, 10) * Math.pow(10, -decimalsOf(raw));
      return { type: "measure", value, sigma, dof: Infinity, dist: GAUSSIAN };
    }
    // ± form
    if (this.isOp("\u00b1")) {
      this.next();
      let u = parseFloat(this.eat("num").v);
      if (this.isOp("%")) { this.next(); u = (value * u) / 100; } // relative
      let factor = 1;
      let dist: Dist = GAUSSIAN;
      if (this.peek()?.t === "[") {
        this.next();
        const name = this.eat("id").v;
        if (name === "k") { this.eat("op"); factor = parseFloat(this.eat("num").v); } // k=…: normal, ÷k
        else { const spec = distSpec(name); factor = spec.factor; dist = spec.dist; }
        this.eat("]");
      }
      return { type: "measure", value, sigma: u / factor, dof: Infinity, dist };
    }
    return { type: "num", value };
  }
}

function typeA(xs: number[]): Node {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const s = n > 1 ? Math.sqrt(xs.reduce((a, x) => a + (x - mean) * (x - mean), 0) / (n - 1)) : 0;
  // a Type A mean carries n-1 dof and a (scaled) Student-t distribution
  return { type: "measure", value: mean, sigma: s / Math.sqrt(n), dof: n - 1, dist: { kind: "t", dof: n - 1 } };
}

/** Algebra over which the same AST can be evaluated (UReal or UQuantity). */
export interface Algebra<T> {
  constant(v: number): T;
  measure(value: number, sigma: number, dof: number, dist: Dist): T;
  neg(a: T): T;
  add(a: T, b: T): T;
  sub(a: T, b: T): T;
  mul(a: T, b: T): T;
  div(a: T, b: T): T;
  pow(a: T, b: T): T;
  fn(name: string, a: T): T;
  lookupConst(name: string): T | undefined;
}

function evalNode<T>(n: Node, scope: Map<string, T>, alg: Algebra<T>): T {
  switch (n.type) {
    case "num": return alg.constant(n.value);
    case "measure": return alg.measure(n.value, n.sigma, n.dof, n.dist);
    case "var": {
      const v = scope.get(n.name);
      if (v !== undefined) return v;
      const c = alg.lookupConst(n.name);
      if (c !== undefined) return c;
      throw new Error(`unknown variable '${n.name}'`);
    }
    case "neg": return alg.neg(evalNode(n.arg, scope, alg));
    case "bin": {
      const l = evalNode(n.left, scope, alg);
      const r = evalNode(n.right, scope, alg);
      switch (n.op) {
        case "+": return alg.add(l, r);
        case "-": return alg.sub(l, r);
        case "*": return alg.mul(l, r);
        case "/": return alg.div(l, r);
        case "**": case "^": return alg.pow(l, r);
      }
      throw new Error(`unknown operator '${n.op}'`);
    }
    case "call": {
      if (n.args.length !== 1) throw new Error(`${n.name}() expects 1 argument`);
      return alg.fn(n.name, evalNode(n.args[0], scope, alg));
    }
  }
}

/** Parse and evaluate against a scope, using the supplied algebra. */
export function evaluateWith<T>(src: string, scope: Map<string, T>, alg: Algebra<T>): T {
  return evalNode(new Parser(lex(src)).parse(), scope, alg);
}

/** Parse a source string into an AST (so it can be evaluated many times, e.g. Monte Carlo). */
export function parse(src: string): Node {
  return new Parser(lex(src)).parse();
}

/** Evaluate a pre-parsed AST against a scope, using the supplied algebra. */
export function evalAst<T>(n: Node, scope: Map<string, T>, alg: Algebra<T>): T {
  return evalNode(n, scope, alg);
}

// ---- the plain (unitless) UReal algebra ----
const UREAL_FN: Record<string, (a: UReal) => UReal> = {
  sin, cos, tan, asin, acos, atan, exp, log, ln: log, log10, sqrt, sinh, cosh, tanh,
};
const CONST: Record<string, number> = { pi: Math.PI, e: Math.E };

export const urealAlgebra: Algebra<UReal> = {
  constant: (v) => UReal.constant(v),
  measure: (v, s, dof, dist) => UReal.measured(v, s, undefined, dof, dist),
  neg, add, sub, mul, div, pow,
  fn(name, a) {
    const f = UREAL_FN[name];
    if (!f) throw new Error(`unknown function '${name}'`);
    return f(a);
  },
  lookupConst: (name) => (name in CONST ? UReal.constant(CONST[name]) : undefined),
};

/** Convenience: evaluate over plain UReal (no units). */
export function evaluate(src: string, scope: Map<string, UReal>): UReal {
  return evaluateWith(src, scope, urealAlgebra);
}
