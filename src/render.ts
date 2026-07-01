import { type SheetResult, type SheetRow } from "./sheet.ts";

/** Pretty short number for detail lines (plain for normal magnitudes, else scientific). */
function fmtNum(x: number): string {
  if (!isFinite(x)) return x > 0 ? "∞" : "-∞";
  const a = Math.abs(x);
  if (a !== 0 && (a < 1e-4 || a >= 1e6)) return x.toExponential(3);
  return parseFloat(x.toPrecision(4)).toString();
}

function fmtDof(x: number): string { return isFinite(x) ? x.toFixed(1) : "∞"; }

function renderRow(container: HTMLElement, row: SheetRow): void {
  if (row.kind === "blank") { container.createDiv({ cls: "uc-blank" }); return; }
  if (row.kind === "comment") {
    container.createDiv({ cls: "uc-comment", text: row.source.trim() });
    return;
  }

  const line = container.createDiv({ cls: "uc-row" });
  if (row.kind === "error") {
    line.createSpan({ cls: "uc-expr", text: row.source.trim() });
    line.createSpan({ cls: "uc-error", text: `⚠ ${row.error}` });
    return;
  }

  line.createSpan({ cls: "uc-label", text: row.name ? `${row.name} =` : "=" });
  line.createSpan({ cls: "uc-result", text: row.formatted!.long });

  if (row.expanded) {
    const ex = row.expanded;
    const pct = Math.round((ex.coverage ?? 0.95) * 100);
    line.createSpan({
      cls: "uc-detail",
      text: `U${pct} = ${fmtNum(ex.U)}  (k = ${ex.k.toFixed(2)}, ν_eff = ${fmtDof(ex.nuEff)})`,
    });
  }

  if (row.mc) {
    const mc = row.mc;
    line.createSpan({
      cls: "uc-detail",
      text: `MC: ${fmtNum(mc.mean)} ± ${fmtNum(mc.std)}  ${Math.round(mc.coverage * 100)}% [${fmtNum(mc.intervalSym[0])}, ${fmtNum(mc.intervalSym[1])}]${Math.abs(mc.skewness) > 0.3 ? `  skew ${mc.skewness.toFixed(2)}` : ""}`,
    });
  }

  if (row.budget) {
    const tbl = container.createEl("table", { cls: "uc-budget" });
    const head = tbl.createEl("tr");
    for (const h of ["source", "u\u1d62", "% variance", "dof"]) head.createEl("th", { text: h });
    for (const e of row.budget.entries) {
      const tr = tbl.createEl("tr");
      tr.createEl("td", { text: e.tag ?? "\u2014" });
      tr.createEl("td", { text: fmtNum(e.contribution) });
      tr.createEl("td", { text: `${e.percent.toFixed(1)}%` });
      tr.createEl("td", { text: isFinite(e.dof) ? String(e.dof) : "\u221e" });
    }
  }
}

/** Render a whole evaluated sheet into the supplied element. */
export function renderSheet(el: HTMLElement, result: SheetResult): void {
  const container = el.createDiv({ cls: "uncertainty-calc" });
  for (const row of result.rows) renderRow(container, row);
}
