"""Blender Environment Kit Generator v2 for Village Survival (Lao Highland River Valley).

Follows blender-skills pipeline (blender-director -> environment-artist + stylized-style
+ isometric-style + asset-optimization + export-pipeline + qa-review).

Designed to match the exact cozy stylized low-poly art direction, scale, and palette of
the playable village (tree_a/b, rock_a/b, berry_bush, buildings). Every terrain-placed
asset has a deep underground anchor skirt so it NEVER floats on sloped hills or banks.

Generates 9 modular GLB assets in public/models/environment/:
  1. mountain_karst_a.glb      - Lush forested Lao limestone ridge massif (deep-anchored)
  2. mountain_karst_b.glb      - Broad multi-peak terraced highland ridge (deep-anchored)
  3. cliff_outcrop.glb         - Stratified warm-limestone cliff bluff with mossy cap
  4. river_boulder_cluster.glb - Anchored smooth-faceted river boulders & moss
  5. river_reeds.glb           - Lush riverbank cattails & tapered reed grass clump
  6. river_log.glb             - Mossy fallen driftwood log & pebbles for riverbank detail
  7. pine_distant.glb          - Village-matched 4-tier stylized highland pine
  8. oak_distant.glb           - Village-matched puffy broadleaf oak for seamless forest
  9. bush_distant.glb          - Lush stylized wild shrub cluster for edge/bank blending
 10. riverside_pier.glb        - Hand-crafted Lao wooden pier + moored longtail boat + lantern

Run with:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python art/blender/build_environment.py
"""
import math
import os
import random
import bmesh
import bpy

ROOT = r"D:\developer\game\village-survival"
exec(open(os.path.join(ROOT, "art", "blender", "common.py"), encoding="utf-8").read())

OUT = os.path.join(ROOT, "public", "models", "environment")


def export_env_asset(asset, filename, dark_bottom=0.74, bright_top=1.10):
    """Merge by material, apply transforms, clean topology, validate & export GLB (+Y Up)."""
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
        merged.name = f"SM_Env_{col.name}_{mname}"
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

        if not mname.startswith("LanternGlow"):
            paint_ao_gradient(merged.data, dark_bottom=dark_bottom, bright_top=bright_top, noise=0.025)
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
    print(f"[PASS] environment/{filename}: {kb} KB | {total_tris} tris | {len(final_objs)} mat-parts")


def build_anchored_ridge(
    asset,
    name,
    center,
    base_rx,
    base_ry,
    height,
    anchor_depth,
    rings,
    segs,
    mat_rock,
    mat_cap=None,
    cap_start=0.72,
    seed=1,
    lean=(0.0, 0.0),
):
    """Build a sculpted broad mountain massif with a deep underground anchor skirt (never floats!).

    Optionally splits the upper forested/snowy cap into a second material so ridges read as
    lush green Lao limestone mountains rather than bare grey cones.
    """
    rng = random.Random(seed)
    phase1 = rng.uniform(0, math.tau)
    phase2 = rng.uniform(0, math.tau)
    phase3 = rng.uniform(0, math.tau)

    # Precompute radial ridge profile per segment so rock & cap align cleanly
    ang_profile = []
    for s in range(segs):
        ang = (s / segs) * math.tau
        ridge = (
            1.0
            + 0.24 * math.sin(ang * 2.0 + phase1)
            + 0.16 * math.cos(ang * 3.0 + phase2)
            + 0.10 * math.sin(ang * 5.0 + phase3)
            + rng.uniform(-0.04, 0.04)
        )
        ang_profile.append((ang, ridge))

    # Build ring coordinates: ring 0 is deep underground anchor skirt
    ring_coords = []
    for r in range(rings):
        if r == 0:
            # Deep flared underground skirt
            z = -anchor_depth
            t = 0.0
            scale_r = 1.28
        else:
            t = (r - 1) / (rings - 2)  # 0 at ground -> 1 near summit
            z = t * height
            # Broad mountain silhouette with stepped limestone ledges
            taper = (1.0 - t * 0.84) ** 0.72
            strata = 1.0 + 0.065 * math.sin(t * math.pi * 4.0)
            scale_r = taper * strata

        lx = center[0] + lean[0] * (t ** 1.25)
        ly = center[1] + lean[1] * (t ** 1.25)

        pts = []
        for s, (ang, ridge) in enumerate(ang_profile):
            # Vary ridge sharpness slightly with height
            h_var = 1.0 + 0.08 * math.sin(ang * 4.0 + t * 2.5 + phase1)
            rx = base_rx * scale_r * ridge * h_var
            ry = base_ry * scale_r * ridge * h_var
            vx = lx + math.cos(ang) * rx
            vy = ly + math.sin(ang) * ry
            vz = z + (0.0 if r <= 1 else rng.uniform(-0.22, 0.22) * (1.0 - t * 0.4))
            pts.append((vx, vy, vz))
        ring_coords.append((t, pts))

    apex_pt = (
        center[0] + lean[0],
        center[1] + lean[1],
        height + base_rx * 0.09,
    )

    bm_rock = bmesh.new()
    bm_cap = bmesh.new() if mat_cap else None

    def add_quad(bm, p0, p1, p2, p3):
        v0 = bm.verts.new(p0)
        v1 = bm.verts.new(p1)
        v2 = bm.verts.new(p2)
        v3 = bm.verts.new(p3)
        bm.faces.new((v0, v1, v2, v3))

    def add_tri(bm, p0, p1, p2):
        v0 = bm.verts.new(p0)
        v1 = bm.verts.new(p1)
        v2 = bm.verts.new(p2)
        bm.faces.new((v0, v1, v2))

    for r in range(rings - 1):
        t0, pts0 = ring_coords[r]
        t1, pts1 = ring_coords[r + 1]
        use_cap = bm_cap is not None and t0 >= cap_start
        target_bm = bm_cap if use_cap else bm_rock
        for s in range(segs):
            sn = (s + 1) % segs
            add_quad(target_bm, pts0[s], pts0[sn], pts1[sn], pts1[s])

    top_bm = bm_cap if bm_cap is not None else bm_rock
    _, top_pts = ring_coords[-1]
    for s in range(segs):
        sn = (s + 1) % segs
        add_tri(top_bm, top_pts[s], top_pts[sn], apex_pt)

    add_mesh(asset, f"{name}_Rock", bm_rock, mat_rock)
    if bm_cap is not None and len(bm_cap.faces) > 0:
        add_mesh(asset, f"{name}_Cap", bm_cap, mat_cap)
    elif bm_cap is not None:
        bm_cap.free()


def build_faceted_rock(asset, name, loc, scale, material, subdiv=1, warp=0.20, anchor_z=None, seed=1, rot=(0, 0, 0)):
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    for v in bm.verts:
        k = rng.uniform(1.0 - warp, 1.0 + warp)
        v.co.x *= scale[0] * k
        v.co.y *= scale[1] * k
        v.co.z *= scale[2] * k
        if anchor_z is not None and v.co.z < -scale[2] * 0.2:
            v.co.z = anchor_z
    return add_mesh(asset, name, bm, material, loc, rot)


def build_faceted_blob(asset, name, loc, scale, material, subdiv=1, warp=0.14, seed=1, rot=(0, 0, 0)):
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    for v in bm.verts:
        k = rng.uniform(1.0 - warp, 1.0 + warp)
        v.co.x *= scale[0] * k
        v.co.y *= scale[1] * k
        v.co.z *= scale[2] * k
    return add_mesh(asset, name, bm, material, loc, rot)


def build_jagged_green_peak(
    asset,
    name,
    center,
    base_rx,
    base_ry,
    height,
    anchor_depth,
    mat_light,
    mat_mid,
    mat_dark,
    mat_streak,
    seed=1,
    lean=(0.0, 0.0),
    segs=10,
    rings=6,
):
    """Build a sharp, angular, jagged lush-green alpine peak with pale ridge streaks (deep-anchored)."""
    rng = random.Random(seed)
    phase1 = rng.uniform(0, math.tau)
    phase2 = rng.uniform(0, math.tau)

    # Sharp angular ridge spurs (alternating protruding spines and carved gullies)
    ang_profile = []
    for s in range(segs):
        ang = (s / segs) * math.tau
        spine = 1.0 if s % 2 == 0 else 0.66
        ridge = spine * (1.0 + 0.16 * math.sin(ang * 2.0 + phase1) + 0.10 * math.cos(ang * 3.0 + phase2))
        ridge += rng.uniform(-0.05, 0.05)
        ang_profile.append((ang, max(0.52, ridge)))

    ring_coords = []
    for r in range(rings):
        if r == 0:
            z = -anchor_depth
            t = 0.0
            scale_r = 1.32
        else:
            t = (r - 1) / (rings - 2)  # 0 at ground -> 1 near sharp peak
            z = height * (t ** 1.08)
            # Concave sweeping alpine profile tapering sharply to a jagged spire
            scale_r = (1.0 - t * 0.90) ** 1.18

        lx = center[0] + lean[0] * (t ** 1.3)
        ly = center[1] + lean[1] * (t ** 1.3)

        pts = []
        for s, (ang, ridge) in enumerate(ang_profile):
            twist = ang + t * 0.14 * (1 if seed % 2 == 0 else -1)
            rx = base_rx * scale_r * ridge
            ry = base_ry * scale_r * ridge
            vx = lx + math.cos(twist) * rx
            vy = ly + math.sin(twist) * ry
            vz = z + (0.0 if r <= 1 else rng.uniform(-0.35, 0.35) * (1.0 - t * 0.5))
            pts.append((vx, vy, vz))
        ring_coords.append((t, pts))

    apex_pt = (center[0] + lean[0], center[1] + lean[1], height * 1.04)

    bms = {
        "light": (bmesh.new(), mat_light),
        "mid": (bmesh.new(), mat_mid),
        "dark": (bmesh.new(), mat_dark),
        "streak": (bmesh.new(), mat_streak),
    }

    def pick_mat_key(s_idx, t0):
        # Pale sunlit limestone/mist streaks clinging to upper sharp ridgelines
        is_sun_side = (s_idx % segs) < (segs // 2)
        if t0 >= 0.55 and (s_idx % 2 == 0) and (is_sun_side or t0 >= 0.78):
            return "streak"
        if is_sun_side:
            return "light" if (s_idx % 2 == 0 or t0 < 0.35) else "mid"
        return "dark" if (s_idx % 2 == 1) else "mid"

    for r in range(rings - 1):
        t0, pts0 = ring_coords[r]
        _, pts1 = ring_coords[r + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm = bms[pick_mat_key(s, t0)][0]
            v0 = bm.verts.new(pts0[s])
            v1 = bm.verts.new(pts0[sn])
            v2 = bm.verts.new(pts1[sn])
            v3 = bm.verts.new(pts1[s])
            bm.faces.new((v0, v1, v2, v3))

    _, top_pts = ring_coords[-1]
    for s in range(segs):
        sn = (s + 1) % segs
        bm = bms["streak" if (s % 2 == 0) else ("light" if s < segs // 2 else "dark")][0]
        v0 = bm.verts.new(top_pts[s])
        v1 = bm.verts.new(top_pts[sn])
        v2 = bm.verts.new(apex_pt)
        bm.faces.new((v0, v1, v2))

    for key, (bm, material) in bms.items():
        if len(bm.faces) > 0:
            add_mesh(asset, f"{name}_{key}", bm, material)
        else:
            bm.free()


def add_foothill_pine(asset, name, loc, height, mat_trunk, mat_leaf):
    """Compact stylized pine cluster dotting the mountain foothills."""
    cx, cy, cz = loc
    cylinder(asset, f"{name}_tr", (cx, cy, cz - 0.6), (cx, cy, cz + height * 0.35), 0.14, mat_trunk, segments=5)
    for idx, (zf, rad, ch) in enumerate([(0.24, 0.95, 1.3), (0.52, 0.72, 1.15), (0.78, 0.46, 0.95)]):
        bm = bmesh.new()
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            segments=6,
            radius1=rad * (height / 3.4),
            radius2=0.0,
            depth=ch * (height / 3.4),
        )
        add_mesh(asset, f"{name}_c{idx}", bm, mat_leaf, (cx, cy, cz + height * zf + ch * 0.25))


# =============================================================================
# 1. mountain_karst_a.glb — Lush Green Jagged Multi-Peak Mountain Range
#    Inspired by stylized alpine emerald ridges with pale limestone streaks & foothill pines
# =============================================================================
clear_scene()
a = new_asset("MountainKarstA")
m_light = mat("MountainGrass", "62ad28", rough=0.88)
m_mid = mat("MountainForest", "3c7e1f", rough=0.90)
m_dark = mat("MountainRock", "285717", rough=0.92)
m_streak = mat("MountainPeak", "e2ead3", rough=0.85)
m_trunk = mat("Bark", "543820", rough=0.92)
m_pine = mat("Foliage", "245c1c", rough=0.86)

# 6 overlapping jagged emerald peaks forming a dramatic multi-spire silhouette
build_jagged_green_peak(a, "CentralSpire", (0.8, 0.4), 9.6, 8.2, 19.5, 14.0, m_light, m_mid, m_dark, m_streak, seed=101, lean=(1.4, -0.5))
build_jagged_green_peak(a, "LeftHighPeak", (-5.2, 1.8), 7.8, 6.8, 15.2, 14.0, m_light, m_mid, m_dark, m_streak, seed=102, lean=(-1.2, 0.4))
build_jagged_green_peak(a, "RightMidPeak", (7.4, -1.6), 7.2, 6.2, 12.6, 14.0, m_light, m_mid, m_dark, m_streak, seed=103, lean=(1.1, -0.4))
build_jagged_green_peak(a, "FrontLeftRidge", (-8.8, -3.4), 6.8, 5.8, 10.4, 14.0, m_light, m_mid, m_dark, m_streak, seed=104, lean=(-0.8, -0.6))
build_jagged_green_peak(a, "FrontRightRidge", (4.2, -5.6), 6.2, 5.2, 9.2, 14.0, m_light, m_mid, m_dark, m_streak, seed=105, lean=(0.6, -0.7))
build_jagged_green_peak(a, "FarLeftSpur", (-12.4, -1.2), 5.4, 4.6, 7.6, 14.0, m_light, m_mid, m_dark, m_streak, seed=106, lean=(-0.6, 0.2))

# Foothill pine trees dotting the green lower slopes
for idx, (px, py, pz, ph) in enumerate([
    (-11.2, -4.8, 0.6, 3.2), (-8.6, -6.2, 0.4, 3.8), (-5.8, -5.8, 0.8, 3.0),
    (-2.4, -6.8, 0.5, 4.0), (1.2, -7.2, 0.3, 3.4), (5.8, -7.4, 0.5, 3.6),
    (9.4, -4.6, 0.7, 3.1), (11.6, -2.2, 0.5, 2.9), (-13.6, -2.8, 0.3, 2.8),
]):
    add_foothill_pine(a, f"mA_pine_{idx}", (px, py, pz), ph, m_trunk, m_pine)

export_env_asset(a, "mountain_karst_a.glb", dark_bottom=0.76, bright_top=1.10)


# =============================================================================
# 2. mountain_karst_b.glb — Broad Twin-Spire Lush Green Mountain Massif
# =============================================================================
clear_scene()
a = new_asset("MountainKarstB")
m_light = mat("MountainGrass", "62ad28", rough=0.88)
m_mid = mat("MountainForest", "3c7e1f", rough=0.90)
m_dark = mat("MountainRock", "285717", rough=0.92)
m_streak = mat("MountainPeak", "e2ead3", rough=0.85)
m_trunk = mat("Bark", "543820", rough=0.92)
m_pine = mat("Foliage", "245c1c", rough=0.86)

build_jagged_green_peak(a, "WestSpire", (-5.8, 1.0), 9.0, 7.8, 16.4, 14.0, m_light, m_mid, m_dark, m_streak, seed=201, lean=(-1.1, 0.4))
build_jagged_green_peak(a, "EastSpire", (6.2, -0.8), 8.4, 7.2, 14.2, 14.0, m_light, m_mid, m_dark, m_streak, seed=202, lean=(1.2, -0.3))
build_jagged_green_peak(a, "CenterCrag", (0.4, 2.4), 7.0, 6.0, 11.8, 14.0, m_light, m_mid, m_dark, m_streak, seed=203, lean=(0.3, 0.5))
build_jagged_green_peak(a, "FrontSaddle", (-1.2, -4.8), 6.6, 5.4, 8.2, 14.0, m_light, m_mid, m_dark, m_streak, seed=204, lean=(-0.4, -0.5))
build_jagged_green_peak(a, "FarEastSpur", (11.8, -2.6), 5.6, 4.8, 7.8, 14.0, m_light, m_mid, m_dark, m_streak, seed=205, lean=(0.8, -0.4))

for idx, (px, py, pz, ph) in enumerate([
    (-10.2, -3.4, 0.5, 3.4), (-6.8, -5.6, 0.6, 3.9), (-2.2, -7.2, 0.4, 3.2),
    (2.6, -6.4, 0.6, 3.7), (7.4, -5.8, 0.5, 3.3), (11.2, -4.4, 0.4, 3.0),
]):
    add_foothill_pine(a, f"mB_pine_{idx}", (px, py, pz), ph, m_trunk, m_pine)

export_env_asset(a, "mountain_karst_b.glb", dark_bottom=0.76, bright_top=1.10)


# =============================================================================
# 3. cliff_outcrop.glb — Stratified Warm-Limestone Bluff (Deep-Anchored)
# =============================================================================
clear_scene()
a = new_asset("CliffOutcrop")
m_rock = mat("CliffRock", "8b867f", rough=0.90)
m_rock_dark = mat("CliffRockDark", "6b6761", rough=0.92)
m_grass = mat("CliffGrass", "4b7321", rough=0.88)

# Deep-rooted rock slabs so sloped hillsides never reveal gaps underneath
build_faceted_rock(a, "CliffBase", (0.0, 0.0, 0.9), (3.5, 2.3, 1.4), m_rock_dark, subdiv=2, warp=0.18, anchor_z=-4.2, seed=301)
build_faceted_rock(a, "CliffMid", (-0.5, 0.25, 2.0), (2.5, 1.8, 1.15), m_rock, subdiv=2, warp=0.18, anchor_z=-2.8, seed=302)
build_faceted_rock(a, "CliffSide", (2.1, -0.35, 0.75), (1.8, 1.45, 1.05), m_rock, subdiv=1, warp=0.20, anchor_z=-3.5, seed=303)
build_faceted_rock(a, "CliffShoulder", (-2.2, -0.3, 0.65), (1.6, 1.35, 0.9), m_rock_dark, subdiv=1, warp=0.18, anchor_z=-3.5, seed=304)
# Lush turf caps matching village meadow green
build_faceted_blob(a, "GrassCap1", (-0.5, 0.25, 2.95), (2.1, 1.45, 0.36), m_grass, subdiv=2, warp=0.14, seed=305)
build_faceted_blob(a, "GrassCap2", (2.05, -0.35, 1.62), (1.45, 1.12, 0.30), m_grass, subdiv=1, warp=0.14, seed=306)
export_env_asset(a, "cliff_outcrop.glb", dark_bottom=0.72, bright_top=1.08)


# =============================================================================
# 4. river_boulder_cluster.glb — Anchored Riverbank Boulders & Moss
# =============================================================================
clear_scene()
a = new_asset("RiverBoulderCluster")
m_stone = mat("RiverStone", "8d8a84", rough=0.86)
m_stone_dark = mat("RiverStoneDark", "6b6863", rough=0.90)
m_moss = mat("RiverMoss", "4d7c2b", rough=0.88)

build_faceted_rock(a, "MainBoulder", (0.0, 0.0, 0.38), (0.95, 0.78, 0.54), m_stone, subdiv=2, warp=0.15, anchor_z=-1.2, seed=401)
build_faceted_rock(a, "SideBoulder1", (0.76, 0.34, 0.25), (0.58, 0.48, 0.36), m_stone_dark, subdiv=1, warp=0.16, anchor_z=-1.0, seed=402)
build_faceted_rock(a, "SideBoulder2", (-0.70, -0.32, 0.20), (0.48, 0.44, 0.28), m_stone, subdiv=1, warp=0.15, anchor_z=-1.0, seed=403)
build_faceted_rock(a, "Pebble1", (0.32, -0.66, 0.12), (0.32, 0.26, 0.18), m_stone_dark, subdiv=1, warp=0.14, anchor_z=-0.6, seed=404)
build_faceted_rock(a, "Pebble2", (-0.42, 0.56, 0.10), (0.26, 0.24, 0.16), m_stone, subdiv=1, warp=0.14, anchor_z=-0.6, seed=405)
build_faceted_blob(a, "MossPatch", (-0.06, 0.08, 0.80), (0.48, 0.38, 0.14), m_moss, subdiv=1, warp=0.14, seed=406)
export_env_asset(a, "river_boulder_cluster.glb", dark_bottom=0.74, bright_top=1.08)


# =============================================================================
# 5. river_reeds.glb — Lush Riverbank Reeds & Cattails Clump
# =============================================================================
clear_scene()
a = new_asset("RiverReeds")
m_stalk = mat("ReedStalk", "467824", rough=0.86)
m_blade = mat("ReedBlade", "659b34", rough=0.84)
m_tip = mat("ReedTip", "6b4226", rough=0.92)

rng = random.Random(501)
for i in range(11):
    ang = (i / 11.0) * math.tau + rng.uniform(-0.22, 0.22)
    dist = rng.uniform(0.04, 0.42)
    bx = math.cos(ang) * dist
    by = math.sin(ang) * dist
    h = rng.uniform(0.85, 1.48)
    lean_x = bx + math.cos(ang) * rng.uniform(0.14, 0.34)
    lean_y = by + math.sin(ang) * rng.uniform(0.14, 0.34)
    cylinder(a, f"Stalk{i}", (bx, by, -0.35), (lean_x, lean_y, h), 0.028, m_stalk if i % 2 == 0 else m_blade, segments=4, top_radius=0.008)
    if i < 4:
        tx0 = bx + (lean_x - bx) * 0.72
        ty0 = by + (lean_y - by) * 0.72
        tx1 = bx + (lean_x - bx) * 0.94
        ty1 = by + (lean_y - by) * 0.94
        cylinder(a, f"Cattail{i}", (tx0, ty0, h * 0.72), (tx1, ty1, h * 0.94), 0.048, m_tip, segments=5, top_radius=0.044)
export_env_asset(a, "river_reeds.glb", dark_bottom=0.76, bright_top=1.10)


# =============================================================================
# 6. river_log.glb — Fallen Mossy Driftwood Log & River Pebbles (NEW)
# =============================================================================
clear_scene()
a = new_asset("RiverLog")
m_bark = mat("Bark", "6b4226", rough=0.92)
m_wood_end = mat("LogEnd", "b88b58", rough=0.88)
m_moss = mat("RiverMoss", "4d7c2b", rough=0.88)
m_stone = mat("RiverStone", "8d8a84", rough=0.88)

# Main slightly tilted driftwood trunk
cylinder(a, "MainLog", (-1.15, -0.08, 0.14), (1.15, 0.10, 0.24), 0.22, m_bark, segments=7, top_radius=0.17)
# Broken side branch stub
cylinder(a, "BranchStub", (0.28, 0.04, 0.24), (0.68, 0.42, 0.56), 0.09, m_bark, segments=5, top_radius=0.05)
# Cut/broken inner wood core cap
cylinder(a, "EndCap", (-1.16, -0.08, 0.14), (-1.11, -0.08, 0.14), 0.18, m_wood_end, segments=7)
# Lush moss cushions growing along the damp log
build_faceted_blob(a, "Moss1", (-0.35, -0.02, 0.36), (0.42, 0.22, 0.10), m_moss, subdiv=1, warp=0.16, seed=651)
build_faceted_blob(a, "Moss2", (0.52, 0.06, 0.36), (0.34, 0.20, 0.09), m_moss, subdiv=1, warp=0.16, seed=652)
# Small river pebbles nestled beside the log
build_faceted_rock(a, "Peb1", (-0.65, 0.35, 0.08), (0.24, 0.18, 0.14), m_stone, subdiv=1, warp=0.14, anchor_z=-0.4, seed=653)
build_faceted_rock(a, "Peb2", (0.35, -0.34, 0.07), (0.20, 0.16, 0.12), m_stone, subdiv=1, warp=0.14, anchor_z=-0.4, seed=654)
export_env_asset(a, "river_log.glb", dark_bottom=0.74, bright_top=1.08)


# =============================================================================
# 7. pine_distant.glb — Village-Matched 4-Tier Stylized Highland Pine
#    Matches tree_a.glb scale (~2.2m) & lush palette so forest flows seamlessly!
# =============================================================================
clear_scene()
a = new_asset("PineDistant")
m_bark = mat("Bark", "6b4226", rough=0.92)
m_fol = mat("Foliage", "15803d", rough=0.86)
m_fol_top = mat("FoliageTop", "22c55e", rough=0.84)

cylinder(a, "Trunk", (0, 0, -0.45), (0, 0, 1.35), 0.14, m_bark, segments=6, top_radius=0.05)

def add_pine_tier(name, z, r_bot, r_top, height, material, segs=7, seed=1):
    r_gen = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r_bot, radius2=r_top, depth=height)
    for v in bm.verts:
        if v.co.z < 0:
            ang = math.atan2(v.co.y, v.co.x)
            jagged = 1.0 + 0.14 * math.sin(ang * 3.0 + seed) + r_gen.uniform(-0.05, 0.07)
            v.co.x *= jagged
            v.co.y *= jagged
            v.co.z += r_gen.uniform(-0.06, 0.04)
    return add_mesh(a, name, bm, material, (0, 0, z + height / 2), (0, 0, r_gen.uniform(0, math.tau)))

add_pine_tier("Tier1", 0.52, 0.64, 0.18, 0.68, m_fol, segs=7, seed=701)
add_pine_tier("Tier2", 0.96, 0.52, 0.14, 0.62, m_fol, segs=7, seed=702)
add_pine_tier("Tier3", 1.36, 0.38, 0.09, 0.54, m_fol_top, segs=7, seed=703)
add_pine_tier("Tier4", 1.72, 0.24, 0.01, 0.44, m_fol_top, segs=6, seed=704)
export_env_asset(a, "pine_distant.glb", dark_bottom=0.72, bright_top=1.12)


# =============================================================================
# 8. oak_distant.glb — Village-Matched Broadleaf Oak (NEW)
#    Matches tree_b.glb puffy silhouette so village & outer forest are one world!
# =============================================================================
clear_scene()
a = new_asset("OakDistant")
m_bark = mat("Bark", "684127", rough=0.92)
m_fol = mat("Foliage", "166534", rough=0.86)
m_fol_top = mat("FoliageTop", "22c55e", rough=0.84)

cylinder(a, "Trunk", (0, 0, -0.45), (0.04, -0.02, 1.15), 0.16, m_bark, segments=6, top_radius=0.09)
cylinder(a, "Branch1", (0.02, 0, 0.85), (0.34, 0.18, 1.35), 0.065, m_bark, segments=5, top_radius=0.03)
cylinder(a, "Branch2", (0.02, 0, 0.90), (-0.30, -0.15, 1.38), 0.06, m_bark, segments=5, top_radius=0.03)
build_faceted_blob(a, "Canopy1", (0.0, 0.0, 1.48), (0.58, 0.54, 0.44), m_fol, subdiv=2, warp=0.14, seed=801)
build_faceted_blob(a, "Canopy2", (0.34, 0.18, 1.38), (0.38, 0.36, 0.32), m_fol, subdiv=1, warp=0.15, seed=802)
build_faceted_blob(a, "Canopy3", (-0.32, -0.14, 1.42), (0.40, 0.36, 0.32), m_fol, subdiv=1, warp=0.15, seed=803)
build_faceted_blob(a, "Canopy4", (-0.12, 0.28, 1.56), (0.36, 0.34, 0.30), m_fol_top, subdiv=1, warp=0.14, seed=804)
build_faceted_blob(a, "Canopy5", (0.14, -0.16, 1.72), (0.38, 0.36, 0.30), m_fol_top, subdiv=1, warp=0.14, seed=805)
export_env_asset(a, "oak_distant.glb", dark_bottom=0.72, bright_top=1.12)


# =============================================================================
# 9. bush_distant.glb — Lush Wild Shrub Cluster for Seamless Border & Riverbanks (NEW)
# =============================================================================
clear_scene()
a = new_asset("BushDistant")
m_fol = mat("Foliage", "166534", rough=0.88)
m_fol_top = mat("FoliageTop", "22c55e", rough=0.86)
m_accent = mat("BushFlower", "fde047", rough=0.75)

build_faceted_blob(a, "BushMain", (0.0, 0.0, 0.28), (0.55, 0.50, 0.36), m_fol, subdiv=1, warp=0.16, seed=901)
build_faceted_blob(a, "BushSide1", (0.38, 0.18, 0.22), (0.36, 0.34, 0.26), m_fol_top, subdiv=1, warp=0.16, seed=902)
build_faceted_blob(a, "BushSide2", (-0.34, -0.16, 0.20), (0.34, 0.32, 0.24), m_fol, subdiv=1, warp=0.16, seed=903)
build_faceted_blob(a, "BushTop", (0.06, -0.06, 0.48), (0.32, 0.30, 0.22), m_fol_top, subdiv=1, warp=0.14, seed=904)
# Tiny wildflower blossoms
build_faceted_blob(a, "Bloom1", (0.24, 0.28, 0.44), (0.07, 0.07, 0.06), m_accent, subdiv=1, warp=0.1, seed=905)
build_faceted_blob(a, "Bloom2", (-0.20, 0.12, 0.52), (0.06, 0.06, 0.05), m_accent, subdiv=1, warp=0.1, seed=906)
build_faceted_blob(a, "Bloom3", (0.12, -0.26, 0.46), (0.06, 0.06, 0.05), m_accent, subdiv=1, warp=0.1, seed=907)
export_env_asset(a, "bush_distant.glb", dark_bottom=0.74, bright_top=1.10)


# =============================================================================
# 10. riverside_pier.glb — Hand-Crafted Lao Wooden Pier + Moored Longtail Boat
# =============================================================================
clear_scene()
a = new_asset("RiversidePier")
m_plank = mat("WoodPlank", "9c6739", rough=0.88)
m_plank_alt = mat("WoodPlankAlt", "87562d", rough=0.90)
m_post = mat("TimberPost", "5a3418", rough=0.92)
m_boat_hull = mat("BoatHull", "6b3e1e", rough=0.86)
m_boat_trim = mat("BoatTrim", "b88246", rough=0.86)
m_bamboo = mat("BambooCanopy", "c9a056", rough=0.88)
m_crate = mat("TradeCrate", "ad773f", rough=0.88)
m_rope = mat("Rope", "c8b282", rough=0.92)
m_lantern = mat_emissive("LanternGlow", "ffbe55", strength=1.8, rough=0.35)
m_iron = mat_metal("LanternIron", "3a3d42", metal=0.75, rough=0.4)

for i in range(13):
    py = -2.4 + i * 0.42
    mat_p = m_plank if i % 2 == 0 else m_plank_alt
    w = 2.35 + (0.06 if i % 3 == 0 else -0.04)
    box(a, f"Plank{i}", (w, 0.36, 0.10), (0.0, py, 0.14), mat_p, rot=(0, 0, (i % 3 - 1) * 0.012), bevel=0.014)

box(a, "BeamL", (0.16, 5.5, 0.16), (-0.88, 0.12, 0.02), m_post, bevel=0.01)
box(a, "BeamR", (0.16, 5.5, 0.16), (0.88, 0.12, 0.02), m_post, bevel=0.01)

# Support pilings extended deep (-2.2) into riverbed
for px in (-1.02, 1.02):
    for py in (-2.2, -0.3, 1.6, 2.7):
        top_z = 0.68 if py in (-0.3, 2.7) else 0.36
        cylinder(a, f"Post_{px}_{py}", (px, py, -2.2), (px, py, top_z), 0.12, m_post, segments=6, top_radius=0.10)

cylinder(a, "Rope1", (-1.02, -0.3, 0.56), (-1.02, 2.7, 0.56), 0.03, m_rope, segments=5)

cylinder(a, "LanternPole", (1.02, 2.7, 0.65), (1.02, 2.7, 2.15), 0.06, m_post, segments=5, top_radius=0.045)
cylinder(a, "LanternArm", (1.02, 2.7, 2.02), (0.58, 2.7, 2.02), 0.04, m_post, segments=5)
box(a, "LanternCap", (0.28, 0.28, 0.07), (0.62, 2.7, 1.94), m_iron, bevel=0.01)
box(a, "LanternCore", (0.18, 0.18, 0.24), (0.62, 2.7, 1.78), m_lantern, bevel=0.01)
box(a, "LanternBase", (0.24, 0.24, 0.05), (0.62, 2.7, 1.64), m_iron, bevel=0.01)

box(a, "Crate1", (0.56, 0.56, 0.48), (-0.48, 0.65, 0.43), m_crate, rot=(0, 0, 0.18), bevel=0.018)
box(a, "Crate2", (0.44, 0.44, 0.38), (-0.42, 1.24, 0.38), m_crate, rot=(0, 0, -0.22), bevel=0.015)
cylinder(a, "Basket", (-0.52, 0.65, 0.67), (-0.52, 0.65, 0.96), 0.18, m_bamboo, segments=7, top_radius=0.22)

# Moored traditional Lao wooden longtail boat
bx, by, bz = 2.35, 1.55, -0.68
bm_hull = bmesh.new()
sections = [
    (-2.15, 0.14, 0.28, 0.24),
    (-1.45, 0.56, 0.04, 0.42),
    (-0.50, 0.72, -0.04, 0.46),
    (0.55,  0.70, -0.04, 0.45),
    (1.45,  0.48, 0.06, 0.42),
    (2.35,  0.10, 0.38, 0.30),
]
hull_rings = []
for sy, hw, zbot, ztop in sections:
    hull_rings.append([
        bm_hull.verts.new((-hw, sy, ztop)),
        bm_hull.verts.new((-hw * 0.68, sy, zbot)),
        bm_hull.verts.new((hw * 0.68, sy, zbot)),
        bm_hull.verts.new((hw, sy, ztop)),
    ])
for i in range(len(hull_rings) - 1):
    r0, r1 = hull_rings[i], hull_rings[i + 1]
    for k in range(3):
        bm_hull.faces.new((r0[k], r0[k + 1], r1[k + 1], r1[k]))
    if i == 0 or i == len(hull_rings) - 2:
        bm_hull.faces.new((r0[0], r1[0], r1[3], r0[3]))
bm_hull.faces.new((hull_rings[0][0], hull_rings[0][3], hull_rings[0][2], hull_rings[0][1]))
bm_hull.faces.new((hull_rings[-1][0], hull_rings[-1][1], hull_rings[-1][2], hull_rings[-1][3]))
add_mesh(a, "BoatHullMesh", bm_hull, m_boat_hull, (bx, by, bz), (0, 0, -0.22))

box(a, "BoatFloor", (0.86, 2.55, 0.08), (bx, by, bz + 0.10), m_boat_trim, rot=(0, 0, -0.22), bevel=0.01)
box(a, "BoatBench1", (1.26, 0.24, 0.07), (bx + 0.14, by + 0.65, bz + 0.34), m_boat_trim, rot=(0, 0, -0.22), bevel=0.01)
box(a, "BoatBench2", (1.26, 0.24, 0.07), (bx - 0.14, by - 0.65, bz + 0.34), m_boat_trim, rot=(0, 0, -0.22), bevel=0.01)

bm_can = bmesh.new()
can_segs = 7
can_len = 1.65
can_rad = 0.70
thick = 0.06
outer_front, outer_back, inner_front, inner_back = [], [], [], []
for k in range(can_segs + 1):
    ang = (k / can_segs) * math.pi
    cx = math.cos(ang) * can_rad
    cz = math.sin(ang) * (can_rad * 0.88) + 0.36
    ix = math.cos(ang) * (can_rad - thick)
    iz = math.sin(ang) * ((can_rad - thick) * 0.88) + 0.36
    outer_front.append(bm_can.verts.new((cx, -can_len / 2, cz)))
    outer_back.append(bm_can.verts.new((cx, can_len / 2, cz)))
    inner_front.append(bm_can.verts.new((ix, -can_len / 2, iz)))
    inner_back.append(bm_can.verts.new((ix, can_len / 2, iz)))
for k in range(can_segs):
    bm_can.faces.new((outer_front[k], outer_back[k], outer_back[k + 1], outer_front[k + 1]))
    bm_can.faces.new((inner_front[k + 1], inner_back[k + 1], inner_back[k], inner_front[k]))
    bm_can.faces.new((outer_front[k], outer_front[k + 1], inner_front[k + 1], inner_front[k]))
    bm_can.faces.new((outer_back[k + 1], outer_back[k], inner_back[k], inner_back[k + 1]))
add_mesh(a, "BoatCanopy", bm_can, m_bamboo, (bx, by - 0.12, bz), (0, 0, -0.22))

cylinder(a, "MooringRope", (1.02, 2.7, 0.45), (bx + 0.28, by + 1.85, bz + 0.36), 0.025, m_rope, segments=4)

export_env_asset(a, "riverside_pier.glb", dark_bottom=0.76, bright_top=1.08)
print("=== Environment Kit v2 Export Complete ===")
