import { Plugin } from "obsidian";
import { evalSheet, type SheetOptions } from "./sheet.ts";
import { renderSheet } from "./render.ts";
import { computeInline, inlineCalcExtension } from "./inline.ts";
import { type UncertaintySettings, DEFAULT_SETTINGS, UncertaintySettingTab } from "./settings.ts";

export default class UncertaintyCalcPlugin extends Plugin {
  settings!: UncertaintySettings;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.addSettingTab(new UncertaintySettingTab(this.app, this));

    // ```calc fenced blocks → a multi-line uncertainty sheet (works in both modes)
    this.registerMarkdownCodeBlockProcessor("calc", (source, el) => {
      const opts: SheetOptions = {
        coverage: this.settings.coverage,
        sigFigs: this.settings.sigFigs,
        mcTrials: this.settings.mcTrials,
        mcSeed: this.settings.mcSeed,
      };
      try {
        renderSheet(el, evalSheet(source, opts));
      } catch (e) {
        el.createDiv({ cls: "uc-error", text: `\u26a0 ${(e as Error).message}` });
      }
    });

    // inline `=expr` → evaluated value:
    //   Reading view  → markdown post-processor (below)
    //   Live Preview  → CodeMirror editor extension (post-processors don't see inline code while editing)
    this.registerMarkdownPostProcessor((el) => {
      if (this.settings.enableInline) this.processInline(el);
    });
    this.registerEditorExtension(inlineCalcExtension(() => ({
      enableInline: this.settings.enableInline,
      sigFigs: this.settings.sigFigs,
    })));
  }

  private processInline(el: HTMLElement): void {
    for (const code of Array.from(el.querySelectorAll("code"))) {
      const txt = code.textContent ?? "";
      if (!txt.startsWith("=")) continue;
      const expr = txt.slice(1).trim();
      if (expr === "") continue;
      const res = computeInline(expr, this.settings.sigFigs);
      code.textContent = res.text;
      code.addClass(res.cls);
    }
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
