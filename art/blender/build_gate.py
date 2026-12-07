"""Build Wooden Gate (Lv.1) & Stone Fortified Gate (Lv.2) + thumbnails for Village Survival.

Run with:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python art/blender/build_gate.py
"""
import os
import bpy
from mathutils import Vector

ROOT = r"D:\developer\game\village-survival"
exec(open(os.path.join(ROOT, "art", "blender", "common.py"), encoding="utf-8").read())

OUT_MODELS = os.path.join(ROOT, "public", "models", "buildings")
OUT_THUMBS = os.path.join(ROOT, "public", "images", "buildings")


def export_gate(asset, filename):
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
# 1. gate_lv1.glb — Wooden Palisade Gate (1x1, arch open for villagers)
# =============================================================================
clear_scene()
a = new_asset("GateLv1")
m_post = mat("Timber", "timber", rough=0.90)
m_wood = mat("Wood", "wood_wall", rough=0.88)
m_door = mat("DoorWood", "wood", rough=0.86)
m_iron = mat_metal("IronBand", "3a3e45", metal=0.78, rough=0.35)
m_roof = mat("RoofThatch", "thatch", rough=0.90)

# Two sturdy side posts matching wall edges (-0.42, +0.42 on X)
box(a, "PostL", (0.20, 0.22, 1.55), (-0.40, 0, 0.775), m_post, bevel=0.015)
box(a, "PostR", (0.20, 0.22, 1.55), (0.40, 0, 0.775), m_post, bevel=0.015)
# Top lintel beam & small protective roof cap
box(a, "Lintel", (1.06, 0.24, 0.16), (0, 0, 1.48), m_post, bevel=0.015)
box(a, "RoofL", (1.12, 0.34, 0.08), (0, -0.10, 1.64), m_roof, rot=(0.35, 0, 0), bevel=0.012)
box(a, "RoofR", (1.12, 0.34, 0.08), (0, 0.10, 1.64), m_roof, rot=(-0.35, 0, 0), bevel=0.012)
# Partially ajar double wooden gate leaves (angled open slightly so it reads as a passable gate!)
box(a, "DoorL", (0.30, 0.06, 1.10), (-0.20, -0.14, 0.56), m_door, rot=(0, 0, 0.65), bevel=0.01)
box(a, "DoorR", (0.30, 0.06, 1.10), (0.20, -0.14, 0.56), m_door, rot=(0, 0, -0.65), bevel=0.01)
# Iron hinge straps
box(a, "HingeL", (0.26, 0.08, 0.06), (-0.20, -0.14, 0.84), m_iron, rot=(0, 0, 0.65), bevel=0.005)
box(a, "HingeR", (0.26, 0.08, 0.06), (0.20, -0.14, 0.84), m_iron, rot=(0, 0, -0.65), bevel=0.005)

glb1 = export_gate(a, "gate_lv1.glb")
render_thumb(glb1, os.path.join(OUT_THUMBS, "gate_1.png"))


# =============================================================================
# 2. gate_lv2.glb — Stone & Iron Fortified Gatehouse Arch
# =============================================================================
clear_scene()
a = new_asset("GateLv2")
m_stone = mat("Stone", "stone", rough=0.90)
m_stone_dark = mat("StoneDark", "stone_dark", rough=0.92)
m_iron = mat_metal("IronGate", "3a3e45", metal=0.80, rough=0.34)
m_lantern = mat_emissive("LanternGlow", "ffbe55", strength=1.6, rough=0.35)

# Stone gate pillars
box(a, "PillarL", (0.24, 0.32, 1.65), (-0.38, 0, 0.825), m_stone, bevel=0.016)
box(a, "PillarR", (0.24, 0.32, 1.65), (0.38, 0, 0.825), m_stone, bevel=0.016)
# Base plinths
box(a, "PlinthL", (0.28, 0.36, 0.24), (-0.38, 0, 0.12), m_stone_dark, bevel=0.014)
box(a, "PlinthR", (0.28, 0.36, 0.24), (0.38, 0, 0.12), m_stone_dark, bevel=0.014)
# Battlement arch lintel & crenellations
box(a, "ArchTop", (1.04, 0.34, 0.28), (0, 0, 1.56), m_stone, bevel=0.016)
for cx in (-0.38, 0.0, 0.38):
    box(a, f"Merlon_{cx}", (0.22, 0.34, 0.18), (cx, 0, 1.79), m_stone_dark, bevel=0.012)
# Raised iron portcullis bars near top of arch
for bx in (-0.20, -0.07, 0.07, 0.20):
    box(a, f"Bar_{bx}", (0.035, 0.035, 0.42), (bx, 0, 1.24), m_iron, bevel=0.005)
box(a, "CrossBar", (0.52, 0.045, 0.045), (0, 0, 1.12), m_iron, bevel=0.005)
# Warm gate lantern hanging on right pillar
box(a, "GateLantern", (0.12, 0.12, 0.16), (0.22, -0.18, 1.28), m_lantern, bevel=0.008)

glb2 = export_gate(a, "gate_lv2.glb")
render_thumb(glb2, os.path.join(OUT_THUMBS, "gate_2.png"))
print("=== Gate Export & Thumbnails Complete ===")
