import {
  ViewPlugin, type ViewUpdate, type EditorView, Decoration, type DecorationSet, WidgetType,
} from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { RangeSetBuilder } from "@codemirror/state";
import { evaluate } from "./parser.ts";
import { format } from "./format.ts";

/**
 * Inline `=expr` evaluation. Reading view is handled by a markdown post-processor (see
 * main.ts); Live Preview is handled here, because Obsidian does not run inline markdown
 * post-processors in the editor — only a CodeMirror editor extension sees inline code
 * while editing. Both share `computeInline`.
 */

export interface InlineSettings { enableInline: boolean; sigFigs: number; }
export interface InlineResult { text: string; cls: string; }

/** Evaluate the payload of an inline `=expr` (the part after the leading `=`). */
export function computeInline(expr: string, sigFigs: number): InlineResult {
  try {
    const u = evaluate(expr, new Map());
    return { text: format(u.value, u.std, sigFigs).long, cls: "uncertainty-inline" };
  } catch (e) {
    return { text: `\u26a0 ${(e as Error).message}`, cls: "uncertainty-inline-error" };
  }
}

class ResultWidget extends WidgetType {
  constructor(readonly res: InlineResult) { super(); }
  eq(other: ResultWidget): boolean { return other.res.text === this.res.text && other.res.cls === this.res.cls; }
  toDOM(): HTMLElement {
    const el = document.createElement("code");
    el.className = this.res.cls;
    el.textContent = this.res.text;
    return el;
  }
  ignoreEvent(): boolean { return false; }
}

function build(view: EditorView, get: () => InlineSettings): DecorationSet {
  const settings = get();
  const builder = new RangeSetBuilder<Decoration>();
  if (!settings.enableInline) return builder.finish();

  const doc = view.state.doc;
  const sel = view.state.selection;
  const hits: Array<{ from: number; to: number; deco: Decoration }> = [];

  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from, to,
      enter(node) {
        const name = node.type.name;
        if (!name.includes("inline-code") || name.includes("formatting")) return;
        const content = doc.sliceString(node.from, node.to);
        if (!content.startsWith("=")) return;
        // include the surrounding single backticks, if present
        let start = node.from, end = node.to;
        if (doc.sliceString(start - 1, start) === "`") start -= 1;
        if (doc.sliceString(end, end + 1) === "`") end += 1;
        // keep the source visible (and editable) while the caret is inside it
        if (sel.ranges.some((r) => r.from <= end && r.to >= start)) return;
        const res = computeInline(content.slice(1).trim(), settings.sigFigs);
        hits.push({ from: start, to: end, deco: Decoration.replace({ widget: new ResultWidget(res) }) });
      },
    });
  }

  hits.sort((a, b) => a.from - b.from || a.to - b.to);
  for (const h of hits) builder.add(h.from, h.to, h.deco);
  return builder.finish();
}

/** A CodeMirror editor extension that renders inline `=expr` while in Live Preview. */
export function inlineCalcExtension(get: () => InlineSettings) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) { this.decorations = build(view, get); }
      update(u: ViewUpdate): void {
        if (u.docChanged || u.viewportChanged || u.selectionSet) this.decorations = build(u.view, get);
      }
    },
    { decorations: (v) => v.decorations }
  );
}
