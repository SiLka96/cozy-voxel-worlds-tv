#!/usr/bin/env python3
"""
Procedural Store Asset & Icon Generator for Cozy Voxel Worlds TV v1.0.0.

Generates 100% original shaded 3D isometric voxel dioramas, PWA icons,
platform store icons, TV banners, splash screens, and 6 Full HD (1920x1080)
screenshots using only Python 3.12 stdlib + Pillow.

Zero external assets. Zero third-party trademarks. Fully deterministic.
"""

from __future__ import annotations

import math
import os
import random
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from PIL import Image, ImageDraw, ImageFilter, ImageFont

# ---------------------------------------------------------------------------
# Paths & Brand Palette
# ---------------------------------------------------------------------------

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / "public"
STORE_KIT = ROOT / "releases" / "store-kit"
ICONS_DIR = STORE_KIT / "icons"
BANNERS_DIR = STORE_KIT / "banners"
SHOTS_DIR = STORE_KIT / "screenshots"

# Brand Design Tokens
OBSIDIAN = (18, 21, 28)        # #12151C
OBSIDIAN_DEEP = (11, 13, 18)   # #0B0D12
OBSIDIAN_CARD = (24, 29, 39)   # #181D27
GOLD = (224, 169, 88)          # #E0A958
GOLD_SOFT = (244, 208, 146)    # #F4D092
GOLD_DARK = (163, 114, 46)     # #A3722E
IVORY = (245, 242, 235)        # #F5F2EB
SLATE = (154, 164, 178)        # #9AA4B2
EMERALD = (98, 186, 138)       # #62BA8A
AMBER_GLOW = (255, 179, 82)
WARM_FLAME = (255, 214, 128)
SAKURA_PINK = (246, 176, 198)
CYAN_SOFT = (118, 214, 234)


# ---------------------------------------------------------------------------
# Font Loading (Windows/Linux TTF with graceful fallback)
# ---------------------------------------------------------------------------

_FONT_CACHE: Dict[Tuple[str, int], ImageFont.FreeTypeFont | ImageFont.ImageFont] = {}

_FONT_CANDIDATES = {
    "regular": [
        r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\calibri.ttf",
        r"C:\Windows\Fonts\arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ],
    "bold": [
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\calibrib.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ],
    "light": [
        r"C:\Windows\Fonts\segoeuil.ttf",
        r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ],
    "semibold": [
        r"C:\Windows\Fonts\seguisb.ttf",
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ],
    "mono": [
        r"C:\Windows\Fonts\consola.ttf",
        r"C:\Windows\Fonts\cour.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    ],
}


def get_font(weight: str, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    key = (weight, size)
    if key in _FONT_CACHE:
        return _FONT_CACHE[key]
    for path in _FONT_CANDIDATES.get(weight, _FONT_CANDIDATES["regular"]):
        if os.path.exists(path):
            try:
                font = ImageFont.truetype(path, size=size)
                _FONT_CACHE[key] = font
                return font
            except Exception:
                continue
    font = ImageFont.load_default()
    _FONT_CACHE[key] = font
    return font


# ---------------------------------------------------------------------------
# Color & Drawing Utilities
# ---------------------------------------------------------------------------

def clamp(v: float, lo: float = 0.0, hi: float = 255.0) -> int:
    return int(max(lo, min(hi, round(v))))


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def lerp_color(c1: Tuple[int, int, int], c2: Tuple[int, int, int], t: float) -> Tuple[int, int, int]:
    return (clamp(lerp(c1[0], c2[0], t)), clamp(lerp(c1[1], c2[1], t)), clamp(lerp(c1[2], c2[2], t)))


def shade(c: Tuple[int, int, int], factor: float) -> Tuple[int, int, int]:
    return (clamp(c[0] * factor), clamp(c[1] * factor), clamp(c[2] * factor))


def make_gradient(size: Tuple[int, int], stops: List[Tuple[float, Tuple[int, int, int]]]) -> Image.Image:
    w, h = size
    strip = Image.new("RGB", (1, h))
    px = strip.load()
    for y in range(h):
        t = y / max(1, h - 1)
        col = stops[-1][1]
        for i in range(len(stops) - 1):
            p0, c0 = stops[i]
            p1, c1 = stops[i + 1]
            if p0 <= t <= p1:
                local = (t - p0) / max(1e-6, p1 - p0)
                col = lerp_color(c0, c1, local)
                break
        px[0, y] = col
    return strip.resize((w, h), Image.Resampling.NEAREST).convert("RGBA")


def add_glow(canvas: Image.Image, cx: float, cy: float, radius: float, color: Tuple[int, int, int], strength: float = 0.65) -> None:
    r = int(max(4, radius))
    size = r * 2
    overlay = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    steps = 22
    for i in range(steps):
        frac = 1.0 - i / steps
        rad = r * frac
        alpha = int(255 * strength * (1.0 - frac) ** 1.9 * 0.22)
        if alpha <= 0:
            continue
        od.ellipse((r - rad, r - rad, r + rad, r + rad), fill=(color[0], color[1], color[2], alpha))
    overlay = overlay.filter(ImageFilter.GaussianBlur(radius=max(1.0, r * 0.08)))
    canvas.alpha_composite(overlay, (int(cx - r), int(cy - r)))


def add_stars(canvas: Image.Image, seed: int, count: int = 130, max_y_frac: float = 0.62, warm_chance: float = 0.22) -> None:
    rng = random.Random(seed)
    w, h = canvas.size
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(count):
        x = rng.uniform(0, w)
        y = rng.uniform(0, h * max_y_frac)
        fade = 1.0 - (y / max(1.0, h * max_y_frac)) * 0.65
        alpha = int(rng.uniform(80, 235) * fade)
        rad = rng.choice([0.8, 1.0, 1.2, 1.6, 2.2])
        if rng.random() < warm_chance:
            col = (255, 228, 178, alpha)
        else:
            col = (232, 240, 255, alpha)
        d.ellipse((x - rad, y - rad, x + rad, y + rad), fill=col)
        if rad >= 2.0:
            d.line((x - 5, y, x + 5, y), fill=(col[0], col[1], col[2], alpha // 2), width=1)
            d.line((x, y - 5, x, y + 5), fill=(col[0], col[1], col[2], alpha // 2), width=1)
    canvas.alpha_composite(layer)


def add_crescent_moon(canvas: Image.Image, cx: float, cy: float, radius: float, color: Tuple[int, int, int] = (248, 238, 210)) -> None:
    add_glow(canvas, cx, cy, radius * 3.4, (240, 220, 178), strength=0.45)
    size = int(radius * 3)
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    m = size / 2
    d.ellipse((m - radius, m - radius, m + radius, m + radius), fill=color + (255,))
    d.ellipse((m - radius * 0.62, m - radius * 1.08, m + radius * 1.28, m + radius * 0.82), fill=(0, 0, 0, 0))
    canvas.alpha_composite(layer, (int(cx - m), int(cy - m)))


def add_rain(canvas: Image.Image, seed: int, count: int = 210, slant: float = -0.18, color: Tuple[int, int, int] = (182, 212, 248)) -> None:
    rng = random.Random(seed)
    w, h = canvas.size
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(count):
        x = rng.uniform(-60, w + 60)
        y = rng.uniform(0, h)
        length = rng.uniform(18, 52)
        alpha = int(rng.uniform(35, 115))
        dx = length * slant
        d.line((x, y, x + dx, y + length), fill=(color[0], color[1], color[2], alpha), width=rng.choice([1, 1, 2]))
    canvas.alpha_composite(layer)


def add_petals(canvas: Image.Image, seed: int, count: int = 68) -> None:
    rng = random.Random(seed)
    w, h = canvas.size
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    palette = [(255, 206, 222), (246, 170, 196), (255, 226, 234), (235, 148, 178)]
    for _ in range(count):
        x = rng.uniform(0, w)
        y = rng.uniform(0, h)
        rx = rng.uniform(3, 8)
        ry = rng.uniform(2, 4.5)
        col = rng.choice(palette) + (int(rng.uniform(120, 230)),)
        d.ellipse((x - rx, y - ry, x + rx, y + ry), fill=col)
    canvas.alpha_composite(layer)


def add_vignette(canvas: Image.Image, strength: float = 0.42) -> None:
    w, h = canvas.size
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    steps = 16
    for i in range(steps):
        frac = i / steps
        pad_x = int(w * 0.48 * frac)
        pad_y = int(h * 0.48 * frac)
        alpha = int(255 * strength * ((1.0 - frac) ** 2.2) * 0.25)
        if alpha <= 0:
            continue
        d.rectangle((0, 0, w, h), outline=(6, 8, 13, alpha), width=max(1, int(min(w, h) * 0.045)))
        if i == 0:
            continue
        d.rounded_rectangle(
            (pad_x * 0.35, pad_y * 0.35, w - pad_x * 0.35, h - pad_y * 0.35),
            radius=int(min(w, h) * 0.08),
            outline=(6, 8, 13, alpha),
            width=max(2, int(min(w, h) * 0.04)),
        )
    canvas.alpha_composite(layer.filter(ImageFilter.GaussianBlur(radius=min(w, h) * 0.025)))


def draw_glass_card(
    canvas: Image.Image,
    box: Tuple[int, int, int, int],
    radius: int = 20,
    fill: Tuple[int, int, int, int] = (18, 21, 28, 205),
    outline: Tuple[int, int, int, int] = (255, 255, 255, 38),
    outline_width: int = 2,
    blur_bg: bool = True,
) -> None:
    x0, y0, x1, y1 = [int(v) for v in box]
    if blur_bg and x1 > x0 and y1 > y0:
        crop = canvas.crop((x0, y0, x1, y1)).filter(ImageFilter.GaussianBlur(radius=14))
        mask = Image.new("L", (x1 - x0, y1 - y0), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, x1 - x0, y1 - y0), radius=radius, fill=255)
        canvas.paste(crop, (x0, y0), mask)
    overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.rounded_rectangle((x0, y0, x1, y1), radius=radius, fill=fill, outline=outline, width=outline_width)
    canvas.alpha_composite(overlay)


# ---------------------------------------------------------------------------
# Shaded 3D Isometric Voxel Engine
# ---------------------------------------------------------------------------

class VoxelScene:
    """Lightweight painter's-algorithm isometric voxel renderer."""

    def __init__(self, ox: float, oy: float, unit: float) -> None:
        self.ox = ox
        self.oy = oy
        self.tw = unit        # half-tile width
        self.th = unit * 0.5  # half-tile height
        self.tz = unit * 0.86 # vertical voxel height
        self.blocks: Dict[Tuple[int, int, int], Tuple[Tuple[int, int, int], float]] = {}
        self.glows: List[Tuple[float, float, float, float, Tuple[int, int, int], float]] = []

    def put(self, x: int, y: int, z: int, color: Tuple[int, int, int], emissive: float = 0.0) -> None:
        self.blocks[(x, y, z)] = (color, emissive)

    def remove(self, x: int, y: int, z: int) -> None:
        self.blocks.pop((x, y, z), None)

    def box(
        self,
        x0: int,
        x1: int,
        y0: int,
        y1: int,
        z0: int,
        z1: int,
        color: Tuple[int, int, int],
        jitter: int = 0,
        rng: Optional[random.Random] = None,
        emissive: float = 0.0,
    ) -> None:
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                for z in range(z0, z1 + 1):
                    c = color
                    if jitter and rng:
                        d = rng.randint(-jitter, jitter)
                        c = (clamp(c[0] + d), clamp(c[1] + d), clamp(c[2] + d))
                    self.put(x, y, z, c, emissive=emissive)

    def glow(self, x: float, y: float, z: float, radius_units: float, color: Tuple[int, int, int], strength: float = 0.65) -> None:
        self.glows.append((x, y, z, radius_units, color, strength))

    def project(self, x: float, y: float, z: float) -> Tuple[float, float]:
        sx = self.ox + (x - y) * self.tw
        sy = self.oy + (x + y) * self.th - z * self.tz
        return sx, sy

    def add_pine_tree(self, x: int, y: int, z: int, height: int = 5, leaf_color: Tuple[int, int, int] = (54, 108, 78)) -> None:
        trunk_h = max(1, height // 3)
        for i in range(trunk_h):
            self.put(x, y, z + i, (96, 68, 48))
        base_z = z + trunk_h
        for layer in range(height):
            r = max(0, 2 - (layer // 2))
            shade_f = 0.90 + layer * 0.055
            col = shade(leaf_color, shade_f)
            for dx in range(-r, r + 1):
                for dy in range(-r, r + 1):
                    if abs(dx) + abs(dy) <= r + (1 if r >= 2 else 0):
                        if r == 2 and abs(dx) == 2 and abs(dy) == 2:
                            continue
                        self.put(x + dx, y + dy, base_z + layer, col)
        self.put(x, y, base_z + height, shade(leaf_color, 1.18))

    def add_sakura_tree(self, x: int, y: int, z: int, rng: random.Random) -> None:
        for i in range(4):
            self.put(x, y, z + i, (88, 60, 52))
        self.put(x + 1, y, z + 3, (96, 66, 56))
        self.put(x, y - 1, z + 3, (96, 66, 56))
        pinks = [(244, 166, 194), (252, 196, 214), (236, 146, 178), (255, 218, 228)]
        for dx in range(-3, 4):
            for dy in range(-3, 4):
                for dz in range(0, 3):
                    dist = math.sqrt(dx * dx + dy * dy + (dz * 1.4) ** 2)
                    if dist <= 3.15 and rng.random() > 0.14:
                        self.put(x + dx, y + dy, z + 4 + dz, rng.choice(pinks))
        # Hanging blossom tips
        for dx, dy in [(-2, 1), (2, -1), (1, 2), (-1, -2)]:
            self.put(x + dx, y + dy, z + 3, (244, 174, 200))

    def add_lantern(self, x: int, y: int, z: int, color: Tuple[int, int, int] = (255, 196, 102), post_h: int = 2) -> None:
        for i in range(post_h):
            self.put(x, y, z + i, (68, 56, 48))
        self.put(x, y, z + post_h, color, emissive=1.0)
        self.put(x, y, z + post_h + 1, (54, 48, 46))
        self.glow(x, y, z + post_h + 0.3, 3.6, color, strength=0.72)

    def render(self, canvas: Image.Image, ambient: Tuple[float, float, float] = (1.0, 1.0, 1.0), edge_alpha: int = 26) -> None:
        # Soft drop shadow halo beneath whole scene
        layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)

        # Back-to-front painter's order
        ordered = sorted(self.blocks.items(), key=lambda kv: (kv[0][0] + kv[0][1], kv[0][2], kv[0][0] - kv[0][1]))
        tw, th, tz = self.tw, self.th, self.tz

        def tint(rgb: Tuple[int, int, int], f: float, emis: float) -> Tuple[int, int, int, int]:
            if emis > 0:
                blend = min(1.0, emis)
                r = lerp(rgb[0] * f * ambient[0], rgb[0] * 1.15, blend)
                g = lerp(rgb[1] * f * ambient[1], rgb[1] * 1.15, blend)
                b = lerp(rgb[2] * f * ambient[2], rgb[2] * 1.15, blend)
                return (clamp(r), clamp(g), clamp(b), 255)
            return (clamp(rgb[0] * f * ambient[0]), clamp(rgb[1] * f * ambient[1]), clamp(rgb[2] * f * ambient[2]), 255)

        for (x, y, z), (col, emis) in ordered:
            sx, sy = self.project(x, y, z)
            # Cube vertices
            top_c = (sx, sy - tz)
            right_c = (sx + tw, sy - tz + th)
            mid_c = (sx, sy - tz + 2 * th)
            left_c = (sx - tw, sy - tz + th)

            bot_r = (sx + tw, sy + th)
            bot_m = (sx, sy + 2 * th)
            bot_l = (sx - tw, sy + th)

            has_top = (x, y, z + 1) in self.blocks
            has_left = (x, y + 1, z) in self.blocks
            has_right = (x + 1, y, z) in self.blocks

            outline = (0, 0, 0, edge_alpha) if edge_alpha > 0 and emis == 0 else None

            if not has_top:
                d.polygon([top_c, right_c, mid_c, left_c], fill=tint(col, 1.09, emis), outline=outline)
            if not has_left:
                d.polygon([left_c, mid_c, bot_m, bot_l], fill=tint(col, 0.80, emis), outline=outline)
            if not has_right:
                d.polygon([mid_c, right_c, bot_r, bot_m], fill=tint(col, 0.62, emis), outline=outline)

            # Subtle specular top-edge highlight for crispness
            if not has_top and tw >= 8 and emis == 0:
                hi = (255, 248, 232, 26)
                d.line([left_c, top_c, right_c], fill=hi, width=1)

        canvas.alpha_composite(layer)

        # Render warm/colored volumetric light halos on top
        for gx, gy, gz, rad_u, gcol, gstr in self.glows:
            px, py = self.project(gx, gy, gz)
            add_glow(canvas, px, py, rad_u * tw, gcol, strength=gstr)


# ---------------------------------------------------------------------------
# 5 Signature Cozy Voxel Dioramas
# ---------------------------------------------------------------------------

def render_campfire_village(size: Tuple[int, int], ox_frac: float = 0.50, oy_frac: float = 0.50, unit_scale: float = 1.0) -> Image.Image:
    w, h = size
    canvas = make_gradient(
        size,
        [
            (0.00, (11, 16, 30)),
            (0.45, (24, 34, 62)),
            (0.75, (64, 52, 76)),
            (1.00, (124, 78, 62)),
        ],
    )
    add_stars(canvas, seed=101, count=160, max_y_frac=0.58)
    add_crescent_moon(canvas, w * 0.80, h * 0.19, min(w, h) * 0.042)

    unit = min(w, h) * 0.036 * unit_scale
    scene = VoxelScene(w * ox_frac, h * oy_frac, unit)
    rng = random.Random(42)

    # Island base (deep slate + earth + mossy grass)
    scene.box(-6, 6, -6, 6, -2, -2, (58, 62, 72), jitter=6, rng=rng)
    scene.box(-6, 6, -6, 6, -1, -1, (98, 72, 54), jitter=7, rng=rng)
    scene.box(-6, 6, -6, 6, 0, 0, (74, 118, 82), jitter=8, rng=rng)

    # Winding stone path
    for x, y in [(-1, 2), (0, 2), (0, 3), (1, 3), (1, 4), (1, 5), (2, 1), (3, 1), (4, 1)]:
        scene.put(x, y, 0, (148, 144, 138))

    # Cozy timber cottage (back-left)
    scene.box(-5, -1, -5, -1, 1, 3, (164, 128, 92), jitter=6, rng=rng)
    # Stone chimney
    scene.box(-5, -5, -4, -4, 1, 6, (112, 114, 120), jitter=5, rng=rng)
    # Pitched warm terracotta roof
    for step in range(4):
        z = 4 + step
        scene.box(-6 + step, 0 - step, -5, -1, z, z, (152, 72, 58), jitter=5, rng=rng)
    # Glowing windows & door
    scene.put(-3, -1, 2, (255, 206, 112), emissive=1.0)
    scene.put(-2, -1, 2, (255, 206, 112), emissive=1.0)
    scene.put(-1, -3, 2, (255, 198, 100), emissive=1.0)
    scene.put(-3, -1, 1, (86, 56, 40))
    scene.glow(-2.5, -1, 2.2, 4.2, AMBER_GLOW, strength=0.68)

    # Second mini cabin (back-right)
    scene.box(2, 5, -5, -2, 1, 2, (150, 118, 88), jitter=5, rng=rng)
    for step in range(3):
        scene.box(1 + step, 6 - step, -5, -2, 3 + step, 3 + step, (132, 82, 62), jitter=4, rng=rng)
    scene.put(3, -2, 2, (255, 204, 112), emissive=1.0)
    scene.put(2, -3, 2, (255, 204, 112), emissive=1.0)
    scene.glow(3.2, -2.0, 2.0, 3.4, AMBER_GLOW, strength=0.58)

    # Campfire pit in clearing
    for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
        scene.put(1 + dx, 1 + dy, 1, (108, 106, 112))
    scene.put(1, 1, 1, (255, 146, 54), emissive=1.0)
    scene.put(1, 1, 2, (255, 218, 120), emissive=1.0)
    scene.glow(1, 1, 2.0, 5.8, (255, 174, 72), strength=0.92)

    # Log benches
    scene.put(-1, 1, 1, (112, 78, 52))
    scene.put(-1, 2, 1, (112, 78, 52))
    scene.put(3, 2, 1, (112, 78, 52))

    # Pine trees around perimeter
    scene.add_pine_tree(-5, 3, 1, height=5, leaf_color=(48, 96, 74))
    scene.add_pine_tree(-3, 5, 1, height=4, leaf_color=(56, 106, 78))
    scene.add_pine_tree(5, 3, 1, height=5, leaf_color=(46, 92, 72))
    scene.add_pine_tree(1, -5, 1, height=4, leaf_color=(54, 104, 80))

    # Warm path lanterns
    scene.add_lantern(-1, 3, 1, AMBER_GLOW, post_h=2)
    scene.add_lantern(4, 1, 1, AMBER_GLOW, post_h=2)

    # Floating underside tapered rock
    for x in range(-4, 5):
        for y in range(-4, 5):
            if abs(x) + abs(y) <= 6:
                scene.put(x, y, -3, (50, 54, 66))
    for x in range(-2, 3):
        for y in range(-2, 3):
            if abs(x) + abs(y) <= 3:
                scene.put(x, y, -4, (42, 46, 58))

    scene.render(canvas, ambient=(0.94, 0.90, 0.92), edge_alpha=24)

    # Rising campfire embers
    el = Image.new("RGBA", size, (0, 0, 0, 0))
    ed = ImageDraw.Draw(el)
    cx, cy = scene.project(1, 1, 2.5)
    for _ in range(36):
        ex = cx + rng.uniform(-unit * 3.8, unit * 3.8)
        ey = cy - rng.uniform(unit * 0.5, unit * 8.5)
        r = rng.uniform(1.4, 3.4)
        ed.ellipse((ex - r, ey - r, ex + r, ey + r), fill=(255, rng.randint(170, 232), 96, rng.randint(95, 225)))
    canvas.alpha_composite(el)
    add_vignette(canvas, 0.36)
    return canvas


def render_floating_waterfall(size: Tuple[int, int]) -> Image.Image:
    w, h = size
    canvas = make_gradient(
        size,
        [
            (0.00, (34, 72, 128)),
            (0.42, (92, 148, 198)),
            (0.75, (206, 192, 176)),
            (1.00, (120, 148, 180)),
        ],
    )
    add_glow(canvas, w * 0.72, h * 0.28, min(w, h) * 0.45, (255, 232, 186), strength=0.62)

    # Soft distant cloud bands
    cl = Image.new("RGBA", size, (0, 0, 0, 0))
    cd = ImageDraw.Draw(cl)
    rng = random.Random(202)
    for _ in range(16):
        cx = rng.uniform(0, w)
        cy = rng.uniform(h * 0.16, h * 0.86)
        rw = rng.uniform(w * 0.08, w * 0.20)
        rh = rng.uniform(h * 0.03, h * 0.065)
        cd.rounded_rectangle((cx - rw, cy - rh, cx + rw, cy + rh), radius=int(rh), fill=(255, 250, 242, rng.randint(42, 92)))
    canvas.alpha_composite(cl.filter(ImageFilter.GaussianBlur(radius=10)))

    unit = min(w, h) * 0.035
    scene = VoxelScene(w * 0.50, h * 0.44, unit)

    # Tapered floating island mass
    scene.box(-6, 6, -6, 6, 0, 0, (88, 152, 96), jitter=8, rng=rng)
    scene.box(-6, 6, -6, 6, -1, -1, (122, 92, 66), jitter=7, rng=rng)
    scene.box(-5, 5, -5, 5, -2, -2, (108, 112, 120), jitter=6, rng=rng)
    for z, rad in [(-3, 4), (-4, 3), (-5, 2), (-6, 1)]:
        for x in range(-rad, rad + 1):
            for y in range(-rad, rad + 1):
                if abs(x) + abs(y) <= rad + 1:
                    scene.put(x, y, z, shade((96, 102, 112), 0.94 + z * 0.05))
    # Glowing crystal embedded under island
    scene.put(0, 0, -7, (112, 224, 246), emissive=1.0)
    scene.glow(0, 0, -7, 4.2, CYAN_SOFT, strength=0.65)

    # Upper rocky terrace
    scene.box(-5, -1, -5, -1, 1, 2, (118, 122, 128), jitter=6, rng=rng)
    scene.box(-5, -1, -5, -1, 3, 3, (96, 162, 104), jitter=6, rng=rng)

    # Mountain spring & cascading waterfall
    for x in range(-3, -1):
        for y in range(-3, -1):
            scene.put(x, y, 3, (84, 178, 226), emissive=0.35)
    for z in range(0, 4):
        scene.put(-2, 0, z, (98, 198, 242), emissive=0.38)
        scene.put(-3, 0, z, (88, 188, 232), emissive=0.38)
    # River channel to island edge
    for y in range(1, 7):
        scene.put(-2, y, 0, (82, 182, 230), emissive=0.32)
        scene.put(-1, y, 0, (98, 198, 242), emissive=0.32)
    # Tall waterfall pouring into the clouds
    for z in range(-1, -13, -1):
        col = (118, 212, 248) if z % 2 == 0 else (188, 236, 255)
        scene.put(-2, 6, z, col, emissive=0.45)
        scene.put(-1, 6, z, col, emissive=0.45)
    scene.glow(-1.5, 6, -4, 4.8, (158, 226, 255), strength=0.52)

    # Stone shrine gazebo
    scene.box(2, 4, -4, -2, 1, 1, (192, 188, 182))
    for px, py in [(2, -4), (4, -4), (2, -2), (4, -2)]:
        scene.put(px, py, 2, (164, 128, 94))
        scene.put(px, py, 3, (164, 128, 94))
    scene.box(1, 5, -5, -1, 4, 4, (148, 86, 72))
    scene.box(2, 4, -4, -2, 5, 5, (168, 98, 78))
    scene.put(3, -3, 2, (255, 210, 126), emissive=1.0)
    scene.glow(3, -3, 2.2, 3.8, AMBER_GLOW, strength=0.66)

    # Lush trees
    scene.add_pine_tree(-4, -3, 4, height=4, leaf_color=(56, 128, 84))
    scene.add_pine_tree(4, 3, 1, height=5, leaf_color=(62, 134, 88))
    scene.add_pine_tree(-5, 3, 1, height=3, leaf_color=(72, 144, 92))
    scene.add_lantern(1, 2, 1, AMBER_GLOW, post_h=2)

    scene.render(canvas, ambient=(1.02, 1.0, 0.96), edge_alpha=20)
    add_vignette(canvas, 0.24)
    return canvas


def render_night_rain_train(size: Tuple[int, int]) -> Image.Image:
    w, h = size
    canvas = make_gradient(
        size,
        [
            (0.00, (9, 13, 26)),
            (0.45, (18, 28, 52)),
            (0.80, (32, 44, 72)),
            (1.00, (22, 28, 44)),
        ],
    )
    add_stars(canvas, seed=303, count=120, max_y_frac=0.45)

    unit = min(w, h) * 0.036
    scene = VoxelScene(w * 0.42, h * 0.50, unit)
    rng = random.Random(303)

    # Dark rainy hillside & pond base
    scene.box(-8, 8, -4, 4, -3, -3, (36, 44, 58), jitter=4, rng=rng)
    scene.box(-8, 8, -4, 4, -2, -2, (46, 62, 68), jitter=5, rng=rng)
    # Reflective rain-soaked pond
    for x in range(-6, 7):
        for y in range(2, 5):
            scene.put(x, y, -2, (42, 74, 108), emissive=0.18)

    # Stone railway viaduct arches spanning diagonally
    for x in range(-8, 9):
        scene.put(x, 0, 2, (92, 98, 110))
        scene.put(x, -1, 2, (82, 88, 100))
        scene.put(x, 0, 3, (124, 128, 138))
        scene.put(x, -1, 3, (112, 116, 126))
        if x % 5 == 0:
            for z in range(-2, 2):
                scene.put(x, 0, z, (76, 82, 94))
                scene.put(x, -1, z, (66, 72, 84))

    # Glowing cozy voxel train (locomotive + 2 passenger cars)
    cars = [(-5, -2), (-1, 2), (3, 6)]
    for idx, (x0, x1) in enumerate(cars):
        body_col = (54, 72, 98) if idx == 0 else (72, 82, 102)
        scene.box(x0, x1, -1, 0, 4, 5, body_col, jitter=3, rng=rng)
        scene.box(x0, x1, -1, 0, 6, 6, (44, 50, 64))
        for wx in range(x0 + 1, x1):
            scene.put(wx, 0, 5, (255, 208, 118), emissive=1.0)
        scene.glow((x0 + x1) / 2, 0.2, 5.0, 4.0, AMBER_GLOW, strength=0.68)
    # Warm headlight beam
    scene.put(7, 0, 4, (255, 240, 190), emissive=1.0)
    scene.glow(7.8, 0.2, 4.2, 5.2, (255, 224, 148), strength=0.78)

    # Pine silhouettes behind viaduct
    scene.add_pine_tree(-6, -3, -1, height=6, leaf_color=(36, 62, 62))
    scene.add_pine_tree(1, -3, -1, height=5, leaf_color=(38, 66, 64))
    scene.add_pine_tree(6, -3, -1, height=6, leaf_color=(34, 58, 60))

    # Trackside lanterns
    scene.add_lantern(-7, 2, -1, AMBER_GLOW, post_h=2)
    scene.add_lantern(4, 2, -1, AMBER_GLOW, post_h=2)

    scene.render(canvas, ambient=(0.86, 0.90, 1.0), edge_alpha=24)
    add_rain(canvas, seed=909, count=240, slant=-0.16)
    add_vignette(canvas, 0.42)
    return canvas


def render_sakura_zen_garden(size: Tuple[int, int]) -> Image.Image:
    w, h = size
    canvas = make_gradient(
        size,
        [
            (0.00, (54, 42, 86)),
            (0.32, (148, 86, 120)),
            (0.66, (238, 148, 122)),
            (1.00, (252, 206, 146)),
        ],
    )
    add_glow(canvas, w * 0.72, h * 0.42, min(w, h) * 0.42, (255, 214, 142), strength=0.72)

    unit = min(w, h) * 0.036
    scene = VoxelScene(w * 0.50, h * 0.52, unit)
    rng = random.Random(404)

    # Moss & gravel zen garden base
    scene.box(-7, 7, -6, 6, -2, -2, (82, 74, 84), jitter=5, rng=rng)
    scene.box(-7, 7, -6, 6, -1, -1, (108, 86, 72), jitter=5, rng=rng)
    scene.box(-7, 7, -6, 6, 0, 0, (112, 144, 88), jitter=7, rng=rng)

    # Koi pond through middle
    for x in range(-6, 7):
        for y in range(-1, 3):
            if abs(x) + abs(y) <= 8:
                scene.put(x, y, 0, (78, 152, 178), emissive=0.22)
    # Koi specks
    scene.put(-2, 1, 0, (244, 126, 84), emissive=0.35)
    scene.put(2, 0, 0, (252, 224, 198), emissive=0.35)

    # Vermilion arched wooden bridge
    for y in range(-2, 4):
        arch = 2 if y in (0, 1) else 1
        scene.put(0, y, arch, (186, 78, 66))
        scene.put(1, y, arch, (186, 78, 66))
        scene.put(-1, y, arch + 1, (198, 92, 76))
        scene.put(2, y, arch + 1, (198, 92, 76))

    # Tea pavilion (back-right)
    scene.box(3, 6, -5, -2, 1, 1, (158, 134, 114))
    for px, py in [(3, -5), (6, -5), (3, -2), (6, -2)]:
        scene.put(px, py, 2, (112, 78, 62))
        scene.put(px, py, 3, (112, 78, 62))
    scene.box(2, 7, -6, -1, 4, 4, (92, 74, 88))
    scene.box(3, 6, -5, -2, 5, 5, (108, 86, 102))
    # Shoji paper glow
    scene.put(4, -3, 2, (255, 222, 156), emissive=1.0)
    scene.put(5, -3, 2, (255, 222, 156), emissive=1.0)
    scene.glow(4.5, -3, 2.5, 4.6, (255, 204, 128), strength=0.72)

    # Blooming sakura trees
    scene.add_sakura_tree(-4, -3, 1, rng)
    scene.add_sakura_tree(4, 4, 1, rng)
    scene.add_sakura_tree(-5, 4, 1, rng)

    # Stone lanterns
    scene.add_lantern(-2, 3, 1, AMBER_GLOW, post_h=1)
    scene.add_lantern(2, -2, 1, AMBER_GLOW, post_h=1)

    scene.render(canvas, ambient=(1.04, 0.94, 0.96), edge_alpha=20)
    add_petals(canvas, seed=405, count=82)
    add_vignette(canvas, 0.28)
    return canvas


def render_cyber_lofi_room(size: Tuple[int, int]) -> Image.Image:
    w, h = size
    canvas = make_gradient(
        size,
        [
            (0.00, (14, 15, 32)),
            (0.50, (32, 26, 62)),
            (0.82, (58, 38, 78)),
            (1.00, (24, 20, 42)),
        ],
    )
    add_glow(canvas, w * 0.26, h * 0.30, min(w, h) * 0.38, (224, 118, 178), strength=0.38)
    add_glow(canvas, w * 0.72, h * 0.66, min(w, h) * 0.34, CYAN_SOFT, strength=0.28)

    unit = min(w, h) * 0.042
    scene = VoxelScene(w * 0.37, h * 0.54, unit)
    rng = random.Random(505)

    # Cutaway rooftop room floor & walls
    scene.box(-5, 5, -5, 5, 0, 0, (66, 58, 78), jitter=4, rng=rng)
    # Cozy woven rug
    scene.box(-2, 3, -1, 3, 0, 0, (124, 78, 106), jitter=3, rng=rng)
    # Back walls
    scene.box(-5, 5, -5, -5, 1, 5, (48, 44, 68), jitter=3, rng=rng)
    scene.box(-5, -5, -5, 5, 1, 5, (42, 38, 62), jitter=3, rng=rng)

    # Huge city-night window in left wall
    for y in range(-2, 4):
        for z in range(2, 5):
            sky_col = (24, 34, 68) if z > 2 else (62, 52, 94)
            scene.put(-5, y, z, sky_col, emissive=0.55)
    scene.put(-5, -1, 2, (255, 206, 128), emissive=1.0)
    scene.put(-5, 2, 2, (112, 224, 246), emissive=1.0)
    scene.glow(-5, 1, 3, 4.8, (132, 174, 255), strength=0.52)

    # Desk + glowing dual monitors
    scene.box(-3, 2, -4, -3, 1, 1, (108, 76, 58))
    scene.put(-1, -4, 2, (102, 218, 240), emissive=1.0)
    scene.put(0, -4, 2, (238, 148, 194), emissive=1.0)
    scene.glow(-0.5, -3.5, 2.2, 4.4, CYAN_SOFT, strength=0.66)

    # Warm amber desk lamp
    scene.put(-3, -4, 2, (255, 204, 114), emissive=1.0)
    scene.glow(-3, -4, 2.4, 4.0, AMBER_GLOW, strength=0.82)

    # Cozy bed with plush blankets
    scene.box(2, 5, 0, 4, 1, 1, (124, 98, 146))
    scene.put(2, 0, 2, (236, 226, 216))
    scene.put(3, 0, 2, (236, 226, 216))

    # Potted indoor plants
    scene.put(-4, 4, 1, (162, 102, 74))
    scene.put(-4, 4, 2, (74, 148, 104))
    scene.put(-4, 4, 3, (88, 168, 116))
    scene.put(4, -4, 1, (162, 102, 74))
    scene.put(4, -4, 2, (74, 148, 104))

    # Bookshelf with tiny lantern
    scene.box(1, 3, -5, -4, 2, 4, (84, 62, 54))
    scene.put(2, -4, 4, (255, 198, 106), emissive=1.0)
    scene.glow(2, -4, 4, 3.2, AMBER_GLOW, strength=0.62)

    scene.render(canvas, ambient=(0.92, 0.90, 1.02), edge_alpha=24)
    add_rain(canvas, seed=507, count=95, slant=-0.12, color=(190, 184, 245))
    add_vignette(canvas, 0.36)
    return canvas


# ---------------------------------------------------------------------------
# Brand Emblem Renderer (Icons & Banners)
# ---------------------------------------------------------------------------

def render_app_icon(size: int, rounded_bg: bool = True, border: bool = True) -> Image.Image:
    """Renders crisp square isometric voxel floating island + amber lantern icon."""
    canvas = make_gradient(
        (size, size),
        [
            (0.00, (14, 19, 34)),
            (0.55, (28, 38, 66)),
            (1.00, (54, 44, 68)),
        ],
    )
    add_stars(canvas, seed=77, count=42, max_y_frac=0.62)
    add_glow(canvas, size * 0.50, size * 0.44, size * 0.42, (255, 184, 88), strength=0.55)

    unit = size * 0.068
    scene = VoxelScene(size * 0.50, size * 0.56, unit)
    rng = random.Random(77)

    # Mini floating island
    scene.box(-2, 2, -2, 2, -1, -1, (92, 68, 52), jitter=5, rng=rng)
    scene.box(-2, 2, -2, 2, 0, 0, (78, 134, 88), jitter=6, rng=rng)
    scene.box(-1, 1, -1, 1, -2, -2, (62, 68, 82))
    scene.put(0, 0, -3, (50, 56, 70))

    # Tiny cabin roof & glowing amber lantern hero
    scene.box(-2, -1, -2, -1, 1, 2, (164, 124, 88))
    scene.box(-2, -1, -2, -1, 3, 3, (158, 78, 62))
    scene.put(-1, -1, 2, (255, 210, 118), emissive=1.0)
    scene.add_pine_tree(2, -1, 1, height=3, leaf_color=(52, 110, 78))
    scene.add_lantern(1, 1, 1, (255, 198, 102), post_h=2)

    scene.render(canvas, ambient=(0.98, 0.94, 0.94), edge_alpha=max(10, min(32, size // 16)))

    if border and size >= 117:
        bd = ImageDraw.Draw(canvas)
        w = max(2, size // 64)
        bd.rounded_rectangle(
            (w, w, size - w, size - w),
            radius=int(size * 0.19) if rounded_bg else 0,
            outline=GOLD + (135,),
            width=w,
        )

    if rounded_bg:
        mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, size, size), radius=int(size * 0.19), fill=255)
        out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        out.paste(canvas, (0, 0), mask)
        return out
    return canvas


def write_icon_svg(path: Path) -> None:
    svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="Cozy Voxel Worlds TV">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0E1322"/>
      <stop offset="58%" stop-color="#1E2844"/>
      <stop offset="100%" stop-color="#3A2D46"/>
    </linearGradient>
    <radialGradient id="lanternGlow" cx="50%" cy="44%" r="44%">
      <stop offset="0%" stop-color="#FFD480" stop-opacity="0.72"/>
      <stop offset="55%" stop-color="#E0A958" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#E0A958" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="96" fill="url(#sky)"/>
  <circle cx="256" cy="224" r="196" fill="url(#lanternGlow)"/>
  <!-- Floating voxel rock underside -->
  <polygon points="256,312 372,254 372,286 256,348" fill="#3B4254"/>
  <polygon points="256,312 140,254 140,286 256,348" fill="#515A70"/>
  <polygon points="256,348 318,315 256,396 194,315" fill="#313746"/>
  <!-- Grass top terrace -->
  <polygon points="256,196 382,259 256,322 130,259" fill="#5F9E68"/>
  <polygon points="256,322 382,259 382,282 256,345" fill="#46724E"/>
  <polygon points="256,322 130,259 130,282 256,345" fill="#6B8E5E"/>
  <!-- Mini cozy cabin -->
  <polygon points="200,192 250,167 250,218 200,243" fill="#B2845A"/>
  <polygon points="156,170 200,192 200,243 156,221" fill="#8C6444"/>
  <polygon points="200,128 260,158 200,188 140,158" fill="#A65442"/>
  <polygon points="200,188 260,158 260,174 200,204" fill="#7D3B2E"/>
  <polygon points="214,200 236,189 236,214 214,225" fill="#FFD37A"/>
  <!-- Amber hero lantern -->
  <rect x="292" y="198" width="10" height="58" fill="#4B3E36"/>
  <polygon points="297,158 320,170 297,182 274,170" fill="#FFE6A8"/>
  <polygon points="297,182 320,170 320,198 297,210" fill="#E0A958"/>
  <polygon points="297,182 274,170 274,198 297,210" fill="#F4C77B"/>
  <polygon points="297,146 324,160 297,174 270,160" fill="#3B3534"/>
  <!-- Subtle brushed gold border -->
  <rect x="8" y="8" width="496" height="496" rx="90" fill="none" stroke="#E0A958" stroke-opacity="0.55" stroke-width="5"/>
</svg>
"""
    path.write_text(svg, encoding="utf-8")


def compose_banner(
    size: Tuple[int, int],
    title: str = "Cozy Voxel Worlds",
    subtitle: str = "Ambient 3D Voxel Sanctuaries for Smart TV",
    badge: Optional[str] = "4K AMBIENT TV",
    scene_fn=render_campfire_village,
    center_layout: bool = False,
) -> Image.Image:
    w, h = size
    base = scene_fn(size, ox_frac=0.50 if center_layout else 0.70, oy_frac=0.54, unit_scale=0.95)
    # Dark reading scrim on left or center
    scrim = Image.new("RGBA", size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    if center_layout:
        sd.rectangle((0, int(h * 0.52), w, h), fill=(11, 13, 18, 175))
    else:
        for i in range(60):
            t = i / 59.0
            x = int(w * 0.68 * t)
            alpha = int(215 * (1.0 - t) ** 1.35)
            sd.line((x, 0, x, h), fill=(11, 13, 18, alpha), width=max(2, w // 55))
    base.alpha_composite(scrim)

    d = ImageDraw.Draw(base)
    pad_x = int(w * 0.065)

    if center_layout:
        f_title = get_font("bold", max(18, int(h * 0.095)))
        f_sub = get_font("regular", max(11, int(h * 0.044)))
        tb = d.textbbox((0, 0), title, font=f_title)
        tw = tb[2] - tb[0]
        ty = int(h * 0.62)
        d.text(((w - tw) / 2, ty), title, font=f_title, fill=IVORY)
        if subtitle and h >= 220:
            sb = d.textbbox((0, 0), subtitle, font=f_sub)
            sw = sb[2] - sb[0]
            d.text(((w - sw) / 2, ty + int(h * 0.125)), subtitle, font=f_sub, fill=GOLD_SOFT)
        if badge and h >= 220:
            f_b = get_font("bold", max(10, int(h * 0.032)))
            bb = d.textbbox((0, 0), badge, font=f_b)
            bw, bh = bb[2] - bb[0] + 24, bb[3] - bb[1] + 12
            bx, by = (w - bw) / 2, int(h * 0.84)
            d.rounded_rectangle((bx, by, bx + bw, by + bh), radius=bh // 2, fill=GOLD + (235,))
            d.text((bx + 12, by + 5), badge, font=f_b, fill=OBSIDIAN_DEEP)
    else:
        title_size = max(18, int(h * 0.115))
        f_title = get_font("bold", title_size)
        f_sub = get_font("regular", max(11, int(h * 0.045)))
        f_badge = get_font("bold", max(10, int(h * 0.030)))
        ty = int(h * 0.28)
        if badge and w >= 480:
            bb = d.textbbox((0, 0), badge, font=f_badge)
            bw, bh = bb[2] - bb[0] + 22, bb[3] - bb[1] + 10
            d.rounded_rectangle((pad_x, ty - bh - 18, pad_x + bw, ty - 18), radius=bh // 2, fill=GOLD + (38,), outline=GOLD + (190,), width=2)
            d.text((pad_x + 11, ty - bh - 14), badge, font=f_badge, fill=GOLD_SOFT)
        if w < 420:
            d.text((pad_x, int(h * 0.26)), "Cozy Voxel", font=f_title, fill=IVORY)
            d.text((pad_x, int(h * 0.44)), "Worlds TV", font=f_title, fill=GOLD_SOFT)
        else:
            d.text((pad_x, ty), "Cozy Voxel", font=f_title, fill=IVORY)
            d.text((pad_x, ty + int(title_size * 1.12)), "Worlds TV", font=f_title, fill=GOLD_SOFT)
            if subtitle:
                d.text((pad_x, ty + int(title_size * 2.55)), subtitle, font=f_sub, fill=SLATE)
    return base


# ---------------------------------------------------------------------------
# 6 Full HD (1920x1080) Store Screenshots
# ---------------------------------------------------------------------------

def draw_pro_badge(d: ImageDraw.ImageDraw, x: int, y: int, label: str = "PRO") -> None:
    f = get_font("bold", 16)
    bb = d.textbbox((0, 0), label, font=f)
    bw, bh = bb[2] - bb[0] + 20, bb[3] - bb[1] + 10
    d.rounded_rectangle((x, y, x + bw, y + bh), radius=bh // 2, fill=GOLD, outline=GOLD_SOFT, width=1)
    d.text((x + 10, y + 4), label, font=f, fill=OBSIDIAN_DEEP)


def shot_01_campfire_10foot_ui() -> Image.Image:
    w, h = 1920, 1080
    canvas = render_campfire_village((w, h), ox_frac=0.52, oy_frac=0.40, unit_scale=0.92)

    # Bottom gradient scrim for 10-foot UI legibility
    scrim = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    for y in range(int(h * 0.52), h):
        t = max(0.0, (y - h * 0.52) / (h * 0.48))
        sd.line((0, y, w, y), fill=(11, 13, 18, int(218 * t ** 1.2)))
    canvas.alpha_composite(scrim)

    # Top-left minimal brand mark
    d = ImageDraw.Draw(canvas)
    d.text((84, 58), "Cozy Voxel Worlds", font=get_font("semibold", 30), fill=IVORY)
    d.text((84, 98), "10-Foot TV Interface  •  Zero Ads  •  Offline Ready", font=get_font("regular", 18), fill=GOLD_SOFT)

    # Subtle status pill top-right
    draw_glass_card(canvas, (1580, 56, 1836, 108), radius=26, fill=(18, 21, 28, 175), outline=(224, 169, 88, 120))
    d = ImageDraw.Draw(canvas)
    d.ellipse((1606, 75, 1618, 87), fill=EMERALD)
    d.text((1630, 68), "OLED Safe  •  60 FPS", font=get_font("semibold", 18), fill=IVORY)

    # 4-card Quick Scenes strip
    cards = [
        ("Campfire Village", "Active • Twilight", (255, 174, 72), True, False),
        ("Floating Waterfall", "Sky Island • Dawn", (98, 198, 242), False, False),
        ("Night Rain Train", "Viaduct • Rain Loop", (118, 162, 232), False, True),
        ("Sakura Zen Garden", "Sunset • Petals", (246, 170, 196), False, True),
    ]
    cw, ch, gap = 414, 188, 28
    start_x = 84
    cy = 816
    for i, (title, sub, accent, active, is_pro) in enumerate(cards):
        x0 = start_x + i * (cw + gap)
        x1, y1 = x0 + cw, cy + ch
        outline = (224, 169, 88, 235) if active else (255, 255, 255, 42)
        draw_glass_card(canvas, (x0, cy, x1, y1), radius=22, fill=(18, 21, 28, 212), outline=outline, outline_width=3 if active else 2)
        d = ImageDraw.Draw(canvas)
        # Accent bar
        d.rounded_rectangle((x0 + 22, cy + 22, x0 + 96, cy + 30), radius=4, fill=accent)
        d.text((x0 + 22, cy + 48), title, font=get_font("bold", 26), fill=IVORY)
        d.text((x0 + 22, cy + 88), sub, font=get_font("regular", 19), fill=SLATE)
        if active:
            # Draw crisp vector play triangle
            tx, ty = x0 + 24, cy + 141
            d.polygon([(tx, ty), (tx, ty + 14), (tx + 12, ty + 7)], fill=GOLD_SOFT)
            d.text((x0 + 46, cy + 136), "Now Playing", font=get_font("semibold", 18), fill=GOLD_SOFT)
        elif is_pro:
            draw_pro_badge(d, x0 + 22, cy + 134, "PRO")
        else:
            d.text((x0 + 22, cy + 136), "Free Sanctuary", font=get_font("semibold", 18), fill=EMERALD)

    return canvas


def shot_02_floating_waterfall_clock() -> Image.Image:
    w, h = 1920, 1080
    canvas = render_floating_waterfall((w, h))

    # Minimal floating cozy clock widget (top-left glass)
    draw_glass_card(canvas, (88, 84, 466, 286), radius=28, fill=(18, 21, 28, 170), outline=(255, 255, 255, 48))
    d = ImageDraw.Draw(canvas)
    d.text((126, 108), "21:42", font=get_font("light", 104), fill=IVORY)
    d.text((130, 224), "Sunday  •  Evening Calm", font=get_font("regular", 21), fill=GOLD_SOFT)

    # Bottom-right subtle world caption pill
    draw_glass_card(canvas, (1320, 922, 1834, 1012), radius=22, fill=(18, 21, 28, 178), outline=(255, 255, 255, 42))
    d = ImageDraw.Draw(canvas)
    d.text((1352, 938), "Floating Waterfall Island", font=get_font("semibold", 24), fill=IVORY)
    d.text((1352, 972), "Procedural Sky Clouds & Ambient Stream", font=get_font("regular", 17), fill=SLATE)
    return canvas


def shot_03_night_rain_pro_mixer() -> Image.Image:
    w, h = 1920, 1080
    canvas = render_night_rain_train((w, h))

    # Left-top scene badge
    draw_glass_card(canvas, (84, 72, 520, 166), radius=22, fill=(18, 21, 28, 196), outline=(224, 169, 88, 150))
    d = ImageDraw.Draw(canvas)
    draw_pro_badge(d, 110, 102, "PRO")
    d.text((184, 91), "Night Rain Viaduct", font=get_font("bold", 26), fill=IVORY)
    d.text((184, 126), "Spatial Ambient Sound Mixer", font=get_font("regular", 17), fill=SLATE)

    # Right side Ambient Sound Mixer Panel
    px0, py0, px1, py1 = 1286, 170, 1836, 910
    draw_glass_card(canvas, (px0, py0, px1, py1), radius=28, fill=(18, 21, 28, 224), outline=(224, 169, 88, 125), outline_width=2)
    d = ImageDraw.Draw(canvas)
    d.text((px0 + 40, py0 + 38), "Ambient Mixer", font=get_font("bold", 32), fill=IVORY)
    draw_pro_badge(d, px1 - 112, py0 + 42, "PRO")
    d.text((px0 + 40, py0 + 84), "Blend procedural audio layers in real time", font=get_font("regular", 18), fill=SLATE)
    d.line((px0 + 40, py0 + 128, px1 - 40, py0 + 128), fill=(255, 255, 255, 28), width=1)

    channels = [
        ("Rain on Roof", 0.84, (120, 186, 242)),
        ("Train Rhythm", 0.62, GOLD),
        ("Distant Thunder", 0.28, (168, 152, 232)),
        ("Warm Fireplace", 0.45, (255, 164, 86)),
        ("Night Crickets", 0.34, EMERALD),
        ("Soft Wind Chimes", 0.52, (246, 176, 198)),
    ]
    bar_w = px1 - px0 - 80
    for i, (label, val, col) in enumerate(channels):
        yy = py0 + 162 + i * 86
        d.text((px0 + 40, yy), label, font=get_font("semibold", 22), fill=IVORY)
        pct = f"{int(val * 100)}%"
        pb = d.textbbox((0, 0), pct, font=get_font("mono", 20))
        d.text((px1 - 40 - (pb[2] - pb[0]), yy + 2), pct, font=get_font("mono", 20), fill=GOLD_SOFT)
        # Slider track
        ty = yy + 38
        d.rounded_rectangle((px0 + 40, ty, px0 + 40 + bar_w, ty + 14), radius=7, fill=(44, 52, 68))
        fill_w = max(14, int(bar_w * val))
        d.rounded_rectangle((px0 + 40, ty, px0 + 40 + fill_w, ty + 14), radius=7, fill=col)
        kx = px0 + 40 + fill_w
        d.ellipse((kx - 11, ty - 4, kx + 11, ty + 18), fill=IVORY, outline=col, width=3)

    return canvas


def shot_04_sakura_zen_sunset() -> Image.Image:
    w, h = 1920, 1080
    canvas = render_sakura_zen_garden((w, h))

    # Minimal floating sunset title card (bottom-left)
    draw_glass_card(canvas, (88, 866, 672, 1002), radius=24, fill=(18, 21, 28, 176), outline=(246, 176, 198, 110))
    d = ImageDraw.Draw(canvas)
    d.rounded_rectangle((120, 898, 128, 970), radius=4, fill=SAKURA_PINK)
    d.text((150, 894), "Sakura Zen Garden", font=get_font("bold", 34), fill=IVORY)
    d.text((150, 940), "Golden Sunset  •  Drifting Petals  •  Koi Pond", font=get_font("regular", 20), fill=GOLD_SOFT)
    return canvas


def shot_05_cyber_lofi_oled_drawer() -> Image.Image:
    w, h = 1920, 1080
    canvas = render_cyber_lofi_room((w, h))

    # Top-left caption
    draw_glass_card(canvas, (76, 66, 470, 152), radius=22, fill=(18, 21, 28, 188), outline=(118, 214, 234, 110))
    d = ImageDraw.Draw(canvas)
    d.text((108, 82), "Cyber-Lofi Rooftop", font=get_font("bold", 26), fill=IVORY)
    d.text((108, 116), "Display Protection & Sleep Mode", font=get_font("regular", 17), fill=CYAN_SOFT)

    # Slide-over Settings Drawer (right edge)
    dx0, dy0, dx1, dy1 = 1316, 44, 1876, 1036
    draw_glass_card(canvas, (dx0, dy0, dx1, dy1), radius=30, fill=(18, 21, 28, 232), outline=(255, 255, 255, 48), outline_width=2)
    d = ImageDraw.Draw(canvas)
    d.text((dx0 + 44, dy0 + 48), "Settings", font=get_font("bold", 36), fill=IVORY)
    d.text((dx0 + 44, dy0 + 96), "OLED Care  •  Timer  •  Atmosphere", font=get_font("regular", 19), fill=SLATE)
    d.line((dx0 + 44, dy0 + 144, dx1 - 44, dy0 + 144), fill=(255, 255, 255, 28), width=1)

    rows = [
        ("Sleep Timer", "60 min", True, "Auto dim & gentle fade"),
        ("OLED Pixel Orbit", "ON", True, "Subtle 2px shift every 3 min"),
        ("Auto Day / Night", "ON", True, "Syncs lighting to local clock"),
        ("Ambient Clock", "Shown", True, "Soft ivory 24-hour overlay"),
        ("Corner Dimmer", "18%", False, "Protects static screen edges"),
        ("Night Brightness", "72%", False, "Warm low-blue-light curve"),
    ]
    for i, (label, val, is_toggle, desc) in enumerate(rows):
        ry = dy0 + 182 + i * 116
        draw_glass_card(canvas, (dx0 + 36, ry, dx1 - 36, ry + 98), radius=18, fill=(28, 34, 46, 215), outline=(255, 255, 255, 26), blur_bg=False)
        d = ImageDraw.Draw(canvas)
        d.text((dx0 + 62, ry + 18), label, font=get_font("semibold", 23), fill=IVORY)
        d.text((dx0 + 62, ry + 54), desc, font=get_font("regular", 17), fill=SLATE)
        if is_toggle and val == "ON":
            sw_x, sw_y = dx1 - 134, ry + 32
            d.rounded_rectangle((sw_x, sw_y, sw_x + 74, sw_y + 36), radius=18, fill=EMERALD)
            d.ellipse((sw_x + 41, sw_y + 4, sw_x + 69, sw_y + 32), fill=IVORY)
        else:
            vb = d.textbbox((0, 0), val, font=get_font("bold", 22))
            vw = vb[2] - vb[0] + 28
            d.rounded_rectangle((dx1 - 60 - vw, ry + 26, dx1 - 60, ry + 70), radius=12, fill=GOLD + (44,), outline=GOLD + (175,), width=2)
            d.text((dx1 - 60 - vw + 14, ry + 34), val, font=get_font("bold", 22), fill=GOLD_SOFT)

    d.text((dx0 + 44, dy1 - 68), "Local only  •  Zero tracking  •  Zero ads", font=get_font("regular", 17), fill=SLATE)
    return canvas


def draw_qr_pattern(d: ImageDraw.ImageDraw, x: int, y: int, size: int, seed: int = 123) -> None:
    modules = 21
    cell = size / modules
    rng = random.Random(seed)
    d.rounded_rectangle((x - 14, y - 14, x + size + 14, y + size + 14), radius=18, fill=IVORY)

    def finder(mx: int, my: int) -> None:
        for r in range(7):
            for c in range(7):
                on = (r in (0, 6) or c in (0, 6)) or (2 <= r <= 4 and 2 <= c <= 4)
                if on:
                    d.rectangle((x + (mx + c) * cell, y + (my + r) * cell, x + (mx + c + 1) * cell, y + (my + r + 1) * cell), fill=OBSIDIAN_DEEP)

    finder(0, 0)
    finder(14, 0)
    finder(0, 14)

    for r in range(modules):
        for c in range(modules):
            if (r < 8 and c < 8) or (r < 8 and c >= 13) or (r >= 13 and c < 8):
                continue
            if rng.random() > 0.48:
                d.rectangle((x + c * cell, y + r * cell, x + (c + 1) * cell, y + (r + 1) * cell), fill=OBSIDIAN_DEEP)


def shot_06_wifi_qr_phone_remote() -> Image.Image:
    w, h = 1920, 1080
    canvas = render_campfire_village((w, h), ox_frac=0.38, oy_frac=0.50, unit_scale=0.90)

    # Slight dim for focus
    dim = Image.new("RGBA", (w, h), (11, 13, 18, 95))
    canvas.alpha_composite(dim)

    # Left QR pairing overlay card on TV
    draw_glass_card(canvas, (112, 224, 620, 868), radius=30, fill=(18, 21, 28, 228), outline=(224, 169, 88, 155), outline_width=2)
    d = ImageDraw.Draw(canvas)
    d.text((156, 266), "Wi-Fi Phone Remote", font=get_font("bold", 32), fill=IVORY)
    d.text((156, 312), "Scan on your home network", font=get_font("regular", 20), fill=SLATE)
    draw_qr_pattern(d, 226, 376, 280, seed=606)
    d.text((156, 694), "http://192.168.1.42:8088", font=get_font("mono", 22), fill=GOLD_SOFT)
    d.text((156, 738), "Local LAN only  •  No cloud account", font=get_font("regular", 18), fill=SLATE)
    d.rounded_rectangle((156, 786, 338, 828), radius=21, fill=EMERALD)
    d.ellipse((178, 801, 190, 813), fill=OBSIDIAN_DEEP)
    d.text((202, 795), "Connected", font=get_font("bold", 18), fill=OBSIDIAN_DEEP)

    # Stylized Smartphone Mockup on right
    px0, py0, px1, py1 = 1244, 114, 1692, 968
    # Drop shadow
    sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((px0 + 14, py0 + 20, px1 + 14, py1 + 20), radius=58, fill=(0, 0, 0, 140))
    canvas.alpha_composite(sh.filter(ImageFilter.GaussianBlur(radius=22)))

    d = ImageDraw.Draw(canvas)
    # Metal frame
    d.rounded_rectangle((px0, py0, px1, py1), radius=54, fill=(28, 32, 42), outline=GOLD + (180,), width=4)
    # Screen
    sx0, sy0, sx1, sy1 = px0 + 18, py0 + 18, px1 - 18, py1 - 18
    d.rounded_rectangle((sx0, sy0, sx1, sy1), radius=42, fill=OBSIDIAN)
    # Top speaker notch
    d.rounded_rectangle(((sx0 + sx1) // 2 - 58, sy0 + 14, (sx0 + sx1) // 2 + 58, sy0 + 30), radius=8, fill=(10, 12, 16))

    d.text((sx0 + 30, sy0 + 58), "Living Room TV", font=get_font("bold", 26), fill=IVORY)
    d.text((sx0 + 30, sy0 + 92), "Campfire Village • Live", font=get_font("regular", 17), fill=GOLD_SOFT)

    # World selector pills on phone
    worlds = [("Campfire", True), ("Waterfall", False), ("Rain Train", False), ("Sakura", False)]
    for i, (wn, active) in enumerate(worlds):
        bx = sx0 + 30 + (i % 2) * 182
        by = sy0 + 142 + (i // 2) * 62
        d.rounded_rectangle(
            (bx, by, bx + 170, by + 48),
            radius=14,
            fill=GOLD if active else (32, 38, 52),
            outline=GOLD_SOFT if active else (255, 255, 255, 28),
            width=2 if active else 1,
        )
        d.text((bx + 22, by + 12), wn, font=get_font("semibold", 19), fill=OBSIDIAN_DEEP if active else IVORY)

    # Sliders on phone
    phone_sliders = [
        ("Brightness", 0.78, GOLD_SOFT),
        ("Campfire Crackle", 0.85, (255, 164, 86)),
        ("Forest Rain", 0.44, (118, 186, 242)),
        ("Wind Chimes", 0.52, (246, 176, 198)),
    ]
    sw = sx1 - sx0 - 60
    for i, (sl, val, col) in enumerate(phone_sliders):
        yy = sy0 + 302 + i * 86
        d.text((sx0 + 30, yy), sl, font=get_font("semibold", 20), fill=IVORY)
        d.text((sx1 - 78, yy + 2), f"{int(val * 100)}%", font=get_font("mono", 18), fill=GOLD_SOFT)
        ty = yy + 36
        d.rounded_rectangle((sx0 + 30, ty, sx0 + 30 + sw, ty + 14), radius=7, fill=(44, 52, 68))
        fw = max(14, int(sw * val))
        d.rounded_rectangle((sx0 + 30, ty, sx0 + 30 + fw, ty + 14), radius=7, fill=col)
        d.ellipse((sx0 + 30 + fw - 10, ty - 4, sx0 + 30 + fw + 10, ty + 18), fill=IVORY)

    # Quick action buttons at bottom
    d.rounded_rectangle((sx0 + 30, sy1 - 118, sx0 + 194, sy1 - 56), radius=18, fill=(32, 38, 52), outline=(255, 255, 255, 36))
    d.text((sx0 + 62, sy1 - 99), "Sleep 60m", font=get_font("semibold", 19), fill=IVORY)
    d.rounded_rectangle((sx0 + 214, sy1 - 118, sx1 - 30, sy1 - 56), radius=18, fill=GOLD)
    d.text((sx0 + 248, sy1 - 99), "Mute All", font=get_font("bold", 19), fill=OBSIDIAN_DEEP)

    # Header caption top-left
    d.text((112, 82), "Zero-Install Phone Remote", font=get_font("bold", 42), fill=IVORY)
    d.text((112, 138), "Control worlds, lighting, sound mixer & sleep timer from any phone on Wi-Fi", font=get_font("regular", 22), fill=SLATE)
    return canvas


# ---------------------------------------------------------------------------
# Main Asset Pipeline
# ---------------------------------------------------------------------------

def save_rgb_png(img: Image.Image, path: Path, size: Optional[Tuple[int, int]] = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    out = img.convert("RGB")
    if size and out.size != size:
        out = out.resize(size, Image.Resampling.LANCZOS)
    out.save(path, format="PNG", optimize=True)


def save_rgba_png(img: Image.Image, path: Path, size: Optional[Tuple[int, int]] = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    out = img.convert("RGBA")
    if size and out.size != size:
        out = out.resize(size, Image.Resampling.LANCZOS)
    out.save(path, format="PNG", optimize=True)


def main() -> None:
    for d in (PUBLIC_DIR, ICONS_DIR, BANNERS_DIR, SHOTS_DIR):
        d.mkdir(parents=True, exist_ok=True)

    # 1. Master Icon + Web/PWA Icons + SVG
    master_rounded = render_app_icon(1024, rounded_bg=True, border=True)
    master_square = render_app_icon(1024, rounded_bg=False, border=False)

    save_rgba_png(master_rounded, PUBLIC_DIR / "icon-512.png", (512, 512))
    save_rgba_png(master_rounded, PUBLIC_DIR / "icon-192.png", (192, 192))
    write_icon_svg(PUBLIC_DIR / "icon.svg")

    # 2. Store Kit Icons
    save_rgb_png(master_square, ICONS_DIR / "icon-1024x1024.png", (1024, 1024))
    save_rgb_png(master_square, ICONS_DIR / "icon-512x512.png", (512, 512))
    save_rgba_png(master_rounded, ICONS_DIR / "tizen-icon-117x117.png", (117, 117))
    save_rgba_png(master_rounded, ICONS_DIR / "webos-icon-80x80.png", (80, 80))
    save_rgba_png(master_rounded, ICONS_DIR / "webos-large-icon-130x130.png", (130, 130))
    save_rgb_png(
        compose_banner((1280, 720), subtitle="Relaxing 3D Voxel Sanctuaries for TV", badge="FIRE TV"),
        ICONS_DIR / "firetv-icon-1280x720.png",
    )

    # 3. Banners & Splash Screens
    save_rgb_png(
        compose_banner((320, 180), subtitle="", badge=None),
        BANNERS_DIR / "android-tv-banner-320x180.png",
    )
    save_rgb_png(
        compose_banner((1024, 500), subtitle="Ambient 3D Voxel Worlds & Spatial Sound", badge="ZERO ADS"),
        BANNERS_DIR / "google-play-feature-1024x500.png",
    )
    save_rgb_png(
        compose_banner((1280, 720), subtitle="Ambient 3D Voxel Sanctuaries for Google TV", badge="ANDROID TV"),
        BANNERS_DIR / "google-play-tv-banner-1280x720.png",
    )
    save_rgb_png(
        compose_banner((1080, 720), subtitle="Cozy Voxel Sanctuaries & Screensaver", badge="ROKU FHD", center_layout=True),
        BANNERS_DIR / "roku-poster-fhd-1080x720.png",
    )
    save_rgb_png(
        compose_banner((540, 405), subtitle="Cozy Ambient TV Worlds", badge="ROKU HD", center_layout=True),
        BANNERS_DIR / "roku-poster-hd-540x405.png",
    )
    save_rgb_png(
        compose_banner((1920, 1080), subtitle="Cozy Voxel Sanctuaries  •  Zero Ads  •  OLED Safe", badge="LOADING SANCTUARY"),
        BANNERS_DIR / "roku-splash-fhd-1920x1080.png",
    )
    save_rgb_png(
        compose_banner((1920, 720), subtitle="Turn Your TV into a Peaceful Isometric Sanctuary", badge="APPLE TV"),
        BANNERS_DIR / "tvos-top-shelf-1920x720.png",
    )
    save_rgb_png(
        compose_banner((1280, 768), subtitle="Relaxing 3D Voxel Worlds", badge="TVOS", center_layout=True),
        BANNERS_DIR / "tvos-icon-1280x768.png",
    )

    # 4. 6 Full HD Screenshots (1920x1080 RGB PNG)
    screenshots = [
        ("01-cozy-campfire-village-10foot-ui-1920x1080.png", shot_01_campfire_10foot_ui),
        ("02-floating-waterfall-island-clock-1920x1080.png", shot_02_floating_waterfall_clock),
        ("03-night-rain-voxel-train-pro-mixer-1920x1080.png", shot_03_night_rain_pro_mixer),
        ("04-sakura-zen-garden-sunset-1920x1080.png", shot_04_sakura_zen_sunset),
        ("05-cyber-lofi-room-oled-sleep-drawer-1920x1080.png", shot_05_cyber_lofi_oled_drawer),
        ("06-wifi-qr-phone-remote-showcase-1920x1080.png", shot_06_wifi_qr_phone_remote),
    ]
    for filename, fn in screenshots:
        save_rgb_png(fn(), SHOTS_DIR / filename, (1920, 1080))

    print("Generated all Cozy Voxel Worlds TV v1.0.0 store assets successfully.")


if __name__ == "__main__":
    main()
