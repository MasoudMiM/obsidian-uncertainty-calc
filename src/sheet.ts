import { evaluate } from "./parser.ts";
import { UReal } from "./ureal.ts";
import { format, type Formatted } from "./format.ts";
import { expanded, budget, type Expanded, type Budget } from "./budget.ts";
import { monteCarlo, type MCResult } from "./montecarlo.ts";

/**
 * A calc *sheet*: a multi-line block where each line is a comment, an assignment
 * (`name = expr`), or a bare expression. Assignments accumulate in a scope so later
 * lines can reference earlier results — the spreadsheet-style engineering calculator
 * that Obsidian lacks. A trailing `| detail` flag asks for more than the bare value:
 *   expr | budget          uncertainty budget
 *   expr | expand [cov]     expanded uncertainty at coverage (default from options)
 *   expr | mc [trials]      Monte Carlo summary
 *
 * This module is pure (no Obsidian, no DOM) so it is unit-testable on its own; the
 * plugin only renders the rows it returns.
 */

export interface SheetOptions {
  coverage?: number; // default coverage for `| expand` and reported intervals
  sigFigs?: number;  // significant figures for display
  mcTrials?: number; // default Monte Carlo trials
  mcSeed?: number;   // seed for reproducible Monte Carlo
}

export type RowKind = "blank" | "comment" | "assignment" | "expression" | "error";

export interface SheetRow {
  kind: RowKind;
  source: string;
  name?: string;
  value?: number;
  std?: number;
  formatted?: Formatted;
  expanded?: Expanded;
  budget?: Budget;
  mc?: MCResult;
  error?: string;
}

export interface SheetResult {
  rows: SheetRow[];
  scope: Map<string, UReal>;
}

interface Detail { kind: "budget" | "expand" | "mc"; coverage?: number; trials?: number; }

function splitFirst(s: string, sep: string): [string, string | undefined] {
  const i = s.indexOf(sep);
  return i < 0 ? [s, undefined] : [s.slice(0, i), s.slice(i + sep.length)];
}

function parseDetail(raw: string): Detail | undefined {
  const parts = raw.trim().split(/\s+/);
  const kind = parts[0];
  const num = parts[1] !== undefined ? Number(parts[1]) : undefined;
  if (kind === "budget") return { kind: "budget" };
  if (kind === "expand") return { kind: "expand", coverage: Number.isFinite(num) ? num : undefined };
  if (kind === "mc") return { kind: "mc", trials: Number.isFinite(num) ? num : undefined };
  return undefined;
}

const ASSIGN = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/;

/** Evaluate one sheet line against (and possibly extending) the running scope. */
export function evalLine(line: string, scope: Map<string, UReal>, opts: SheetOptions): SheetRow {
  const trimmed = line.trim();
  if (trimmed === "") return { kind: "blank", source: line };
  if (trimmed.startsWith("#") || trimmed.startsWith("//")) return { kind: "comment", source: line };

  const [exprWithName, detailRaw] = splitFirst(line, "|");
  const detail = detailRaw !== undefined ? parseDetail(detailRaw) : undefined;

  let name: string | undefined;
  let exprSrc = exprWithName;
  const m = exprWithName.match(ASSIGN);
  if (m && !m[2].startsWith("=")) { name = m[1]; exprSrc = m[2]; }

  if (exprSrc.trim() === "") return { kind: "error", source: line, name, error: "empty expression" };

  try {
    const u = evaluate(exprSrc, scope);
    if (name) {
      scope.set(name, u);
      // label a freshly-measured leaf with its variable name, so budgets read nicely
      if (u.terms.size === 1) {
        const [src, partial] = [...u.terms.entries()][0];
        if (Math.abs(partial - 1) < 1e-12 && src.tag === undefined) src.tag = name;
      }
    }
    const sigFigs = opts.sigFigs ?? 1;
    const row: SheetRow = {
      kind: name ? "assignment" : "expression",
      source: line, name,
      value: u.value, std: u.std,
      formatted: format(u.value, u.std, sigFigs),
    };
    if (detail?.kind === "budget") row.budget = budget(u);
    else if (detail?.kind === "expand") row.expanded = expanded(u, { coverage: detail.coverage ?? opts.coverage ?? 0.95 });
    else if (detail?.kind === "mc") {
      row.mc = monteCarlo(exprSrc, {
        trials: detail.trials ?? opts.mcTrials ?? 100_000,
        coverage: opts.coverage ?? 0.95,
        seed: opts.mcSeed ?? 0x1234abcd,
        scope,
      });
    }
    return row;
  } catch (e) {
    return { kind: "error", source: line, name, error: (e as Error).message };
  }
}

/** Evaluate a whole calc block. Errors on one line don't abort the rest. */
export function evalSheet(text: string, opts: SheetOptions = {}): SheetResult {
  const scope = new Map<string, UReal>();
  const rows = text.replace(/\r\n/g, "\n").split("\n").map((line) => evalLine(line, scope, opts));
  return { rows, scope };
}
