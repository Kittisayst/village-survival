"""Upgraded 2x2 Isometric Mineral Deposit Models for Village Survival.

Applies isometric game art direction (silhouette-first, high-contrast color coding,
full 2x2 footprint presence ~1.85m wide x 1.6-1.9m tall, storytelling props,
grounded gravel/earth base) + blender-skills pipeline.

Outputs:
  - public/models/nature/stone_deposit.glb (Terraced Limestone Quarry Outcrop)
  - public/models/nature/iron_deposit.glb  (Split Iron-Vein Crag w/ Steel-Blue & Rust-Ore Clusters)
  - public/models/nature/coal_deposit.glb  (Stratified Black Coal Seam framed by Pale Sandstone Mound)
  - Isometric preview PNGs for visual QA

Run with:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python art/blender/build_deposits.py
"""
import math
import os
import random
import bmesh
import bpy
from mathutils import Vector

ROOT = r"D:\developer\game\village-survival"
exec(open(os.path.join(ROOT, "art", "blender", "common.py"), encoding="utf-8").read())

OUT = os.path.join(ROOT, "public", "models", "nature")
PREVIEW_DIR = r"C:\Users\kitti\.gemini\antigravity\brain\afff0ab0-5767-403b-9eb1-82487a7a70ed"


def add_faceted_blob(asset, name, loc, scale, material, subdiv=1, warp=0.14, seed=1, rot=(0, 0, 0), flatten_bottom=False):
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    for v in bm.verts:
        k = rng.uniform(1.0 - warp, 1.0 + warp)
        v.co.x *= scale[0] * k
        v.co.y *= scale[1] * k
        v.co.z *= scale[2] * k
        if flatten_bottom and v.co.z < -scale[2] * 0.25:
            v.co.z = -scale[2] * 0.25
    return add_mesh(asset, name, bm, material, loc, rot)


def add_angular_slab(asset, name, loc, size, material, rot=(0, 0, 0), bevel=0.05, warp=0.04, seed=1):
    """Chiseled blocky stone/strata slab with beveled edges and subtle natural warp."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    if bevel > 0:
        bevel_bm(bm, width=bevel, segments=1)
    if warp > 0:
        rng = random.Random(seed)
        for v in bm.verts:
            if v.co.z > -size[2] * 0.45:
                v.co.x += rng.uniform(-warp, warp)
                v.co.y += rng.uniform(-warp, warp)
                v.co.z += rng.uniform(-warp * 0.5, warp * 0.5)
    return add_mesh(asset, name, bm, material, loc, rot)


def add_ore_crystal(asset, name, loc, radius, height, material, rot=(0, 0, 0), segs=5):
    """Sharp faceted metallic ore spike jutting diagonally out of a rock cliff."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=radius, radius2=radius * 0.32, depth=height)
    # Taper top into a crisp crystal tip
    for v in bm.verts:
        if v.co.z > 0:
            v.co.z += radius * 0.35
    return add_mesh(asset, name, bm, material, loc, rot)


def add_ground_apron(asset, name, rx, ry, height, material, segs=10, seed=1):
    """Low grounded gravel/earth foundation pad that anchors the 2x2 deposit cleanly onto the meadow."""
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=1.0, radius2=0.82, depth=height)
    for v in bm.verts:
        ang = math.atan2(v.co.y, v.co.x)
        w = 1.0 + 0.10 * math.sin(ang * 3 + seed) + rng.uniform(-0.04, 0.04)
        v.co.x *= rx * w
        v.co.y *= ry * w
    return add_mesh(asset, name, bm, material, (0, 0, height / 2 - 0.01))


def export_deposit(asset, filename, preview_name):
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

        bm = bmesh.new()
        bm.from_mesh(merged.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(merged.data)
        bm.free()

        for p in merged.data.polygons:
            p.use_smooth = False
            total_tris += max(1, len(p.vertices) - 2)
        paint_ao_gradient(merged.data, dark_bottom=0.76, bright_top=1.10, noise=0.02)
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
    kb = max(1, os.path.getsize(path) // 1024)
    print(f"[PASS] nature/{filename}: {kb} KB | {total_tris} tris | {len(final_objs)} mat-parts")

    # Render isometric preview PNG for visual QA
    render_preview(path, os.path.join(PREVIEW_DIR, preview_name))


def render_preview(glb_path, png_path):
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
    direction = Vector((0.72, -1.0, 0.78)).normalized()
    cam.location = centre + direction * 12
    cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    inverse = cam.matrix_world.inverted()
    local = [inverse @ p for p in points]
    cam_data.ortho_scale = 1.15 * max(max(p[i] for p in local) - min(p[i] for p in local) for i in (0, 1))
    bpy.context.scene.camera = cam

    for name, energy, rot in (("Key", 3.4, (0.75, 0.25, 0.55)), ("Fill", 1.5, (1.1, -0.6, -0.9))):
        light = bpy.data.lights.new(name, "SUN")
        light.energy = energy
        lamp = bpy.data.objects.new(name, light)
        bpy.context.scene.collection.objects.link(lamp)
        lamp.rotation_euler = rot

    scene = bpy.context.scene
    scene.render.resolution_x = scene.render.resolution_y = 384
    scene.render.film_transparent = False
    world = bpy.data.worlds.get("World") or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.18, 0.30, 0.11, 1.0)  # Meadow green backdrop!
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = png_path
    bpy.ops.render.render(write_still=True)
    print(f"[PASS] preview: {os.path.basename(png_path)}")


# =============================================================================
# 1. stone_deposit.glb (2x2) — Monumental Terraced Limestone Quarry Outcrop
#    Chunky stepped chiseled stone tiers + cut stone blocks + leaning pickaxe
# =============================================================================
clear_scene()
a = new_asset("StoneDeposit")
m_base = mat("QuarryDust", "a8a095", rough=0.95)
m_light = mat("StoneLight", "cac4bc", rough=0.86)
m_main = mat("StoneMain", "9b958d", rough=0.90)
m_dark = mat("StoneDark", "6c6760", rough=0.92)
m_moss = mat("Moss", "4d7c2b", rough=0.88)
m_wood = mat("Timber", "7c4d26", rough=0.90)
m_iron = mat_metal("PickIron", "7f8b99", metal=0.82, rough=0.32)

# Grounded gravel quarry apron filling the 2x2 footprint
add_ground_apron(a, "Apron", 0.94, 0.92, 0.08, m_base, segs=10, seed=300)

# Monumental terraced angular quarry slabs (distinct blocky silhouette, height ~1.65)
add_angular_slab(a, "TierBaseMain", (-0.12, 0.12, 0.42), (1.18, 1.02, 0.78), m_main, rot=(0, 0, 0.14), bevel=0.07, warp=0.05, seed=301)
add_angular_slab(a, "TierMid", (-0.18, 0.22, 0.96), (0.86, 0.74, 0.62), m_light, rot=(0, 0, -0.08), bevel=0.06, warp=0.04, seed=302)
add_angular_slab(a, "TierPeak", (-0.10, 0.28, 1.42), (0.52, 0.46, 0.46), m_light, rot=(0, 0, 0.22), bevel=0.05, warp=0.03, seed=303)
add_angular_slab(a, "ButtressEast", (0.48, 0.04, 0.38), (0.64, 0.76, 0.68), m_dark, rot=(0, 0, -0.25), bevel=0.06, warp=0.04, seed=304)
add_angular_slab(a, "ButtressWest", (-0.56, -0.22, 0.30), (0.58, 0.56, 0.52), m_dark, rot=(0, 0, 0.30), bevel=0.05, warp=0.04, seed=305)

# Chiseled cut stone blocks stacked in foreground (instant "Stone Quarry!" visual cue)
add_angular_slab(a, "CutBlock1", (0.36, -0.54, 0.18), (0.44, 0.28, 0.24), m_light, rot=(0, 0, 0.12), bevel=0.02, warp=0.005, seed=310)
add_angular_slab(a, "CutBlock2", (0.34, -0.52, 0.40), (0.36, 0.24, 0.20), m_main, rot=(0, 0, -0.08), bevel=0.02, warp=0.005, seed=311)
add_angular_slab(a, "CutBlock3", (-0.14, -0.58, 0.15), (0.34, 0.26, 0.18), m_light, rot=(0, 0, -0.28), bevel=0.02, warp=0.005, seed=312)

# Lush moss cushions on upper ledges
add_faceted_blob(a, "Moss1", (-0.28, 0.24, 1.28), (0.28, 0.22, 0.09), m_moss, subdiv=1, warp=0.14, seed=320)
add_faceted_blob(a, "Moss2", (0.44, 0.12, 0.72), (0.24, 0.20, 0.08), m_moss, subdiv=1, warp=0.14, seed=321)

# Storytelling prop: wooden quarry post + pickaxe leaning against cut stone
cylinder(a, "PickHandle", (0.62, -0.44, 0.08), (0.38, -0.28, 0.72), 0.028, m_wood, segments=5)
box(a, "PickHead", (0.34, 0.06, 0.065), (0.40, -0.30, 0.68), m_iron, rot=(0.2, 0.35, -0.55), bevel=0.008)

export_deposit(a, "stone_deposit.glb", "preview_stone_deposit.png")


# =============================================================================
# 2. iron_deposit.glb (2x2) — Split Iron-Vein Crag w/ Gleaming Blue-Steel & Rust-Copper Ore
#    Dramatic jagged slate cliff + protruding 45-deg metallic ore crystals + timber brace
# =============================================================================
clear_scene()
a = new_asset("IronDeposit")
m_base = mat("IronSoil", "70665c", rough=0.94)
m_cliff = mat("IronRockDark", "464d59", rough=0.90)
m_cliff_mid = mat("StoneDark", "5e6673", rough=0.88)
m_iron_vein = mat_metal("IronVein", "7cc7f0", metal=0.88, rough=0.22)
m_rust = mat_metal("IronRust", "d96b27", metal=0.45, rough=0.42)  # High-contrast warm rust-iron oxide!
m_wood = mat("Timber", "6e4320", rough=0.92)

# Grounded reddish-brown iron-rich soil pad
add_ground_apron(a, "IronApron", 0.94, 0.92, 0.08, m_base, segs=10, seed=400)

# Dramatic split crag silhouette (height ~1.85)
add_faceted_blob(a, "CragMain", (-0.18, 0.16, 0.78), (0.68, 0.58, 0.88), m_cliff, subdiv=2, warp=0.18, flatten_bottom=True, seed=401)
add_faceted_blob(a, "CragEast", (0.46, 0.12, 0.56), (0.50, 0.46, 0.64), m_cliff_mid, subdiv=2, warp=0.18, flatten_bottom=True, seed=402)
add_faceted_blob(a, "CragWest", (-0.54, -0.24, 0.42), (0.44, 0.40, 0.46), m_cliff, subdiv=1, warp=0.18, flatten_bottom=True, seed=403)
add_faceted_blob(a, "CragPeak", (-0.14, 0.20, 1.48), (0.36, 0.30, 0.44), m_cliff_mid, subdiv=1, warp=0.16, seed=404)

# Bold protruding metallic iron-blue ore crystals jutting at 45° isometric angles!
ore_specs = [
    ((0.26, -0.34, 0.66), 0.22, 0.64, (0.55, 0.42, 0.2), m_iron_vein),
    ((-0.34, -0.36, 0.56), 0.20, 0.58, (0.62, -0.38, -0.3), m_iron_vein),
    ((0.06, -0.10, 1.24), 0.22, 0.62, (0.35, 0.28, 0.4), m_iron_vein),
    ((0.62, -0.18, 0.48), 0.18, 0.52, (0.45, 0.62, -0.1), m_iron_vein),
    ((-0.56, 0.18, 0.68), 0.18, 0.52, (-0.35, -0.58, 0.2), m_iron_vein),
    # High-contrast rust-orange iron oxide seams (makes Iron pop immediately from Stone!)
    ((0.02, -0.44, 0.48), 0.24, 0.50, (0.70, 0.12, 0.1), m_rust),
    ((0.40, 0.26, 0.88), 0.20, 0.48, (-0.35, 0.55, 0.2), m_rust),
    ((-0.28, 0.36, 1.12), 0.18, 0.44, (-0.52, -0.28, 0.3), m_rust),
]
for i, (loc, r, h, rot, mat_o) in enumerate(ore_specs):
    add_ore_crystal(a, f"OreCrystal{i}", loc, r, h, mat_o, rot=rot, segs=5)

# Raw iron chunks scattered in front
add_faceted_blob(a, "Chunk1", (0.28, -0.68, 0.16), (0.18, 0.15, 0.14), m_iron_vein, subdiv=1, warp=0.16, seed=420)
add_faceted_blob(a, "Chunk2", (-0.18, -0.66, 0.14), (0.16, 0.14, 0.12), m_rust, subdiv=1, warp=0.16, seed=421)

# Storytelling prop: wooden mine support beam wedged into the split cliff face
cylinder(a, "TimberPostL", (-0.52, -0.54, 0.04), (-0.42, -0.34, 0.78), 0.055, m_wood, segments=5)
cylinder(a, "TimberPostR", (0.04, -0.62, 0.04), (0.08, -0.36, 0.78), 0.055, m_wood, segments=5)
cylinder(a, "TimberCross", (-0.48, -0.36, 0.76), (0.14, -0.36, 0.76), 0.052, m_wood, segments=5)

export_deposit(a, "iron_deposit.glb", "preview_iron_deposit.png")


# =============================================================================
# 3. coal_deposit.glb (2x2) — Stratified Jet-Black Coal Seam Framed by Pale Sandstone Mound
#    Pale warm sandstone/dirt shell contrasts sharply against glossy black coal strata & heaps!
# =============================================================================
clear_scene()
a = new_asset("CoalDeposit")
m_sand = mat("CoalEarth", "b8a17d", rough=0.94)      # Light tan-sandstone base for high contrast!
m_rock_pale = mat("StoneLight", "968e82", rough=0.90) # Pale rock framing the black coal seam
m_coal_matte = mat("CoalDark", "20242c", rough=0.72)
m_coal_shiny = mat_metal("CoalShiny", "12151c", metal=0.58, rough=0.16)  # Glossy blue-black anthracite sheen
m_ember = mat_emissive("CoalFleck", "e07a24", strength=0.65, rough=0.45)  # Subtle warm pyrite/ember glints
m_wood = mat("Timber", "7a4b25", rough=0.90)

# Pale sandy-earth grounding mound so black coal NEVER blends into dark shadows
add_ground_apron(a, "CoalApron", 0.94, 0.92, 0.10, m_sand, segs=10, seed=500)

# Pale sandstone outer ridge wrapping the back/sides (frames the dark coal seam cleanly!)
add_angular_slab(a, "SandstoneBack", (0.0, 0.36, 0.56), (1.32, 0.62, 0.98), m_rock_pale, rot=(0, 0, 0.08), bevel=0.07, warp=0.05, seed=501)
add_angular_slab(a, "SandstoneTop", (-0.08, 0.32, 1.18), (0.92, 0.52, 0.42), m_sand, rot=(0, 0, -0.10), bevel=0.06, warp=0.04, seed=502)
add_angular_slab(a, "SandstoneLeft", (-0.62, -0.04, 0.36), (0.48, 0.72, 0.62), m_rock_pale, rot=(0, 0, 0.18), bevel=0.05, warp=0.04, seed=503)

# Thick horizontal stratified black coal seam exposed in the center & front!
add_angular_slab(a, "CoalSeamMid", (0.06, -0.02, 0.66), (1.16, 0.68, 0.48), m_coal_shiny, rot=(0.08, 0, -0.05), bevel=0.05, warp=0.05, seed=510)
add_angular_slab(a, "CoalSeamLow", (0.14, -0.22, 0.34), (1.08, 0.64, 0.42), m_coal_matte, rot=(0.05, 0, 0.10), bevel=0.05, warp=0.05, seed=511)
add_angular_slab(a, "CoalSeamCrown", (0.04, 0.12, 1.02), (0.74, 0.48, 0.36), m_coal_shiny, rot=(0, 0, 0.14), bevel=0.04, warp=0.04, seed=512)

# Glossy faceted coal chunks spilled into a rich black mound in front
coal_chunks = [
    (0.32, -0.52, 0.24, 0.26, m_coal_shiny),
    (-0.08, -0.58, 0.22, 0.24, m_coal_shiny),
    (-0.38, -0.46, 0.20, 0.22, m_coal_matte),
    (0.58, -0.24, 0.26, 0.24, m_coal_shiny),
    (0.12, -0.44, 0.40, 0.22, m_coal_shiny),
    (0.42, 0.08, 0.86, 0.22, m_coal_shiny),
]
for i, (px, py, pz, s, mc) in enumerate(coal_chunks):
    add_faceted_blob(a, f"CoalChunk{i}", (px, py, pz), (s, s * 0.9, s * 0.82), mc, subdiv=1, warp=0.18, seed=520 + i)

# Subtle warm amber mineral flecks embedded in the black seam for unmistakable readability
for i, (px, py, pz) in enumerate([(0.16, -0.34, 0.72), (-0.18, -0.28, 0.56), (0.36, -0.18, 0.44)]):
    add_faceted_blob(a, f"Fleck{i}", (px, py, pz), (0.07, 0.06, 0.06), m_ember, subdiv=1, warp=0.12, seed=540 + i)

# Storytelling prop: wooden mining chute/retaining planks at the seam mouth
box(a, "ChuteSideL", (0.06, 0.54, 0.24), (-0.42, -0.56, 0.22), m_wood, rot=(0, 0, 0.2), bevel=0.008)
box(a, "ChuteSideR", (0.06, 0.54, 0.24), (0.58, -0.54, 0.22), m_wood, rot=(0, 0, -0.2), bevel=0.008)
box(a, "ChuteCross", (0.98, 0.08, 0.14), (0.08, -0.76, 0.16), m_wood, bevel=0.008)

export_deposit(a, "coal_deposit.glb", "preview_coal_deposit.png")
print("=== ALL 3 MINERAL DEPOSITS UPGRADED & PREVIEWED ===")
