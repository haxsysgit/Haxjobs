"""Render one full turn of the Hax mascot, transparent and small, for the working spinner (run inside Blender).

  Called by render_spin.py; frames go to HAX_SPIN_FRAMES.
"""
import math
import os
from pathlib import Path

import bpy

FRAMES = Path(os.environ["HAX_SPIN_FRAMES"])
COUNT = int(os.environ.get("HAX_SPIN_COUNT", "24"))

scene = bpy.context.scene
scene.render.resolution_x = scene.render.resolution_y = 192
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
try:
    scene.eevee.taa_render_samples = 16
except Exception:
    pass

root = bpy.data.objects["HaxMascot"]
root.rotation_mode = "XYZ"
start = root.rotation_euler.z
for i in range(COUNT):
    root.rotation_euler.z = start + 2 * math.pi * i / COUNT
    scene.render.filepath = str(FRAMES / f"{i:02d}.png")
    bpy.ops.render.render(write_still=True)
