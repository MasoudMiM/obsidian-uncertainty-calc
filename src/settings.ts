import { App, PluginSettingTab, Setting } from "obsidian";
import type UncertaintyCalcPlugin from "./main.ts";

export interface UncertaintySettings {
  /** default coverage probability for expanded uncertainty (0 < p < 1) */
  coverage: number;
  /** significant figures shown on the uncertainty (1–3) */
  sigFigs: number;
  /** Monte Carlo trials for `| mc` */
  mcTrials: number;
  /** seed for reproducible Monte Carlo */
  mcSeed: number;
  /** evaluate inline `` `=expr` `` code spans */
  enableInline: boolean;
}

export const DEFAULT_SETTINGS: UncertaintySettings = {
  coverage: 0.95,
  sigFigs: 1,
  mcTrials: 100_000,
  mcSeed: 0x1234abcd,
  enableInline: true,
};

export class UncertaintySettingTab extends PluginSettingTab {
  plugin: UncertaintyCalcPlugin;

  constructor(app: App, plugin: UncertaintyCalcPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Coverage probability")
      .setDesc("Default coverage for expanded uncertainty (e.g. 0.95 → k ≈ 2).")
      .addText((t) =>
        t.setValue(String(this.plugin.settings.coverage)).onChange(async (v) => {
          const n = Number(v);
          if (n > 0 && n < 1) { this.plugin.settings.coverage = n; await this.plugin.saveSettings(); }
        })
      );

    new Setting(containerEl)
      .setName("Significant figures")
      .setDesc("Significant figures shown on the uncertainty (1–3).")
      .addText((t) =>
        t.setValue(String(this.plugin.settings.sigFigs)).onChange(async (v) => {
          const n = Math.round(Number(v));
          if (n >= 1 && n <= 3) { this.plugin.settings.sigFigs = n; await this.plugin.saveSettings(); }
        })
      );

    new Setting(containerEl)
      .setName("Monte Carlo trials")
      .setDesc("Number of samples for `| mc` (≥ 1000).")
      .addText((t) =>
        t.setValue(String(this.plugin.settings.mcTrials)).onChange(async (v) => {
          const n = Math.round(Number(v));
          if (n >= 1000) { this.plugin.settings.mcTrials = n; await this.plugin.saveSettings(); }
        })
      );

    new Setting(containerEl)
      .setName("Evaluate inline =expr")
      .setDesc("Replace inline code spans that begin with `=` by their evaluated value.")
      .addToggle((tg) =>
        tg.setValue(this.plugin.settings.enableInline).onChange(async (v) => {
          this.plugin.settings.enableInline = v;
          await this.plugin.saveSettings();
        })
      );
  }
}
