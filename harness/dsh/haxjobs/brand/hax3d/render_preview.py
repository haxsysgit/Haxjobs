"""Composite the transparent Blender render into the dark Hax preview used in the mascot notes.

Run after build_hax_mascot.py:
  python3 harness/dsh/haxjobs/brand/hax3d/render_preview.py

Needs Pillow and numpy. The GLB and the app never depend on this file.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
RAW = HERE / "render" / "hax-hero-raw.png"
OUT = HERE / "render" / "hax-hero-preview.png"

size = 1024
y, x = np.mgrid[0:size, 0:size].astype(np.float32)


def mix(a, b, t):
    t = t[..., None]
    return np.array(a, dtype=np.float32) * (1 - t) + np.array(b, dtype=np.float32) * t


# A warm night-desk gradient behind the cube, with a low blue light pool and an implied contact shadow.
distance = np.sqrt((x - 520) ** 2 + (y - 480) ** 2)
background = mix([14, 25, 33], [8, 10, 13], np.clip(distance / 760, 0, 1))
background = np.clip(background + np.exp(-(distance / 350) ** 2)[..., None] * np.array([7, 42, 66], dtype=np.float32), 0, 255)
shadow = np.exp(-(((x - 500) / 310) ** 2 + ((y - 850) / 70) ** 2))[..., None]
background *= 1 - 0.5 * shadow

base = Image.fromarray(np.uint8(np.clip(background, 0, 255)), "RGB").convert("RGBA")
base.alpha_composite(Image.open(RAW).convert("RGBA"))
pixels = np.array(base.convert("RGB")).astype(np.float32)

# Blue bloom from the visor and white bloom from the eye, kept blue rather than white.
blue_excess = np.clip((pixels[..., 2] - pixels[..., 0] * 0.82) / 120, 0, 1)
white = np.clip((pixels.min(axis=2) - 200) / 45, 0, 1) * (pixels[..., 2] >= pixels[..., 0])
mask = np.maximum(blue_excess, white)[..., None]
bright = Image.fromarray(np.uint8(np.clip(pixels * mask, 0, 255)), "RGB")
bloom = np.array(bright.filter(ImageFilter.GaussianBlur(14))).astype(np.float32)
halo = np.array(bright.filter(ImageFilter.GaussianBlur(48))).astype(np.float32)
tint = np.array([0.5, 0.82, 1.0], dtype=np.float32)
finished = np.clip(pixels + (0.32 * bloom + 0.55 * halo) * tint, 0, 255).astype(np.uint8)
Image.fromarray(finished, "RGB").save(OUT)
print("wrote", OUT)
