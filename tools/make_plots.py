#!/usr/bin/env python3
"""Render assets/mc-vs-linear.png and assets/mc-emerge.gif from tools/_data/.

Run after tools/gen_data.ts:
    python3 tools/make_plots.py
"""
import io
import json
import os
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy.stats import skew
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "_data")
ASSETS = os.path.join(HERE, "..", "assets")
os.makedirs(ASSETS, exist_ok=True)

BG, PANEL, TXT, MUT = "#1e1e1e", "#262626", "#dcddde", "#9aa0a6"
ACC, LIN, GRID = "#a78bfa", "#ff9e64", "#3a3a3a"

meta = json.load(open(os.path.join(DATA, "meta.json")))
by_id = {m["id"]: m for m in meta}
samples = {m["id"]: np.fromfile(os.path.join(DATA, f"{m['id']}.bin"), dtype=np.float64) for m in meta}

RANGES = {"square": (-0.3, 3.2), "tri": (-2.6, 2.6), "sin": (0.45, 1.04)}
NOTES = {
    "square": "squaring shifts the mean up\nand skews the distribution",
    "tri": "sum of two uniforms is\ntriangular, not Gaussian",
    "sin": "near sin's peak the linear\nuncertainty is ~3x too small",
}


def gaussian(xs, mu, sg):
    return np.exp(-0.5 * ((xs - mu) / sg) ** 2) / (sg * np.sqrt(2 * np.pi))


# ---------- three-panel comparison ----------
fig, axes = plt.subplots(1, 3, figsize=(13.2, 4.2), facecolor=BG)
fig.suptitle("Linear (GUM)  vs  Monte Carlo (GUM-S1):  the same inputs, propagated two ways",
             color=TXT, fontsize=14, fontweight="bold", y=1.02)
for ax, m in zip(axes, meta):
    y = samples[m["id"]]
    lo, hi = RANGES[m["id"]]
    mu, sg = m["linValue"], m["linStd"]
    ax.set_facecolor(PANEL)
    n, _, _ = ax.hist(y, bins=120, range=(lo, hi), density=True, color=ACC, alpha=0.85,
                      edgecolor="none", label="Monte Carlo")
    xs = np.linspace(lo, hi, 400)
    ax.plot(xs, gaussian(xs, mu, sg), color=LIN, lw=2.4, label="linear +/- (Gaussian)")
    ax.fill_between(xs, gaussian(xs, mu, sg), color=LIN, alpha=0.10)
    ax.set_ylim(0, float(np.max(n)) * 1.18)
    ax.axvline(mu, color=LIN, ls="--", lw=1.2, alpha=0.9)
    ax.axvline(np.mean(y), color=ACC, ls="--", lw=1.2, alpha=0.9)
    ax.set_title(m["label"], color=TXT, fontsize=12, fontfamily="monospace", pad=8)
    info = f"linear:  {mu:.3g} +/- {sg:.2g}\nMC:      {np.mean(y):.3g} +/- {np.std(y):.2g}\nskew:    {skew(y):+.2f}"
    ax.text(0.97, 0.97, info, transform=ax.transAxes, ha="right", va="top", color=TXT,
            fontsize=9.5, fontfamily="monospace",
            bbox=dict(boxstyle="round,pad=0.45", fc=BG, ec=GRID, alpha=0.92))
    ax.text(0.03, 0.03, NOTES[m["id"]], transform=ax.transAxes, ha="left", va="bottom",
            color=MUT, fontsize=8.6, style="italic")
    ax.tick_params(colors=MUT, labelsize=8)
    for s in ax.spines.values():
        s.set_color(GRID)
    ax.grid(True, color=GRID, alpha=0.35, lw=0.6)
    leg = ax.legend(loc="upper left", fontsize=8.5, framealpha=0.0)
    for t in leg.get_texts():
        t.set_color(TXT)
fig.tight_layout(rect=[0, 0, 1, 0.98])
fig.savefig(os.path.join(ASSETS, "mc-vs-linear.png"), dpi=150, facecolor=BG, bbox_inches="tight")
plt.close(fig)
print("wrote assets/mc-vs-linear.png")

# ---------- animated GIF: the distribution emerging ----------
y = samples["square"]
lo, hi = RANGES["square"]
mu, sg = by_id["square"]["linValue"], by_id["square"]["linStd"]
xs = np.linspace(lo, hi, 400)
g = gaussian(xs, mu, sg)
full_n, _ = np.histogram(y, bins=90, range=(lo, hi), density=True)
ymax = max(full_n.max(), g.max()) * 1.18

frames = []
for N in [300, 1500, 8000, 40000, 150000, 500000]:
    s = y[:N]
    fig, ax = plt.subplots(figsize=(7.4, 4.3), facecolor=BG)
    ax.set_facecolor(PANEL)
    ax.hist(s, bins=90, range=(lo, hi), density=True, color=ACC, alpha=0.85,
            edgecolor="none", label=f"Monte Carlo (N={N:,})")
    ax.plot(xs, g, color=LIN, lw=2.4, label="linear +/- (Gaussian)")
    ax.fill_between(xs, g, color=LIN, alpha=0.10)
    ax.axvline(mu, color=LIN, ls="--", lw=1.1, alpha=0.9)
    ax.axvline(np.mean(s), color=ACC, ls="--", lw=1.1, alpha=0.9)
    ax.set_xlim(lo, hi)
    ax.set_ylim(0, ymax)
    ax.set_title("Propagating  (1.0 +/- 0.3)^2  :  linear vs Monte Carlo",
                 color=TXT, fontsize=13, fontweight="bold", pad=10)
    info = f"linear:  {mu:.3g} +/- {sg:.2g}\nMC:      {np.mean(s):.3g} +/- {np.std(s):.2g}\nskew:    {skew(s):+.2f}"
    ax.text(0.97, 0.97, info, transform=ax.transAxes, ha="right", va="top", color=TXT,
            fontsize=10, fontfamily="monospace",
            bbox=dict(boxstyle="round,pad=0.45", fc=BG, ec=GRID, alpha=0.92))
    ax.tick_params(colors=MUT, labelsize=8)
    for sp in ax.spines.values():
        sp.set_color(GRID)
    ax.grid(True, color=GRID, alpha=0.35, lw=0.6)
    leg = ax.legend(loc="upper left", fontsize=9, framealpha=0.0)
    for t in leg.get_texts():
        t.set_color(TXT)
    fig.tight_layout()
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=110, facecolor=BG)
    plt.close(fig)
    buf.seek(0)
    frames.append(Image.open(buf).convert("RGB"))

frames[0].save(os.path.join(ASSETS, "mc-emerge.gif"), save_all=True, append_images=frames[1:],
               duration=[750, 750, 750, 900, 1100, 2600], loop=0, optimize=True)
print("wrote assets/mc-emerge.gif")
