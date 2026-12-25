"""Assemble the six-second Hax loop: Blender frames, bloom, then MP4 and GIF.

  python3 harness/dsh/haxjobs/brand/hax3d/render_loop.py

Needs Blender on PATH, ffmpeg, Pillow and numpy. Temporary frames are removed afterwards.
"""
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
RENDER = HERE / "render"
RENDER.mkdir(exist_ok=True)
COUNT = 96
FPS = 16
SIZE = 512


def mix(a, b, t):
    t = t[..., None]
    return np.array(a, dtype=np.float32) * (1 - t) + np.array(b, dtype=np.float32) * t


def background():
    y, x = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)
    distance = np.sqrt((x - 260) ** 2 + (y - 240) ** 2) / (SIZE / 1024)
    bg = mix([14, 25, 33], [8, 10, 13], np.clip(distance / 760, 0, 1))
    bg = np.clip(bg + np.exp(-(distance / 350) ** 2)[..., None] * np.array([7, 42, 66], dtype=np.float32), 0, 255)
    shadow = np.exp(-(((x - 250) / 155) ** 2 + ((y - 425) / 35) ** 2))[..., None]
    return np.uint8(np.clip(bg * (1 - 0.5 * shadow), 0, 255))


def compose(raw_path, clean_background):
    base = Image.fromarray(clean_background.copy(), "RGB").convert("RGBA")
    base.alpha_composite(Image.open(raw_path).convert("RGBA"))
    pixels = np.array(base.convert("RGB")).astype(np.float32)
    blue_excess = np.clip((pixels[..., 2] - pixels[..., 0] * 0.82) / 120, 0, 1)
    white = np.clip((pixels.min(axis=2) - 200) / 45, 0, 1) * (pixels[..., 2] >= pixels[..., 0])
    mask = np.maximum(blue_excess, white)[..., None]
    bright = Image.fromarray(np.uint8(np.clip(pixels * mask, 0, 255)), "RGB")
    bloom = np.array(bright.filter(ImageFilter.GaussianBlur(7))).astype(np.float32)
    halo = np.array(bright.filter(ImageFilter.GaussianBlur(24))).astype(np.float32)
    tint = np.array([0.5, 0.82, 1.0], dtype=np.float32)
    return Image.fromarray(np.uint8(np.clip(pixels + (0.32 * bloom + 0.55 * halo) * tint, 0, 255)), "RGB")


def run(command):
    subprocess.run(command, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)


def main():
    frames = Path(tempfile.mkdtemp(prefix="hax-loop-"))
    shown = Path(tempfile.mkdtemp(prefix="hax-loop-shown-"))
    try:
        env = dict(os.environ, HAX_LOOP_FRAMES=str(frames))
        subprocess.run(
            ["blender", "--background", str(HERE / "hax-mascot.blend"), "--python", str(HERE / "animate_loop.py")],
            check=True, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT,
        )
        clean = background()
        for frame in range(1, COUNT + 1):
            compose(frames / f"frame-{frame:04d}.png", clean).save(shown / f"frame-{frame:04d}.png")

        mp4 = RENDER / "hax-mascot-loop.mp4"
        run(["ffmpeg", "-y", "-framerate", str(FPS), "-i", str(shown / "frame-%04d.png"),
             "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-movflags", "+faststart", str(mp4)])

        webm = RENDER / "hax-mascot-loop.webm"
        run(["ffmpeg", "-y", "-framerate", str(FPS), "-i", str(shown / "frame-%04d.png"),
             "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "30", "-pix_fmt", "yuv420p", str(webm)])

        gif = RENDER / "hax-mascot-loop.gif"
        filters = "fps=16,scale=440:440:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle"
        run(["ffmpeg", "-y", "-framerate", str(FPS), "-i", str(shown / "frame-%04d.png"),
             "-filter_complex", filters, "-loop", "0", str(gif)])
        print("wrote", mp4, webm, gif)
    finally:
        shutil.rmtree(frames, ignore_errors=True)
        shutil.rmtree(shown, ignore_errors=True)


if __name__ == "__main__":
    main()
