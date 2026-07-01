// Generates the data the figure scripts consume, straight from the tested engine:
//   _data/<case>.bin   raw Float64 Monte Carlo samples for the explainer plots
//   _data/meta.json     linear value/std for each case
//   _data/mockup.json   exact rendered strings for the README mockup
//
// Run:  node --experimental-strip-types tools/gen_data.ts
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { monteCarloSamples } from "../src/montecarlo.ts";
import { evaluate } from "../src/parser.ts";
import { evalSheet, type SheetRow } from "../src/sheet.ts";

const PM = "\u00b1";
const SUP2 = "\u00b2";
const OUT = new URL("./_data/", import.meta.url);
mkdirSync(fileURLToPath(OUT), { recursive: true });
const path = (name: string) => fileURLToPath(new URL(name, OUT));

// --- Monte Carlo samples for the comparison plot and the animated GIF ---
const cases = [
  { id: "square", form: `(1.0 ${PM} 0.3)**2`, label: `(1.0 ${PM} 0.3)${SUP2}` },
  { id: "tri", form: `(0 ${PM} 1 [rect]) + (0 ${PM} 1 [rect])`, label: `(0 ${PM} 1 [rect]) + (0 ${PM} 1 [rect])` },
  { id: "sin", form: `sin(1.5 ${PM} 0.3)`, label: `sin(1.5 ${PM} 0.3)` },
];
const meta = cases.map((c) => {
  const ys = monteCarloSamples(c.form, { trials: 500_000, seed: 12345 });
  writeFileSync(path(`${c.id}.bin`), Buffer.from(ys.buffer));
  const lin = evaluate(c.form, new Map());
  return { id: c.id, label: c.label, linValue: lin.value, linStd: lin.std };
});
writeFileSync(path("meta.json"), JSON.stringify(meta, null, 2));

// --- exact rendered strings for the mockup ---
const r1 = evalSheet(
  `# resistor power dissipation: P = I${SUP2}R\nI = 0.50 ${PM} 0.01\nR = 100 ${PM} 2\nP = I**2 * R | budget`,
  { sigFigs: 2 }
);
const asn = (x: SheetRow) => ({ name: x.name, long: x.formatted!.long });
const budgetRow = r1.rows.find((x) => x.budget)!;
const resistor = {
  comment: `# resistor power dissipation: P = I${SUP2}R`,
  rows: r1.rows.filter((x) => x.kind === "assignment").map(asn),
  budget: budgetRow.budget!.entries.map((e) => ({
    tag: e.tag, ui: e.contribution, pct: e.percent, dof: isFinite(e.dof) ? e.dof : null,
  })),
};

const r2 = evalSheet(
  `L = 1.000 ${PM} 0.002\nT = typeA(2.01, 2.00, 2.02, 1.99, 2.00)\ng = 4*pi**2*L/T**2 | expand 0.95`,
  { sigFigs: 2 }
);
const gr = r2.rows[2];
const pendulum = { long: gr.formatted!.long, U: gr.expanded!.U, k: gr.expanded!.k, nu: gr.expanded!.nuEff };

const inlineU = evaluate(`2*pi*sqrt((1.000 ${PM} 0.002)/(9.81 ${PM} 0.02))`, new Map());
const inline = { long: `${inlineU.value.toFixed(3)} ${PM} ${inlineU.std.toFixed(3)}` };

writeFileSync(path("mockup.json"), JSON.stringify({ resistor, pendulum, inline }, null, 2));
console.log("wrote tools/_data/: meta.json, mockup.json, and 3 sample .bin files");
