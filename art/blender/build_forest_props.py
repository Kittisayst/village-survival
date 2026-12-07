"""Build Stylized Forest Atmosphere Props for Village Survival.

Generates 4 game-ready GLB models in public/models/nature/:
  1. dead_tree.glb   - Weathered gnarled dead tree with bare forked branches & mossy roots
  2. fallen_log.glb  - Mossy fallen forest log with branch stub & tiny orange mushrooms
  3. tree_stump.glb  - Cut weathered tree stump with pale wood ring & flared roots
  4. forest_fern.glb - Lush low-poly radiating forest fern clump

Run with:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python art/blender/build_forest_props.py
"""
import math
import os
import random
import bmesh
import bpy

ROOT = r"D:\developer\game\village-survival"
exec(open(os.path.join(ROOT, "art", "blender", "common.py"), encoding="utf-8").read())

OUT = os.path.join(ROOT, "public", "models", "nature")


def add_faceted_blob(asset, name, loc, scale, material, subdiv=1, warp=0.14, seed=1, rot=(0, 0, 0)):
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    for v in bm.verts:
        k = rng.uniform(1.0 - warp, 1.0 + warp)
        v.co.x *= scale[0] * k
        v.co.y *= scale[1] * k
        v.co.z *= scale[2] * k
    return add_mesh(asset, name, bm, material, loc, rot)


def export_prop(asset, filename):
    col, root = asset
    path = os.path.join(OUT, filename)
    os.makedirs(OUT, exist_ok=True)
    objs = [o for o in col.objects if o.type == "MESH"]
    by_mat = {}
    for o in objs:
        m = o.data.materials[0] if o.data.materials else None
        by_mat.setdefault(m.name if m else "Default", []).append(o)

    final_objs = []
    total_tris = 0
    for mname, group in by_mat.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in group:
            o.select_set(True)
        bpy.context.view_layer.objects.active = group[0]
        if len(group) > 1:
            bpy.ops.object.join()
        merged = bpy.context.view_layer.objects.active
        merged.name = f"{col.name}_{mname}"
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        for p in merged.data.polygons:
            p.use_smooth = False
            total_tris += max(1, len(p.vertices) - 2)
        paint_ao_gradient(merged.data, dark_bottom=0.72, bright_top=1.10, noise=0.025)
        final_objs.append(merged)

    bpy.ops.object.select_all(action="DESELECT")
    for o in final_objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_animations=False,
        export_attributes=True,
    )
    print(f"[PASS] nature/{filename}: {max(1, os.path.getsize(path)//1024)} KB | {total_tris} tris")


# =============================================================================
# 1. dead_tree.glb — Weathered Gnarled Dead Tree (standing snag)
# =============================================================================
clear_scene()
a = new_asset("DeadTree")
m_dead = mat("DeadBark", "7a7066", rough=0.94)
m_dark = mat("DeadBarkDark", "5c534b", rough=0.95)
m_moss = mat("Moss", "4a783c", rough=0.90)

# Crooked multi-segment bare trunk
cylinder(a, "Trunk1", (0, 0, -0.05), (0.06, -0.04, 0.95), 0.16, m_dead, segments=6, top_radius=0.11)
cylinder(a, "Trunk2", (0.06, -0.04, 0.90), (-0.08, 0.08, 1.75), 0.11, m_dead, segments=6, top_radius=0.055)
cylinder(a, "TrunkTip", (-0.08, 0.08, 1.72), (-0.18, 0.14, 2.15), 0.055, m_dark, segments=5, top_radius=0.018)

# Gnarled dead branches reaching outward
cylinder(a, "Branch1", (0.04, -0.02, 0.88), (0.48, 0.24, 1.38), 0.06, m_dead, segments=5, top_radius=0.018)
cylinder(a, "Branch1Sub", (0.30, 0.14, 1.16), (0.56, -0.04, 1.44), 0.032, m_dark, segments=4, top_radius=0.012)
cylinder(a, "Branch2", (-0.02, 0.04, 1.25), (-0.52, -0.22, 1.66), 0.055, m_dead, segments=5, top_radius=0.016)
cylinder(a, "Branch3", (-0.06, 0.06, 1.55), (0.28, -0.34, 1.92), 0.042, m_dark, segments=5, top_radius=0.012)

# Flared weathered roots + subtle moss cushion at base
for i in range(4):
    ang = (i / 4.0) * math.tau + 0.35
    cylinder(a, f"Root{i}", (math.cos(ang) * 0.08, math.sin(ang) * 0.08, 0.26),
             (math.cos(ang) * 0.34, math.sin(ang) * 0.34, 0.0), 0.06, m_dark, segments=5, top_radius=0.025)
add_faceted_blob(a, "BaseMoss", (-0.12, 0.10, 0.08), (0.18, 0.15, 0.07), m_moss, subdiv=1, warp=0.14, seed=101)
export_prop(a, "dead_tree.glb")


# =============================================================================
# 2. fallen_log.glb — Mossy Fallen Forest Log with Tiny Mushrooms
# =============================================================================
clear_scene()
a = new_asset("FallenLog")
m_bark = mat("Bark", "68452c", rough=0.92)
m_ring = mat("WoodRing", "c49a68", rough=0.88)
m_moss = mat("Moss", "4a783c", rough=0.90)
m_mush = mat("MushCap", "d95b26", rough=0.74)
m_stem = mat("MushStem", "efe6d5", rough=0.86)

# Fallen log lying across forest floor
cylinder(a, "LogBody", (-0.72, -0.05, 0.14), (0.72, 0.06, 0.19), 0.16, m_bark, segments=7, top_radius=0.13)
cylinder(a, "CutEndL", (-0.73, -0.05, 0.14), (-0.70, -0.05, 0.14), 0.135, m_ring, segments=7)
cylinder(a, "CutEndR", (0.70, 0.06, 0.19), (0.73, 0.06, 0.19), 0.11, m_ring, segments=7)
cylinder(a, "Stub", (0.18, 0.02, 0.18), (0.44, 0.28, 0.42), 0.06, m_bark, segments=5, top_radius=0.03)

# Lush moss patches along top
add_faceted_blob(a, "Moss1", (-0.22, -0.01, 0.29), (0.28, 0.14, 0.06), m_moss, subdiv=1, warp=0.15, seed=201)
add_faceted_blob(a, "Moss2", (0.34, 0.04, 0.30), (0.22, 0.13, 0.06), m_moss, subdiv=1, warp=0.15, seed=202)

# Tiny decorative orange forest mushrooms on the log
for i, (mx, my, mz, mr) in enumerate([(-0.08, 0.12, 0.22, 0.075), (-0.20, 0.14, 0.18, 0.055), (0.42, -0.10, 0.20, 0.065)]):
    cylinder(a, f"MStem{i}", (mx, my, mz - 0.06), (mx, my, mz + 0.06), mr * 0.32, m_stem, segments=5)
    add_faceted_blob(a, f"MCap{i}", (mx, my, mz + 0.08), (mr, mr, mr * 0.55), m_mush, subdiv=1, warp=0.08, seed=210 + i)
export_prop(a, "fallen_log.glb")


# =============================================================================
# 3. tree_stump.glb — Cut Weathered Tree Stump with Flared Roots
# =============================================================================
clear_scene()
a = new_asset("TreeStump")
m_bark = mat("Bark", "684127", rough=0.92)
m_ring = mat("WoodRing", "c9a16c", rough=0.86)
m_moss = mat("Moss", "4a783c", rough=0.90)

cylinder(a, "StumpBody", (0, 0, -0.04), (0, 0, 0.34), 0.21, m_bark, segments=7, top_radius=0.17)
cylinder(a, "StumpTop", (0, 0, 0.33), (0, 0, 0.36), 0.155, m_ring, segments=7)
for i in range(4):
    ang = (i / 4.0) * math.tau + 0.2
    cylinder(a, f"SRoot{i}", (math.cos(ang) * 0.12, math.sin(ang) * 0.12, 0.18),
             (math.cos(ang) * 0.34, math.sin(ang) * 0.34, 0.0), 0.065, m_bark, segments=5, top_radius=0.025)
add_faceted_blob(a, "StumpMoss", (0.14, -0.10, 0.12), (0.12, 0.10, 0.06), m_moss, subdiv=1, warp=0.14, seed=301)
export_prop(a, "tree_stump.glb")


# =============================================================================
# 4. forest_fern.glb — Lush Radiating Forest Fern Clump
# =============================================================================
clear_scene()
a = new_asset("ForestFern")
m_fern = mat("Leaves", "2d7a36", rough=0.86)
m_fern_hi = mat("FoliageTop", "46a348", rough=0.84)

for i in range(7):
    ang = (i / 7.0) * math.tau + (i % 2) * 0.18
    length = 0.42 if i % 2 == 0 else 0.32
    tilt = 0.55 if i % 2 == 0 else 0.35
    mat_f = m_fern if i % 2 == 0 else m_fern_hi
    bm = bmesh.new()
    # Slight 3D folded fern frond (top + bottom ridge so it catches sunlight cleanly)
    v0 = bm.verts.new((0, 0, 0.02))
    v1 = bm.verts.new((-0.09, length * 0.45, length * tilt * 0.65))
    v2 = bm.verts.new((0.09, length * 0.45, length * tilt * 0.65))
    v3 = bm.verts.new((0, length, length * tilt * 0.35))
    vc = bm.verts.new((0, length * 0.45, length * tilt * 0.72))
    bm.faces.new((v0, v1, vc))
    bm.faces.new((v0, vc, v2))
    bm.faces.new((vc, v1, v3))
    bm.faces.new((vc, v3, v2))
    add_mesh(a, f"Frond{i}", bm, mat_f, (0, 0, 0), (0, 0, ang))
export_prop(a, "forest_fern.glb")
print("=== ALL 4 FOREST PROPS EXPORTED ===")
