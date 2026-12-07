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


def build_mountain_mineshaft(
    asset_name,
    filename,
    preview_name,
    cliff_hex,
    cliff_dark_hex,
    soil_hex,
    make_ore_primary,
    make_ore_secondary,
    cart_hex,
    seed_base=400,
):
    """Build a dramatic cliffside mountain mineshaft tunnel entrance inspired by Image 2:
    - Oversized rocky cliff hood embedded into the mountain slope (+Y = into mountain, -Y = front opening)
    - Recessed pitch-black underground tunnel cavity
    - Heavy timber portal frame (posts, cross-beam, 45-deg knee braces, plank roof, side cribbing, warm lantern)
    - Curving steel rails on wooden sleepers leading out of the tunnel
    - Stylized trapezoidal ore minecart brimming with iron or coal + spilled ore rubble
    """
    clear_scene()
    a = new_asset(asset_name)
    ore_primary_mat = make_ore_primary()
    ore_secondary_mat = make_ore_secondary()

    m_soil = mat(f"{asset_name}Soil", soil_hex, rough=0.95)
    m_cliff = mat(f"{asset_name}Rock", cliff_hex, rough=0.92)
    m_cliff_dark = mat(f"{asset_name}RockDark", cliff_dark_hex, rough=0.94)
    m_moss = mat(f"{asset_name}Moss", "4b7c22", rough=0.90)
    m_void = mat(f"{asset_name}Void", "070606", rough=1.0)
    m_timber = mat(f"{asset_name}Timber", "694426", rough=0.92)
    m_timber_dark = mat(f"{asset_name}TimberDark", "4a2f1a", rough=0.94)
    m_rail = mat_metal(f"{asset_name}Rail", "5d6570", metal=0.78, rough=0.38)
    m_cart = mat_metal(f"{asset_name}Cart", cart_hex, metal=0.52, rough=0.58)
    m_lantern = mat_emissive(f"{asset_name}Lantern", "ffba42", strength=1.8, rough=0.35)

    # 1. Grounded rocky dirt forecourt apron
    add_ground_apron(a, "Forecourt", 1.55, 1.45, 0.08, m_soil, segs=12, seed=seed_base)

    # 2. Oversized Rocky Mountain Cliff Arch Collar (extends back +Y into mountain so zero gaps!)
    cliff_parts = [
        # Heavy rocky crown arching over the timber roof
        ((0.0, 0.85, 2.05), (1.75, 1.35, 0.92), m_cliff, 1),
        ((-0.45, 1.25, 2.65), (1.35, 1.15, 0.78), m_cliff_dark, 2),
        ((0.55, 1.15, 2.48), (1.22, 1.08, 0.72), m_cliff, 3),
        # Left cliff cheek flanking the tunnel portal
        ((-1.32, 0.48, 0.98), (0.88, 1.15, 1.25), m_cliff, 4),
        ((-1.68, 0.95, 1.35), (0.85, 1.15, 1.45), m_cliff_dark, 5),
        # Right cliff cheek flanking the tunnel portal
        ((1.34, 0.45, 0.95), (0.90, 1.12, 1.22), m_cliff_dark, 6),
        ((1.70, 0.92, 1.32), (0.86, 1.15, 1.42), m_cliff, 7),
        # Deep backing mountain mass behind the dark tunnel cavity
        ((0.0, 1.65, 1.35), (2.05, 1.10, 1.75), m_cliff_dark, 8),
    ]
    for idx, (loc, sc, m, s_off) in enumerate(cliff_parts):
        add_faceted_blob(a, f"CliffHood{idx}", loc, sc, m, subdiv=2, warp=0.16, flatten_bottom=True, seed=seed_base + s_off)

    # Mossy turf caps on the upper cliff crown to blend seamlessly into the green mountain slopes
    add_faceted_blob(a, "MossTop1", (-0.35, 1.25, 3.22), (1.15, 0.95, 0.32), m_moss, subdiv=1, warp=0.14, seed=seed_base + 15)
    add_faceted_blob(a, "MossTop2", (0.68, 1.10, 2.98), (0.95, 0.85, 0.28), m_moss, subdiv=1, warp=0.14, seed=seed_base + 16)

    # 3. Recessed Pitch-Black Mineshaft Tunnel Cavity (open toward -Y = South/Front!)
    # Recessed back wall + dark side walls & ceiling behind the timber portal
    box(a, "TunnelBackVoid", (1.24, 0.16, 1.38), (0.0, 0.82, 0.72), m_void, bevel=0.0)
    box(a, "TunnelSideL", (0.14, 1.10, 1.38), (-0.64, 0.28, 0.72), m_timber_dark, bevel=0.008)
    box(a, "TunnelSideR", (0.14, 1.10, 1.38), (0.64, 0.28, 0.72), m_timber_dark, bevel=0.008)
    box(a, "TunnelFloor", (1.28, 1.15, 0.08), (0.0, 0.26, 0.04), m_void, bevel=0.0)

    # 4. Chunky Timber Portal Frame (Vertical posts, heavy lintel, 45-deg knee braces, planked roof!)
    # Front portal posts (slightly irregular weathered look)
    box(a, "PostFrontL", (0.20, 0.20, 1.48), (-0.62, -0.26, 0.74), m_timber, rot=(0.02, -0.02, 0.04), bevel=0.015)
    box(a, "PostFrontR", (0.20, 0.20, 1.48), (0.62, -0.26, 0.74), m_timber, rot=(-0.02, 0.02, -0.03), bevel=0.015)
    # Mid-tunnel inner support frame
    box(a, "PostMidL", (0.17, 0.17, 1.42), (-0.58, 0.24, 0.71), m_timber_dark, bevel=0.012)
    box(a, "PostMidR", (0.17, 0.17, 1.42), (0.58, 0.24, 0.71), m_timber_dark, bevel=0.012)
    # Heavy overhead lintel beam
    box(a, "LintelFront", (1.62, 0.24, 0.22), (0.0, -0.26, 1.46), m_timber, rot=(0.0, 0.015, 0.0), bevel=0.016)
    # 45-degree diagonal knee braces (signature mineshaft silhouette!)
    box(a, "BraceL", (0.50, 0.14, 0.13), (-0.42, -0.24, 1.24), m_timber, rot=(0.0, math.radians(-42), 0.0), bevel=0.01)
    box(a, "BraceR", (0.50, 0.14, 0.13), (0.42, -0.24, 1.24), m_timber, rot=(0.0, math.radians(42), 0.0), bevel=0.01)
    # Weathered plank roof canopy overhanging the portal
    for p_i in range(5):
        py = -0.46 + p_i * 0.22
        box(a, f"RoofPlank{p_i}", (1.76 + (p_i % 2) * 0.08, 0.20, 0.10), (0.0, py, 1.60 + (p_i % 2) * 0.015), m_timber if p_i % 2 == 0 else m_timber_dark, bevel=0.012)

    # Warm glowing brass mine lantern hanging under the lintel beam
    cylinder(a, "LanternChain", (-0.34, -0.34, 1.38), (-0.34, -0.34, 1.20), 0.018, m_rail, segments=5)
    box(a, "LanternBody", (0.14, 0.14, 0.20), (-0.34, -0.34, 1.12), m_lantern, bevel=0.015)
    box(a, "LanternCap", (0.18, 0.18, 0.05), (-0.34, -0.34, 1.23), m_rail, bevel=0.008)

    # 5. Curving Steel Minecart Rails & Wooden Sleepers running out of the tunnel (-Y direction)
    track_pts = []
    for t_i in range(8):
        t = t_i / 7.0
        ty = 0.55 - t * 2.15  # from inside tunnel (+0.55) out to forecourt (-1.60)
        tx = -0.18 * (t ** 1.7)  # gentle natural curve to the left like Image 2!
        yaw = math.atan2(-0.18 * 1.7 * (t ** 0.7) / 2.15, 1.0) if t > 0 else 0.0
        track_pts.append((tx, ty, yaw))
        # Wooden sleeper tie
        box(a, f"Tie{t_i}", (0.76, 0.11, 0.06), (tx, ty, 0.05), m_timber_dark, rot=(0, 0, yaw), bevel=0.008)

    # Connect continuous left & right steel rail segments
    for t_i in range(len(track_pts) - 1):
        x0, y0, yaw0 = track_pts[t_i]
        x1, y1, yaw1 = track_pts[t_i + 1]
        for side_idx, off in enumerate([-0.24, 0.24]):
            p0 = (x0 + math.cos(yaw0) * off, y0 - math.sin(yaw0) * off, 0.095)
            p1 = (x1 + math.cos(yaw1) * off, y1 - math.sin(yaw1) * off, 0.095)
            cylinder(a, f"Rail_{side_idx}_{t_i}", p0, p1, 0.032, m_rail, segments=5)

    # 6. Stylized Trapezoidal Ore Minecart parked beside/on the track forecourt!
    cx, cy, cz = 0.76, -0.96, 0.22
    c_rot = (0, 0, -0.38)
    # Tapered trapezoidal iron cart tub
    bm_tub = bmesh.new()
    bot_pts = [(-0.24, -0.34, 0.0), (0.24, -0.34, 0.0), (0.24, 0.34, 0.0), (-0.24, 0.34, 0.0)]
    top_pts = [(-0.32, -0.44, 0.42), (0.32, -0.44, 0.42), (0.32, 0.44, 0.42), (-0.32, 0.44, 0.42)]
    vb = [bm_tub.verts.new(p) for p in bot_pts]
    vt = [bm_tub.verts.new(p) for p in top_pts]
    bm_tub.faces.new(vb[::-1])
    for i in range(4):
        j = (i + 1) % 4
        bm_tub.faces.new((vb[i], vb[j], vt[j], vt[i]))
    bm_tub.faces.new(vt)
    add_mesh(a, "MinecartTub", bm_tub, m_cart, (cx, cy, cz), c_rot)

    # 4 chunky flanged minecart wheels
    for w_i, (wx, wy) in enumerate([(-0.24, -0.24), (0.24, -0.24), (-0.24, 0.24), (0.24, 0.24)]):
        rx = cx + wx * math.cos(c_rot[2]) - wy * math.sin(c_rot[2])
        ry = cy + wx * math.sin(c_rot[2]) + wy * math.cos(c_rot[2])
        cylinder(
            a,
            f"CartWheel{w_i}",
            (rx - 0.04 * math.cos(c_rot[2]), ry - 0.04 * math.sin(c_rot[2]), 0.14),
            (rx + 0.04 * math.cos(c_rot[2]), ry + 0.04 * math.sin(c_rot[2]), 0.14),
            0.13,
            m_rail,
            segments=8,
        )

    # Rich heap of ore chunks mounded inside the minecart!
    for o_i, (ox, oy, oz, rad) in enumerate([
        (0.0, 0.0, 0.48, 0.22),
        (-0.14, 0.14, 0.44, 0.17),
        (0.14, -0.12, 0.45, 0.18),
        (0.04, 0.20, 0.42, 0.15),
    ]):
        add_faceted_blob(
            a,
            f"CartOre{o_i}",
            (cx + ox, cy + oy, cz + oz),
            (rad, rad * 0.9, rad * 0.8),
            ore_primary_mat if o_i % 2 == 0 else ore_secondary_mat,
            subdiv=1,
            warp=0.18,
            seed=seed_base + 50 + o_i,
        )

    # 7. High-contrast Ore Veins embedded in the cliff arch + spilled ore boulders outside
    vein_specs = [
        ((-1.15, -0.35, 1.05), 0.22, 0.56, (0.6, -0.45, 0.2), ore_primary_mat),
        ((1.18, -0.32, 0.92), 0.21, 0.52, (0.55, 0.48, -0.2), ore_primary_mat),
        ((-0.42, 0.08, 2.02), 0.20, 0.48, (0.4, -0.3, 0.3), ore_secondary_mat),
        ((0.48, 0.05, 1.92), 0.19, 0.46, (0.45, 0.35, -0.1), ore_primary_mat),
    ]
    for i, (loc, r, h, rot, mat_o) in enumerate(vein_specs):
        add_ore_crystal(a, f"CliffOreVein{i}", loc, r, h, mat_o, rot=rot, segs=5)

    # Spilled ore rubble pile on the left side of the rails
    for i, (rx, ry, rz, s) in enumerate([
        (-0.88, -0.82, 0.18, 0.24),
        (-1.12, -0.62, 0.15, 0.20),
        (-0.72, -1.08, 0.14, 0.18),
        (1.24, -0.56, 0.16, 0.21),
    ]):
        add_faceted_blob(
            a,
            f"SpilledOre{i}",
            (rx, ry, rz),
            (s, s * 0.88, s * 0.82),
            ore_primary_mat if i % 2 == 0 else ore_secondary_mat,
            subdiv=1,
            warp=0.18,
            seed=seed_base + 80 + i,
        )

    export_deposit(a, filename, preview_name)


# =============================================================================
# 2. iron_deposit.glb (2x2) — Cliffside Iron Mountain Mineshaft Tunnel
# =============================================================================
build_mountain_mineshaft(
    asset_name="IronDeposit",
    filename="iron_deposit.glb",
    preview_name="preview_iron_deposit.png",
    cliff_hex="786e62",
    cliff_dark_hex="575049",
    soil_hex="87755e",
    make_ore_primary=lambda: mat_metal("IronVein", "7cc7f0", metal=0.88, rough=0.22),
    make_ore_secondary=lambda: mat_metal("IronRust", "d96b27", metal=0.45, rough=0.42),
    cart_hex="8f4a28",
    seed_base=400,
)


# =============================================================================
# 3. coal_deposit.glb (2x2) — Cliffside Coal Mountain Mineshaft Tunnel
# =============================================================================
build_mountain_mineshaft(
    asset_name="CoalDeposit",
    filename="coal_deposit.glb",
    preview_name="preview_coal_deposit.png",
    cliff_hex="8f8474",
    cliff_dark_hex="635c52",
    soil_hex="99876d",
    make_ore_primary=lambda: mat_metal("CoalShiny", "161922", metal=0.58, rough=0.18),
    make_ore_secondary=lambda: mat_emissive("CoalFleck", "e07a24", strength=0.65, rough=0.45),
    cart_hex="4a4e57",
    seed_base=500,
)
print("=== ALL 3 MINERAL DEPOSITS UPGRADED & PREVIEWED ===")
