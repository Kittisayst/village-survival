"""Phase B: Stylized Low-Poly Nature Asset Upgrade (all 11 nature .glb files).
Run with:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python art/blender/upgrade_nature.py
"""
import math
import os
import random
import bmesh
import bpy
from mathutils import Matrix, Vector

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


def add_pine_tier(asset, name, z, r_bot, r_top, height, material, segs=7, seed=1):
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, segments=segs, radius1=r_bot, radius2=r_top, depth=height
    )
    for v in bm.verts:
        if v.co.z < 0:
            # Slightly jagged drooping pine boughs
            ang = math.atan2(v.co.y, v.co.x)
            jagged = 1.0 + 0.14 * math.sin(ang * 3 + seed) + rng.uniform(-0.06, 0.08)
            v.co.x *= jagged
            v.co.y *= jagged
            v.co.z += rng.uniform(-0.08, 0.04)
    return add_mesh(asset, name, bm, material, (0, 0, z + height / 2), (0, 0, rng.uniform(0, math.tau)))


def add_roots(asset, count, radius, height, material, seed=1):
    rng = random.Random(seed)
    for i in range(count):
        ang = (i / count) * math.tau + rng.uniform(-0.25, 0.25)
        p0 = (math.cos(ang) * radius * 0.35, math.sin(ang) * radius * 0.35, height)
        p1 = (math.cos(ang) * radius * 1.45, math.sin(ang) * radius * 1.45, 0.02)
        cylinder(asset, f"Root{i}", p0, p1, 0.055, material, segments=5, top_radius=0.025)


def export_nature(asset, filename):
    col, root = asset
    path = os.path.join(OUT, filename)
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    # Paint vertex AO per mesh (keep material names intact for NatureLayer instancing & season tints)
    objs = [o for o in col.objects if o.type == "MESH"]
    # Group by material so each material has only 1 mesh -> fewer draw calls & clean keys!
    by_mat = {}
    for o in objs:
        m = o.data.materials[0] if o.data.materials else None
        by_mat.setdefault(m.name if m else "Default", []).append(o)

    final_objs = []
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
        paint_ao_gradient(merged.data, dark_bottom=0.72, bright_top=1.12, noise=0.025)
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
    print(f"OK nature/{filename}: {os.path.getsize(path)//1024} KB ({len(final_objs)} mat-parts)")


# 1. tree_a.glb — Highland Stylized Pine
clear_scene()
a = new_asset("TreeA")
m_bark = mat("Bark", "6b4226", rough=0.92)
m_fol = mat("Foliage", "15803d", rough=0.86)
m_fol_top = mat("FoliageTop", "22c55e", rough=0.84)
cylinder(a, "Trunk", (0, 0, 0), (0, 0, 1.35), 0.14, m_bark, segments=7, top_radius=0.05)
add_roots(a, 4, 0.22, 0.28, m_bark, seed=11)
add_pine_tier(a, "Tier1", 0.52, 0.62, 0.18, 0.68, m_fol, segs=7, seed=12)
add_pine_tier(a, "Tier2", 0.96, 0.50, 0.14, 0.62, m_fol, segs=7, seed=13)
add_pine_tier(a, "Tier3", 1.36, 0.36, 0.09, 0.54, m_fol_top, segs=7, seed=14)
add_pine_tier(a, "Tier4", 1.72, 0.22, 0.01, 0.44, m_fol_top, segs=6, seed=15)
export_nature(a, "tree_a.glb")

# 2. tree_b.glb — Broadleaf Village Oak
clear_scene()
a = new_asset("TreeB")
m_bark = mat("Bark", "684127", rough=0.92)
m_fol = mat("Foliage", "166534", rough=0.86)
m_fol_top = mat("FoliageTop", "22c55e", rough=0.84)
cylinder(a, "Trunk", (0, 0, 0), (0.04, -0.02, 1.15), 0.16, m_bark, segments=7, top_radius=0.09)
cylinder(a, "Branch1", (0.02, 0, 0.85), (0.34, 0.18, 1.35), 0.065, m_bark, segments=5, top_radius=0.03)
cylinder(a, "Branch2", (0.02, 0, 0.90), (-0.30, -0.15, 1.38), 0.06, m_bark, segments=5, top_radius=0.03)
add_roots(a, 4, 0.25, 0.30, m_bark, seed=21)
add_faceted_blob(a, "Canopy1", (0.0, 0.0, 1.48), (0.58, 0.54, 0.44), m_fol, subdiv=2, warp=0.14, seed=22)
add_faceted_blob(a, "Canopy2", (0.34, 0.18, 1.38), (0.38, 0.36, 0.32), m_fol, subdiv=1, warp=0.15, seed=23)
add_faceted_blob(a, "Canopy3", (-0.32, -0.14, 1.42), (0.40, 0.36, 0.32), m_fol, subdiv=1, warp=0.15, seed=24)
add_faceted_blob(a, "Canopy4", (-0.12, 0.28, 1.56), (0.36, 0.34, 0.30), m_fol_top, subdiv=1, warp=0.14, seed=25)
add_faceted_blob(a, "Canopy5", (0.14, -0.16, 1.72), (0.38, 0.36, 0.30), m_fol_top, subdiv=1, warp=0.14, seed=26)
export_nature(a, "tree_b.glb")

# 3 & 4. rock_a.glb, rock_b.glb — Stratified Beveled Boulders
for idx, fname in enumerate(("rock_a.glb", "rock_b.glb")):
    clear_scene()
    a = new_asset(f"Rock{idx}")
    m_main = mat("StoneMain", "8b8680", rough=0.90)
    m_dark = mat("StoneDark", "68635e", rough=0.92)
    m_light = mat("StoneLight", "a49f98", rough=0.88)
    m_moss = mat("Moss", "4d7c3f", rough=0.90)
    s = 100 + idx * 17
    add_faceted_blob(a, "Main", (0, 0, 0.24), (0.42, 0.36, 0.28), m_main, subdiv=1, warp=0.18, seed=s)
    add_faceted_blob(a, "Side1", (0.26, 0.16, 0.16), (0.26, 0.22, 0.19), m_dark, subdiv=1, warp=0.18, seed=s + 1)
    add_faceted_blob(a, "Side2", (-0.24, -0.14, 0.14), (0.22, 0.24, 0.16), m_light, subdiv=1, warp=0.16, seed=s + 2)
    add_faceted_blob(a, "Pebble", (0.14, -0.28, 0.08), (0.14, 0.12, 0.09), m_dark, subdiv=1, warp=0.15, seed=s + 3)
    add_faceted_blob(a, "MossCap", (-0.06, 0.08, 0.44), (0.18, 0.15, 0.07), m_moss, subdiv=1, warp=0.15, seed=s + 4)
    export_nature(a, fname)

# 5. iron_ore.glb — Metallic Iron Ore Node
clear_scene()
a = new_asset("IronOre")
m_dark = mat("IronRockDark", "52565e", rough=0.90)
m_vein = mat_metal("IronVein", "7ea6c4", metal=0.84, rough=0.28)
add_faceted_blob(a, "Rock1", (0, 0, 0.26), (0.42, 0.38, 0.30), m_dark, subdiv=1, warp=0.18, seed=201)
add_faceted_blob(a, "Rock2", (-0.24, 0.16, 0.16), (0.24, 0.22, 0.18), m_dark, subdiv=1, warp=0.18, seed=202)
for i, (px, py, pz, sx, sy, sz) in enumerate([
    (0.18, -0.14, 0.32, 0.14, 0.10, 0.16),
    (-0.14, -0.18, 0.24, 0.12, 0.12, 0.14),
    (0.06, 0.20, 0.36, 0.13, 0.10, 0.13),
    (0.28, 0.08, 0.18, 0.11, 0.10, 0.12),
]):
    add_faceted_blob(a, f"Vein{i}", (px, py, pz), (sx, sy, sz), m_vein, subdiv=1, warp=0.15, seed=210 + i)
export_nature(a, "iron_ore.glb")

# 6. stone_deposit.glb (2x2) — Monumental Quarry Outcrop
clear_scene()
a = new_asset("StoneDeposit")
m_main = mat("StoneMain", "8d8882", rough=0.90)
m_dark = mat("StoneDark", "67625d", rough=0.92)
m_light = mat("StoneLight", "aba59e", rough=0.88)
m_moss = mat("Moss", "4a783c", rough=0.90)
add_faceted_blob(a, "Core", (0, 0, 0.46), (0.76, 0.68, 0.54), m_main, subdiv=2, warp=0.15, seed=301)
add_faceted_blob(a, "Ledge1", (0.46, 0.22, 0.34), (0.48, 0.42, 0.38), m_light, subdiv=1, warp=0.16, seed=302)
add_faceted_blob(a, "Ledge2", (-0.48, -0.18, 0.30), (0.46, 0.44, 0.34), m_dark, subdiv=1, warp=0.16, seed=303)
add_faceted_blob(a, "Ledge3", (-0.18, 0.50, 0.26), (0.40, 0.34, 0.28), m_main, subdiv=1, warp=0.16, seed=304)
add_faceted_blob(a, "Ledge4", (0.28, -0.46, 0.22), (0.36, 0.32, 0.24), m_dark, subdiv=1, warp=0.16, seed=305)
add_faceted_blob(a, "Peak", (0.08, 0.06, 0.84), (0.38, 0.34, 0.26), m_light, subdiv=1, warp=0.15, seed=306)
add_faceted_blob(a, "Moss1", (-0.20, 0.14, 0.80), (0.24, 0.20, 0.08), m_moss, subdiv=1, warp=0.14, seed=307)
export_nature(a, "stone_deposit.glb")

# 7. iron_deposit.glb (2x2) — Rich Iron Cliff Outcrop
clear_scene()
a = new_asset("IronDeposit")
m_dark = mat("IronRockDark", "4b5059", rough=0.90)
m_mid = mat("StoneDark", "636870", rough=0.90)
m_vein = mat_metal("IronVein", "7fb0d6", metal=0.86, rough=0.26)
add_faceted_blob(a, "Core", (0, 0, 0.48), (0.76, 0.68, 0.56), m_dark, subdiv=2, warp=0.16, seed=401)
add_faceted_blob(a, "Spur1", (0.48, -0.16, 0.32), (0.44, 0.40, 0.36), m_mid, subdiv=1, warp=0.18, seed=402)
add_faceted_blob(a, "Spur2", (-0.46, 0.22, 0.34), (0.46, 0.38, 0.38), m_dark, subdiv=1, warp=0.18, seed=403)
add_faceted_blob(a, "Spur3", (0.05, 0.48, 0.26), (0.38, 0.34, 0.28), m_mid, subdiv=1, warp=0.16, seed=404)
for i, (px, py, pz, s) in enumerate([
    (0.32, -0.34, 0.48, 0.22),
    (-0.28, -0.30, 0.42, 0.20),
    (0.14, 0.24, 0.72, 0.22),
    (-0.36, 0.18, 0.52, 0.18),
    (0.52, 0.12, 0.32, 0.17),
]):
    add_faceted_blob(a, f"IronCluster{i}", (px, py, pz), (s, s * 0.8, s * 1.1), m_vein, subdiv=1, warp=0.16, seed=410 + i)
export_nature(a, "iron_deposit.glb")

# 8. coal_deposit.glb (2x2) — Glossy Black Coal Seam Outcrop
clear_scene()
a = new_asset("CoalDeposit")
m_shale = mat("CoalDark", "2f3136", rough=0.88)
m_coal = mat_metal("CoalShiny", "17191e", metal=0.45, rough=0.22)
m_stone = mat("StoneDark", "585654", rough=0.92)
add_faceted_blob(a, "Base", (0, 0, 0.44), (0.78, 0.70, 0.50), m_shale, subdiv=2, warp=0.16, seed=501)
add_faceted_blob(a, "Side1", (-0.46, -0.22, 0.28), (0.44, 0.40, 0.32), m_stone, subdiv=1, warp=0.16, seed=502)
add_faceted_blob(a, "Side2", (0.46, 0.20, 0.30), (0.44, 0.38, 0.34), m_shale, subdiv=1, warp=0.16, seed=503)
for i, (px, py, pz, s) in enumerate([
    (0.24, -0.34, 0.44, 0.24),
    (-0.20, 0.26, 0.56, 0.26),
    (0.08, 0.02, 0.78, 0.24),
    (-0.42, 0.08, 0.36, 0.20),
    (0.44, -0.18, 0.24, 0.18),
]):
    add_faceted_blob(a, f"CoalChunk{i}", (px, py, pz), (s, s * 0.9, s * 0.95), m_coal, subdiv=1, warp=0.18, seed=510 + i)
export_nature(a, "coal_deposit.glb")

# 9. berry_bush.glb — Lush Berry Shrub (keeps 'Leaves' & 'Berry' names for seasonal tints/winter)
clear_scene()
a = new_asset("BerryBush")
m_leaves = mat("Leaves", "1f7a3d", rough=0.86)
m_berry = mat("Berry", "dc2626", rough=0.42)
m_stem = mat("Stem", "5c3b21", rough=0.92)
cylinder(a, "BaseStem", (0, 0, 0), (0, 0, 0.20), 0.06, m_stem, segments=5)
add_faceted_blob(a, "BushC", (0, 0, 0.30), (0.36, 0.34, 0.26), m_leaves, subdiv=2, warp=0.14, seed=601)
add_faceted_blob(a, "BushL", (-0.22, 0.12, 0.24), (0.24, 0.22, 0.20), m_leaves, subdiv=1, warp=0.14, seed=602)
add_faceted_blob(a, "BushR", (0.22, -0.10, 0.22), (0.24, 0.24, 0.19), m_leaves, subdiv=1, warp=0.14, seed=603)
for i in range(10):
    ang = i * 0.63
    rad = 0.26 + (i % 2) * 0.10
    z = 0.26 + (i % 3) * 0.10
    add_faceted_blob(a, f"Berry{i}", (math.cos(ang) * rad, math.sin(ang) * rad, z), (0.045, 0.045, 0.045), m_berry, subdiv=1, warp=0.05, seed=610 + i)
export_nature(a, "berry_bush.glb")

# 10. herb_bush.glb — Medicinal Herb Cluster
clear_scene()
a = new_asset("HerbBush")
m_leaves = mat("Leaves", "10b981", rough=0.84)
m_blossom = mat("Blossom", "fef08a", rough=0.65)
m_stem = mat("Stem", "15803d", rough=0.90)
for i in range(7):
    ang = (i / 7) * math.tau
    r = 0.14 + (i % 2) * 0.08
    p1 = (math.cos(ang) * r * 1.4, math.sin(ang) * r * 1.4, 0.34 + (i % 2) * 0.10)
    cylinder(a, f"Stem{i}", (math.cos(ang) * 0.04, math.sin(ang) * 0.04, 0), p1, 0.025, m_stem, segments=5, top_radius=0.015)
    add_faceted_blob(a, f"Leaf{i}", (math.cos(ang) * r, math.sin(ang) * r, 0.20), (0.14, 0.08, 0.06), m_leaves, subdiv=1, warp=0.12, seed=700 + i, rot=(0.3, 0, ang))
    add_faceted_blob(a, f"Flower{i}", p1, (0.065, 0.065, 0.055), m_blossom, subdiv=1, warp=0.10, seed=720 + i)
export_nature(a, "herb_bush.glb")

# 11. mushroom.glb — Cozy Fairy-Ring Forest Mushrooms
clear_scene()
a = new_asset("MushroomCluster")
m_stem = mat("Stem", "efe6d5", rough=0.86)
m_cap_o = mat("CapOrange", "d95b26", rough=0.72)
m_cap_t = mat("CapTan", "c58a4b", rough=0.76)
m_spot = mat("Spot", "fff7e6", rough=0.80)
m_moss = mat("Moss", "4a783c", rough=0.90)
add_faceted_blob(a, "Mound", (0, 0, 0.04), (0.34, 0.30, 0.07), m_moss, subdiv=1, warp=0.12, seed=800)
specs = [
    (0.0, 0.0, 0.32, 0.16, m_cap_o),
    (0.18, 0.10, 0.24, 0.12, m_cap_t),
    (-0.16, 0.12, 0.22, 0.11, m_cap_o),
    (0.10, -0.18, 0.19, 0.10, m_cap_t),
    (-0.14, -0.14, 0.26, 0.13, m_cap_o),
    (0.24, -0.06, 0.15, 0.08, m_cap_t),
]
for i, (mx, my, mh, mr, cap_mat) in enumerate(specs):
    cylinder(a, f"MStem{i}", (mx, my, 0.02), (mx * 1.1, my * 1.1, mh), mr * 0.34, m_stem, segments=6, top_radius=mr * 0.24)
    add_faceted_blob(a, f"MCap{i}", (mx * 1.1, my * 1.1, mh + mr * 0.25), (mr, mr, mr * 0.58), cap_mat, subdiv=1, warp=0.08, seed=810 + i)
    if cap_mat == m_cap_o:
        for j in range(3):
            ang = j * 2.1 + i
            add_faceted_blob(a, f"Spot{i}_{j}", (mx * 1.1 + math.cos(ang) * mr * 0.55, my * 1.1 + math.sin(ang) * mr * 0.55, mh + mr * 0.45), (0.024, 0.024, 0.016), m_spot, subdiv=1, warp=0.05, seed=850 + i * 5 + j)
export_nature(a, "mushroom.glb")
print("ALL 11 NATURE ASSETS UPGRADED!")
