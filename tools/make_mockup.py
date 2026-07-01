#!/usr/bin/env python3
"""Render assets/screenshot.png (a mockup of a rendered calc block) from tools/_data/mockup.json.

Run after tools/gen_data.ts:
    python3 tools/make_mockup.py

NOTE: this is a faithful *mockup* built from real engine output and the plugin's own CSS
colors. For an authentic capture, open EXAMPLE.md in Obsidian and screenshot instead.
"""
import json
import os
from xml.sax.saxutils import escape
import cairosvg

HERE = os.path.dirname(os.path.abspath(__file__))
data = json.load(open(os.path.join(HERE, "_data", "mockup.json")))
ASSETS = os.path.join(HERE, "..", "assets")
os.makedirs(ASSETS, exist_ok=True)

W, H = 772, 408
BG, BAR, TXT, MUT, ACC = "#1e1e1e", "#262626", "#dcddde", "#9aa0a6", "#a78bfa"
FAINT, BORD, CHIPBG, HEAD = "#6c7079", "#3a3a3a", "#2d2a3a", "#e8e9ea"
MONO, SANS = "DejaVu Sans Mono", "DejaVu Sans"

el = []
def rect(x, y, w, h, fill, rx=0, opacity=1.0):
    el.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" opacity="{opacity}"/>')
def txt(x, y, s, fill=TXT, size=15, weight="normal", style="normal", font=MONO, anchor="start"):
    el.append(f'<text x="{x}" y="{y}" font-family="{font}" font-size="{size}" font-weight="{weight}" '
              f'font-style="{style}" fill="{fill}" text-anchor="{anchor}">{escape(s)}</text>')

def fmt_num(x):
    a = abs(x)
    if a != 0 and (a < 1e-4 or a >= 1e6):
        return f"{x:.3e}"
    return f"{float(f'{x:.4g}')}"

rect(0, 0, W, H, BG)
rect(0, 0, W, 40, BAR)
for i, c in enumerate(["#ff5f56", "#ffbd2e", "#27c93f"]):
    el.append(f'<circle cx="{22 + i * 20}" cy="20" r="6" fill="{c}"/>')
txt(W / 2, 25, "lab-notebook.md", MUT, 13, anchor="middle", font=SANS)

LX = 30
txt(LX, 72, "Resistor power dissipation", HEAD, 18, weight="bold", font=SANS)
rect(LX, 86, 3, 118, ACC, rx=1, opacity=0.55)
bx = LX + 16
txt(bx, 104, data["resistor"]["comment"], FAINT, 13.5, style="italic")

ys = [128, 150, 172]
for y, r in zip(ys, data["resistor"]["rows"]):
    txt(bx + 34, y, f'{r["name"]} =', MUT, 15, anchor="end")
    txt(bx + 44, y, r["long"], TXT, 15, weight="bold")

tx = bx + 44
for x, s, a, c in [(tx, "source", "start", TXT), (tx + 150, "u_i", "end", MUT),
                   (tx + 270, "% variance", "end", MUT), (tx + 340, "dof", "end", MUT)]:
    txt(x, 192, s, c, 12.5, anchor=a)
rect(tx, 197, 348, 1, BORD)
for y, e in zip([212, 232], data["resistor"]["budget"]):
    txt(tx, y, str(e["tag"]), TXT, 13)
    txt(tx + 150, y, fmt_num(e["ui"]), MUT, 13, anchor="end")
    txt(tx + 270, y, f'{e["pct"]:.1f}%', MUT, 13, anchor="end")
    txt(tx + 340, y, "\u221e" if e["dof"] is None else str(e["dof"]), MUT, 13, anchor="end")

txt(LX, 282, "g from a pendulum", HEAD, 18, weight="bold", font=SANS)
rect(LX, 296, 3, 30, ACC, rx=1, opacity=0.55)
p = data["pendulum"]
txt(bx + 34, 318, "g =", MUT, 15, anchor="end")
txt(bx + 44, 318, p["long"], TXT, 15, weight="bold")
txt(bx + 200, 318, f'U95 = {p["U"]:.2f}  (k = {p["k"]:.2f}, \u03bd_eff = {p["nu"]:.1f})', ACC, 12.5)

py = 364
txt(LX, py, "Swing period:", TXT, 14, font=SANS)
chip_x, chip_w = LX + 108, 118
rect(chip_x, py - 15, chip_w, 21, CHIPBG, rx=4)
txt(chip_x + chip_w / 2, py, data["inline"]["long"], ACC, 13.5, anchor="middle")
txt(chip_x + chip_w + 10, py, "s   \u2190  inline  =2*pi*sqrt(L/g)", MUT, 13, font=SANS)

svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">' + "".join(el) + "</svg>"
cairosvg.svg2png(bytestring=svg.encode(), write_to=os.path.join(ASSETS, "screenshot.png"),
                 output_width=W * 2, output_height=H * 2, background_color=BG)
print("wrote assets/screenshot.png")
