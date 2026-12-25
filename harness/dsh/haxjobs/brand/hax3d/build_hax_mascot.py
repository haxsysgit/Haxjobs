"""Build the Hax mascot in Blender, export the GLB used by the app, and render a preview.

Run from the repository root:
  blender --background --python harness/dsh/haxjobs/brand/hax3d/build_hax_mascot.py

Blender space: X right, Y back, Z up (the face looks down -Y). The glTF exporter turns that into the web's
X right, Y up, Z front. Every movable runtime part keeps its own object origin and name.
"""
import math
import os
from math import cos, radians, sin

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
BRAND = os.path.dirname(HERE)
RENDER = os.path.join(HERE, "render")
os.makedirs(RENDER, exist_ok=True)


def srgb(hex_colour):
    """Hex in sRGB to the linear RGBA Blender shader inputs expect."""
    h = hex_colour.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.lights, bpy.data.cameras, bpy.data.materials):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def make_material(name, base, *, metallic=0.0, roughness=0.35, coat=0.0, coat_rough=0.05,
                  emission=None, emission_strength=0.0, specular=0.5):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = srgb(base)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Specular IOR Level"].default_value = specular
    bsdf.inputs["Coat Weight"].default_value = coat
    bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if emission:
        bsdf.inputs["Emission Color"].default_value = srgb(emission)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    else:
        bsdf.inputs["Emission Strength"].default_value = 0.0
    mat.diffuse_color = srgb(base)
    return mat


def rounded_rect_outline(width, height, radius, steps=14):
    radius = min(radius, width / 2, height / 2)
    pts = []
    corners = [
        (width / 2 - radius, height / 2 - radius, 0, 90),
        (-width / 2 + radius, height / 2 - radius, 90, 180),
        (-width / 2 + radius, -height / 2 + radius, 180, 270),
        (width / 2 - radius, -height / 2 + radius, 270, 360),
    ]
    for cx, cz, a0, a1 in corners:
        for i in range(steps):
            a = radians(a0 + (a1 - a0) * i / steps)
            pts.append((cx + radius * cos(a), cz + radius * sin(a)))
    return pts


def add_weighted_normals(obj):
    mod = obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    mod.keep_sharp = True
    mod.weight = 50


def apply_modifiers(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.select_set(False)


def rounded_prism(name, width, height, radius, depth, location, material, root,
                  *, bevel=0.035, bevel_segments=4, steps=16):
    """A rounded rectangle in X/Z with depth along Y; front face is -Y."""
    outline = rounded_rect_outline(width, height, radius, steps)
    n = len(outline)
    verts = [(x, -depth / 2, z) for x, z in outline] + [(x, depth / 2, z) for x, z in outline]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))]
    for i in range(n):
        j = (i + 1) % n
        faces.append([i, i + n, j + n, j])
    mesh = bpy.data.meshes.new(name + "Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.parent = root
    mesh.materials.append(material)
    for poly in mesh.polygons:
        poly.use_smooth = True
    if bevel > 0:
        mod = obj.modifiers.new("Soft edges", "BEVEL")
        mod.width = bevel
        mod.segments = bevel_segments
        mod.limit_method = "ANGLE"
        mod.angle_limit = radians(40)
        mod.harden_normals = True
        add_weighted_normals(obj)
        apply_modifiers(obj)
    return obj


def add_sphere(name, radius, location, material, root, *, segments=48, rings=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=radius, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.data.name = name + "Mesh"
    obj.data.materials.append(material)
    obj.parent = root
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def point_at(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_area_light(name, location, target, energy, colour, size):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.color = srgb(colour)[:3]
    data.shape = "DISK"
    data.size = size
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    point_at(obj, target)
    return obj


def add_rect_light(name, location, target, energy, colour, size, size_y):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.color = srgb(colour)[:3]
    data.shape = "RECTANGLE"
    data.size = size
    data.size_y = size_y
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    point_at(obj, target)
    return obj


clear_scene()
scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE"

# ---- Materials ---------------------------------------------------------------------------------------------------
# The summit Hax is one obsidian cube, not a panel in a case: matte-satin black, one blue visor with a glow that
# falls onto the face, a white eye and three small grey dots. The look comes from the summit film's Hax cube.
obsidian = make_material("HaxObsidian", "#080A0D", metallic=0.14, roughness=0.40, coat=0.24, coat_rough=0.15)
visor = make_material("HaxVisor", "#0B6CAE", metallic=0.0, roughness=0.34, coat=0.15, coat_rough=0.12,
                      emission="#168FE0", emission_strength=0.30, specular=0.3)
eye = make_material("HaxEye", "#FFFFFF", metallic=0.0, roughness=0.07, coat=0.5, coat_rough=0.04,
                    emission="#F2FBFF", emission_strength=1.45)
dot = make_material("HaxDot", "#2E3136", metallic=0.1, roughness=0.35, coat=0.15)

# ---- Geometry ----------------------------------------------------------------------------------------------------
root = bpy.data.objects.new("HaxMascot", None)
bpy.context.collection.objects.link(root)
root.empty_display_type = "PLAIN_AXES"
root.empty_display_size = 0.4

# One rounded black cube. Its front face is -Y in Blender, which is +Z in the exported GLB.
body_w, body_h, body_d = 2.0, 2.0, 1.65
body = rounded_prism("HaxBody", body_w, body_h, 0.30, body_d, (0, 0, 0), obsidian, root,
                     bevel=0.10, bevel_segments=6, steps=20)
front_y = -body_d / 2

# The blue visor and its eye. The bar stands proud of the face so the eye and the glow have real depth.
visor_x, visor_z = 0.0, 0.18
rounded_prism("HaxVisor", 1.24, 0.31, 0.155, 0.11, (visor_x, front_y - 0.045, visor_z), visor, root,
              bevel=0.045, bevel_segments=5)
add_sphere("HaxEye", 0.125, (visor_x - 0.40, front_y - 0.125, visor_z), eye, root)

# Three quiet status dots under the visor.
dot_z = -0.31
for label, dx in (("A", -0.31), ("B", 0.0), ("C", 0.31)):
    add_sphere("HaxDot" + label, 0.08, (dx, front_y - 0.018, dot_z), dot, root, segments=32, rings=16)

# ---- Camera and lights for the preview render --------------------------------------------------------------------
cam_data = bpy.data.cameras.new("HaxPreviewCamera")
cam_data.lens = 100
cam_data.sensor_width = 36
cam = bpy.data.objects.new("HaxPreviewCamera", cam_data)
bpy.context.collection.objects.link(cam)
cam.location = (2.65, -8.9, 2.85)
point_at(cam, (0.0, 0.0, 0.0))
scene.camera = cam

add_area_light("HaxKey", (-3.6, -5.6, 5.2), (0, 0, 0), 520, "#FFF3E2", 4.8)
add_area_light("HaxTopRim", (0.6, -0.8, 5.8), (0, 0, 0), 340, "#E8F4FF", 3.6)
add_area_light("HaxBlueRim", (4.8, -1.8, 1.4), (0, 0, 0), 300, "#1C9CE5", 3.0)
add_area_light("HaxFill", (-0.5, -5.8, -3.0), (0, 0, 0), 80, "#DCEBFF", 5.0)
# The visor's own blue light, falling on the matte face just as it does in the summit reference. It is a render
# light only (never exported); the app adds the same pool with a Three.js light at the visor.
add_rect_light("HaxVisorSpill", (0.0, -1.75, visor_z), (0.0, front_y, visor_z), 18, "#1C9CE5", 1.7, 0.6)

world = bpy.data.worlds.new("HaxWorld")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = srgb("#05080C")
world.node_tree.nodes["Background"].inputs[1].default_value = 0.28
scene.world = world

scene.render.resolution_x = 1024
scene.render.resolution_y = 1024
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.filepath = os.path.join(RENDER, "hax-hero-raw.png")
try:
    scene.eevee.taa_render_samples = 64
except Exception:
    pass
try:
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
except Exception:
    pass
try:
    scene.view_settings.exposure = -0.25
except Exception:
    pass

# ---- Save and export ---------------------------------------------------------------------------------------------
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "hax-mascot.blend"))

bpy.ops.object.select_all(action="DESELECT")
for obj in [root] + list(root.children):
    obj.select_set(True)
bpy.context.view_layer.objects.active = root
bpy.ops.export_scene.gltf(
    filepath=os.path.join(BRAND, "hax-mascot.glb"),
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_animations=False,
    export_yup=True,
    export_cameras=False,
    export_lights=False,
    export_materials="EXPORT",
)

bpy.ops.render.render(write_still=True)
print("Hax mascot built:", os.path.join(BRAND, "hax-mascot.glb"))
print("Preview rendered:", scene.render.filepath)
