"""Build River Trading Pier Lv.1 & Lv.2 + thumbnails for Village Survival.

Run with:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python art/blender/build_pier.py
"""
import os
import bpy
from mathutils import Vector

ROOT = r"D:\developer\game\village-survival"
exec(open(os.path.join(ROOT, "art", "blender", "common.py"), encoding="utf-8").read())

OUT_MODELS = os.path.join(ROOT, "public", "models", "buildings")
OUT_THUMBS = os.path.join(ROOT, "public", "images", "buildings")


def export_pier(asset, filename):
    col, root = asset
    os.makedirs(OUT_MODELS, exist_ok=True)
    path = os.path.join(OUT_MODELS, filename)
    objs = [o for o in col.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in objs:
        if not (o.data.materials and o.data.materials[0].name.startswith("LanternGlow")):
            paint_ao_gradient(o.data, dark_bottom=0.76, bright_top=1.10, noise=0.02)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_animations=False,
        export_attributes=True,
    )
    print(f"[PASS] buildings/{filename}: {max(1, os.path.getsize(path)//1024)} KB")
    return path


def render_thumb(glb_path, png_path):
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=glb_path)
    bpy.context.view_layer.update()
    points = [o.matrix_world @ Vector(c) for o in bpy.context.scene.objects
              if o.type == "MESH" for c in o.bound_box]
    centre = Vector([(min(p[i] for p in points) + max(p[i] for p in points)) / 2 for i in range(3)])

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    direction = Vector((0.75, -1.0, 0.72)).normalized()
    cam.location = centre + direction * 12
    cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    inverse = cam.matrix_world.inverted()
    local = [inverse @ p for p in points]
    cam_data.ortho_scale = 1.12 * max(max(p[i] for p in local) - min(p[i] for p in local) for i in (0, 1))
    bpy.context.scene.camera = cam

    for name, energy, rot in (("Key", 3.2, (0.8, 0.3, 0.5)), ("Fill", 1.4, (1.1, -0.6, -0.9))):
        light = bpy.data.lights.new(name, "SUN")
        light.energy = energy
        lamp = bpy.data.objects.new(name, light)
        bpy.context.scene.collection.objects.link(lamp)
        lamp.rotation_euler = rot

    scene = bpy.context.scene
    scene.render.resolution_x = scene.render.resolution_y = 192
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    os.makedirs(os.path.dirname(png_path), exist_ok=True)
    scene.render.filepath = png_path
    bpy.ops.render.render(write_still=True)
    print(f"[PASS] thumb: {os.path.basename(png_path)}")


# =============================================================================
# 1. pier_lv1.glb — Lao Wooden River Trading Pier (2x2 footprint, jetty extends toward river)
# =============================================================================
clear_scene()
a = new_asset("PierLv1")
m_plank = mat("WoodPlank", "9c6739", rough=0.88)
m_plank_alt = mat("WoodPlankAlt", "87562d", rough=0.90)
m_post = mat("Timber", "timber", rough=0.92)
m_crate = mat("TradeCrate", "ad773f", rough=0.88)
m_bamboo = mat("RoofThatch", "thatch", rough=0.88)
m_rope = mat("Rope", "c8b282", rough=0.92)
m_lantern = mat_emissive("LanternGlow", "ffbe55", strength=1.8, rough=0.35)
m_iron = mat_metal("LanternIron", "3a3d42", metal=0.75, rough=0.4)

# Raised timber deck (2x2) + extended jetty gangway toward -Y (+Z in game)
for i in range(9):
    py = 0.85 - i * 0.38
    w = 1.85 if i < 5 else 1.45
    box(a, f"Plank{i}", (w, 0.32, 0.10), (0, py, 0.22), m_plank if i % 2 == 0 else m_plank_alt, bevel=0.012)

# Support pilings
for px in (-0.82, 0.82):
    for py in (0.80, -0.30, -1.35):
        box(a, f"Post_{px}_{py}", (0.14, 0.14, 1.45), (px if py > -1.0 else px * 0.78, py, -0.15), m_post, bevel=0.01)

# Rope rail & mooring bollards
box(a, "BollardL", (0.16, 0.16, 0.55), (-0.64, -2.15, 0.40), m_post, bevel=0.01)
box(a, "BollardR", (0.16, 0.16, 0.55), (0.64, -2.15, 0.40), m_post, bevel=0.01)
cylinder(a, "RopeRail", (-0.82, 0.80, 0.58), (-0.64, -2.15, 0.56), 0.028, m_rope, segments=5)

# Lantern post at front corner
cylinder(a, "LanternPole", (0.64, -2.15, 0.55), (0.64, -2.15, 1.95), 0.055, m_post, segments=5)
cylinder(a, "LanternArm", (0.64, -2.15, 1.84), (0.28, -2.15, 1.84), 0.035, m_post, segments=5)
box(a, "LanternCap", (0.24, 0.24, 0.06), (0.30, -2.15, 1.76), m_iron, bevel=0.008)
box(a, "LanternCore", (0.16, 0.16, 0.22), (0.30, -2.15, 1.62), m_lantern, bevel=0.008)

# Stacked trade goods & woven basket
box(a, "Crate1", (0.48, 0.48, 0.42), (-0.42, 0.35, 0.48), m_crate, rot=(0, 0, 0.15), bevel=0.015)
box(a, "Crate2", (0.38, 0.38, 0.34), (0.36, 0.42, 0.44), m_crate, rot=(0, 0, -0.2), bevel=0.012)
cylinder(a, "Basket", (-0.42, 0.35, 0.69), (-0.42, 0.35, 0.96), 0.16, m_bamboo, segments=7, top_radius=0.20)

glb1 = export_pier(a, "pier_lv1.glb")
render_thumb(glb1, os.path.join(OUT_THUMBS, "pier_1.png"))


# =============================================================================
# 2. pier_lv2.glb — Upgraded Stone-Foundation River Trading Dock + Market Canopy
# =============================================================================
clear_scene()
a = new_asset("PierLv2")
m_stone = mat("Stone", "stone", rough=0.90)
m_plank = mat("WoodPlank", "9c6739", rough=0.88)
m_post = mat("Timber", "timber", rough=0.92)
m_roof = mat("Roof", "tile_red", rough=0.86)
m_crate = mat("TradeCrate", "ad773f", rough=0.88)
m_cloth = mat("Banner", "f59e0b", rough=0.85)
m_lantern = mat_emissive("LanternGlow", "ffbe55", strength=1.8, rough=0.35)
m_iron = mat_metal("LanternIron", "3a3d42", metal=0.75, rough=0.4)

# Solid stone quay foundation + timber jetty extension
box(a, "StoneQuay", (1.92, 1.45, 0.56), (0, 0.24, 0.04), m_stone, bevel=0.02)
for i in range(6):
    py = -0.58 - i * 0.34
    box(a, f"JettyPlank{i}", (1.58, 0.30, 0.10), (0, py, 0.26), m_plank, bevel=0.012)

# Roofed Lao riverside market pavilion on the stone quay
for px in (-0.76, 0.76):
    for py in (0.78, -0.28):
        box(a, f"Pillar_{px}_{py}", (0.14, 0.14, 1.38), (px, py, 0.96), m_post, bevel=0.01)

box(a, "RoofL", (1.88, 0.92, 0.10), (0, 0.58, 1.76), m_roof, rot=(0.42, 0, 0), bevel=0.015)
box(a, "RoofR", (1.88, 0.92, 0.10), (0, -0.08, 1.76), m_roof, rot=(-0.42, 0, 0), bevel=0.015)
box(a, "Ridge", (1.94, 0.14, 0.12), (0, 0.25, 1.98), m_post, bevel=0.01)

# Trade counter & crates
box(a, "Counter", (1.28, 0.42, 0.48), (0, 0.32, 0.56), m_plank, bevel=0.012)
box(a, "CrateA", (0.42, 0.42, 0.38), (-0.52, -0.68, 0.50), m_crate, rot=(0, 0, 0.2), bevel=0.012)
box(a, "CrateB", (0.36, 0.36, 0.32), (0.48, -0.74, 0.46), m_crate, rot=(0, 0, -0.15), bevel=0.012)

# Dual docking lanterns & golden trade pennant
for sx in (-0.70, 0.70):
    cylinder(a, f"LampPost_{sx}", (sx, -2.28, -0.55), (sx, -2.28, 1.72), 0.06, m_post, segments=6)
    box(a, f"LampCore_{sx}", (0.16, 0.16, 0.20), (sx, -2.28, 1.82), m_lantern, bevel=0.008)
    box(a, f"LampCap_{sx}", (0.22, 0.22, 0.06), (sx, -2.28, 1.95), m_iron, bevel=0.008)

box(a, "TradeFlag", (0.48, 0.04, 0.34), (0.0, -0.28, 1.54), m_cloth, bevel=0.006)

glb2 = export_pier(a, "pier_lv2.glb")
render_thumb(glb2, os.path.join(OUT_THUMBS, "pier_2.png"))
print("=== Pier Export & Thumbnails Complete ===")
