"""Render a six-second transparent Hax loop from the Blender source (run inside Blender).

  blender --background harness/dsh/haxjobs/brand/hax3d/hax-mascot.blend \
    --python harness/dsh/haxjobs/brand/hax3d/animate_loop.py

The frames go to HAX_LOOP_FRAMES (default: a temp folder). The visible loop is assembled by render_loop.py.
"""
import math
import os
from pathlib import Path

import bpy

FRAMES = Path(os.environ.get("HAX_LOOP_FRAMES", "/tmp/hax-loop-frames"))
FRAMES.mkdir(parents=True, exist_ok=True)
COUNT = 96
FPS = 16

scene = bpy.context.scene
scene.render.resolution_x = 512
scene.render.resolution_y = 512
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
try:
    scene.eevee.taa_render_samples = 32
except Exception:
    pass

root = bpy.data.objects["HaxMascot"]
eye = bpy.data.objects["HaxEye"]
dots = [bpy.data.objects["HaxDot" + label] for label in ("A", "B", "C")]
visor_material = bpy.data.materials["HaxVisor"]
visor_bsdf = visor_material.node_tree.nodes.get("Principled BSDF")


dot_bsdfs = []
for index, dot in enumerate(dots):
    dot.data = dot.data.copy()
    dot.data.materials.clear()
    dot.data.materials.append(bpy.data.materials.new("HaxDotPulse" + str(index)))
    dot.data.materials[0].use_nodes = True
    dot_bsdf = dot.data.materials[0].node_tree.nodes.get("Principled BSDF")
    dot_bsdf.inputs["Base Color"].default_value = (0.043, 0.048, 0.055, 1)
    dot_bsdf.inputs["Metallic"].default_value = 0.1
    dot_bsdf.inputs["Roughness"].default_value = 0.34
    dot_bsdf.inputs["Emission Color"].default_value = (0.012, 0.29, 0.72, 1)
    dot_bsdf.inputs["Emission Strength"].default_value = 0.05
    dot_bsdfs.append(dot_bsdf)


def blink(t, centre, half=0.075):
    distance = abs(t - centre)
    if distance >= half:
        return 1.0
    return 1.0 - 0.86 * math.sin(math.pi * (1.0 - distance / half))


for frame in range(1, COUNT + 1):
    t = (frame - 1) / COUNT
    turn = 2 * math.pi * t

    # Float, a slow look left and right, and a little pitch. The range closes seamlessly at the loop point.
    root.location.z = 0.035 * math.sin(turn) + 0.010 * math.sin(2 * turn)
    root.rotation_euler = (0.022 * math.sin(2 * turn + 0.55), 0.0, 0.055 * math.sin(turn))

    # The eye sweeps across the visor once per loop and blinks twice.
    eye.location.x = -0.05 - 0.33 * math.cos(turn)
    shut = min(blink(t, 0.30), blink(t, 0.79))
    eye.scale = (1.0 + 0.12 * (1.0 - shut), 1.0, shut)

    # Quiet status dots, with a slow chase that repeats twice in six seconds.
    for index, dot in enumerate(dots):
        wave = max(0.0, math.sin(2 * turn - index * 1.0)) ** 5
        dot_bsdfs[index].inputs["Emission Strength"].default_value = 0.05 + 0.85 * wave
        dot.scale = (1.0 + 0.10 * wave,) * 3

    visor_bsdf.inputs["Emission Strength"].default_value = 0.30 + 0.025 * math.sin(2 * turn + 0.3)

    scene.frame_set(frame)
    scene.render.filepath = str(FRAMES / f"frame-{frame:04d}.png")
    bpy.ops.render.render(write_still=True)

print(f"rendered {COUNT} frames at {FPS} fps to {FRAMES}")
