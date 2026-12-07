"""Blender River & Waterfall Detail Kit for Village Survival (Lao Highland River Valley).

Follows blender-skills pipeline (environment-artist + stylized-style + isometric-style
+ asset-optimization + export-pipeline + qa-review).

Generates 5 stylized GLB assets in public/models/environment/:
  1. waterfall_cliff_gorge.glb - Terraced limestone waterfall gorge with water chute, mossy ledges & pines
  2. river_lily_cluster.glb    - Floating notched lily pads & pink/cream lotus blossoms
  3. river_pebble_bank.glb     - Wet smooth river pebbles, cobbles & moss-capped bank stones
  4. river_willow_bamboo.glb   - Graceful Lao riverbank bamboo clump overhanging the water
  5. river_fishing_trap.glb    - Traditional Lao woven bamboo fish trap ('xai') & mooring stakes

Run with:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python art/blender/build_river_details.py
"""
import math
import os
import random
import bmesh
import bpy

ROOT = r"D:\developer\game\village-survival"
exec(open(os.path.join(ROOT, "art", "blender", "common.py"), encoding="utf-8").read())

OUT = os.path.join(ROOT, "public", "models", "environment")


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def export_river_asset(asset, filename, dark_bottom=0.76, bright_top=1.10):
    """Merge by material, apply transforms, clean normals, paint AO & export GLB (+Y Up)."""
    col, _ = asset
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
        merged.name = f"SM_River_{col.name}_{mname}"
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

        paint_ao_gradient(merged.data, dark_bottom=dark_bottom, bright_top=bright_top, noise=0.024)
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


def add_sculpted_rock(asset, name, center, scale_xyz, material, seed=1, subdivs=1, rot=(0, 0, 0)):
    """Create a crisp low-poly faceted rock with organic asymmetry via bmesh."""
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivs, radius=1.0)
    for v in bm.verts:
        nx = v.co.x * scale_xyz[0]
        ny = v.co.y * scale_xyz[1]
        nz = v.co.z * scale_xyz[2]
        if nz < 0:
            nz *= 0.72
        strata = 1.0 + 0.08 * math.sin(nz * 2.4 + seed)
        jitter = rng.uniform(0.88, 1.13)
        v.co.x = nx * jitter * strata
        v.co.y = ny * jitter * strata
        v.co.z = nz * rng.uniform(0.92, 1.08)
    return add_mesh(asset, name, bm, material, center, rot)


def add_cone_mesh(asset, name, center, radius, height, material, segs=7, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=radius, radius2=0.0, depth=height)
    return add_mesh(asset, name, bm, material, center, rot)


def add_mini_pine(asset, name, base, height, mat_trunk, mat_leaf):
    """Small stylized highland pine perched on cliff ledges."""
    cx, cy, cz = base
    cylinder(asset, f"{name}_trunk", (cx, cy, cz), (cx, cy, cz + height * 0.45), 0.14, mat_trunk, segments=6)
    for idx, (z_frac, rad, ch) in enumerate([(0.36, 0.95, 1.35), (0.60, 0.72, 1.15), (0.82, 0.48, 0.95)]):
        add_cone_mesh(
            asset,
            f"{name}_tier_{idx}",
            (cx, cy, cz + height * z_frac + ch * 0.3),
            rad * (height / 3.4),
            ch * (height / 3.4),
            mat_leaf,
            segs=7,
        )


def add_craggy_peak(asset, name, center, base_r, height, mat_rock, mat_snow, mat_grass, seed=1):
    """Build a sharp faceted low-poly alpine peak with warm craggy ridges, green base & snow cap."""
    rng = random.Random(seed)
    segs = 11
    rings = 5
    cx, cy, cz = center

    # Precompute angular ridge spurs so vertical ridges read crisply like Reference 1
    spurs = [0.78 + 0.36 * abs(math.sin(i * 2.3 + seed)) + rng.uniform(-0.08, 0.08) for i in range(segs)]

    ring_verts = []
    for r_idx in range(rings):
        t = r_idx / (rings - 1)  # 0 = base, 1 = near peak
        rad = base_r * (1.0 - t * 0.84)
        z = cz + height * (t ** 1.08)
        pts = []
        for s in range(segs):
            ang = (s / segs) * math.tau + t * 0.14
            r_local = rad * spurs[s] * rng.uniform(0.93, 1.07)
            pts.append((cx + math.cos(ang) * r_local, cy + math.sin(ang) * r_local, z + rng.uniform(-0.25, 0.25)))
        ring_verts.append(pts)
    apex = (cx + rng.uniform(-0.3, 0.3), cy + rng.uniform(-0.3, 0.3), cz + height)

    # Split bands into grass skirt (ring 0->1), craggy rock (ring 1->3), snow/limestone peak (ring 3->apex)
    def build_band(band_name, r_start, r_end, material, to_apex=False):
        bm = bmesh.new()
        rows = []
        for r_idx in range(r_start, r_end + 1):
            rows.append([bm.verts.new(p) for p in ring_verts[r_idx]])
        for ri in range(len(rows) - 1):
            for s in range(segs):
                sn = (s + 1) % segs
                bm.faces.new((rows[ri][s], rows[ri][sn], rows[ri + 1][sn], rows[ri + 1][s]))
        if to_apex:
            top_v = bm.verts.new(apex)
            last = rows[-1]
            for s in range(segs):
                sn = (s + 1) % segs
                bm.faces.new((last[s], last[sn], top_v))
        add_mesh(asset, band_name, bm, material, (0, 0, 0))

    build_band(f"{name}_grass", 0, 1, mat_grass)
    build_band(f"{name}_rock", 1, 3, mat_rock)
    build_band(f"{name}_peak", 3, 4, mat_snow, to_apex=True)


def add_hex_column(asset, name, center, radius, height, material, seed=1, mat_moss=None):
    """Chunky hexagonal stepped basalt/limestone cliff column inspired by Reference 2."""
    rng = random.Random(seed)
    bm = bmesh.new()
    segs = 6
    bot = []
    top = []
    for s in range(segs):
        ang = (s / segs) * math.tau + rng.uniform(-0.08, 0.08)
        r_b = radius * rng.uniform(0.92, 1.12)
        r_t = radius * rng.uniform(0.84, 1.04)
        bot.append(bm.verts.new((math.cos(ang) * r_b, math.sin(ang) * r_b, -0.6)))
        top.append(bm.verts.new((math.cos(ang) * r_t, math.sin(ang) * r_t, height + rng.uniform(-0.18, 0.18))))
    for s in range(segs):
        sn = (s + 1) % segs
        bm.faces.new((bot[s], bot[sn], top[sn], top[s]))
    bm.faces.new(top)
    add_mesh(asset, name, bm, material, center, (rng.uniform(-0.06, 0.06), rng.uniform(-0.06, 0.06), rng.uniform(0, math.tau)))

    if mat_moss is not None:
        add_sculpted_rock(
            asset,
            f"{name}_moss",
            (center[0], center[1], center[2] + height + 0.08),
            (radius * 0.85, radius * 0.85, 0.28),
            mat_moss,
            seed=seed + 50,
            subdivs=1,
        )


def add_bush_cluster(asset, name, center, scale, mat_foliage, seed=1):
    """Puffy stylized multi-lobe shrub (golden-yellow or bright lime-green)."""
    rng = random.Random(seed)
    for i in range(3):
        ox = (i - 1) * 0.42 * scale + rng.uniform(-0.12, 0.12)
        oy = rng.uniform(-0.28, 0.28) * scale
        oz = (0.35 + (0.18 if i == 1 else 0.0)) * scale
        r = (0.58 if i == 1 else 0.44) * scale
        add_sculpted_rock(asset, f"{name}_{i}", (center[0] + ox, center[1] + oy, center[2] + oz), (r, r, r * 0.92), mat_foliage, seed=seed + i * 7, subdivs=1)


def add_hanging_vine(asset, name, top_loc, length, material, seed=1):
    """Draping low-poly moss/ivy vine hanging down a rocky cliff column."""
    rng = random.Random(seed)
    segs = 4
    tx, ty, tz = top_loc
    for i in range(segs):
        t = (i + 0.5) / segs
        w = (0.28 - t * 0.10) * rng.uniform(0.85, 1.15)
        h = (length / segs) * 1.15
        ox = rng.uniform(-0.08, 0.08)
        oy = -0.05 * i
        add_sculpted_rock(
            asset,
            f"{name}_{i}",
            (tx + ox, ty + oy, tz - t * length),
            (w, 0.12, h * 0.52),
            material,
            seed=seed + i * 11,
            subdivs=1,
        )


def build_waterfall_cliff_gorge():
    """Sculpted hexagonal basalt cliff gorge, lip boulders, hanging vines & rock splitter embedded into the mountain."""
    reset_scene()
    asset = new_asset("WaterfallCliffGorge")

    mat_rock = mat("CliffRock", "726a5e", rough=0.90)       # Warm stratified limestone rock
    mat_column = mat("ColumnStone", "9e8664", rough=0.88)   # Sunlit sandstone/basalt columns
    mat_wet = mat("WetSlate", "4b5254", rough=0.58)         # Wet blue-slate inner chute rock
    mat_grass = mat("MossCap", "5aa426", rough=0.88)        # Lush emerald moss ledges
    mat_vine = mat("CliffVine", "3b8022", rough=0.86)       # Hanging cliff vines & ferns
    mat_trunk = mat("PineTrunk", "5b3c24", rough=0.92)
    mat_pine = mat("PineLeaf", "265e22", rough=0.86)
    mat_gold = mat("GoldBush", "e3b62d", rough=0.82)
    mat_lime = mat("LimeBush", "7ab82e", rough=0.84)
    mat_pebble = mat("PaleBoulder", "c9c3b6", rough=0.76)

    # Note: Blender +Y becomes Three.js -Z (north/into mountain); Blender -Y becomes Three.js +Z (south/toward river)
    # 1. Recessed wet cliff headwall kept BELOW the upper water crest (z<=10.0) so NO dark dome sticks over the top!
    add_sculpted_rock(asset, "upper_headwall", (0.0, 4.4, 5.4), (5.8, 2.4, 4.4), mat_wet, seed=41, subdivs=2)
    add_sculpted_rock(asset, "lower_ledge_wall", (0.0, 0.1, 1.25), (4.6, 2.1, 1.75), mat_wet, seed=42, subdivs=1)

    # 2. Central hexagonal rock splitter pillar seated solidly on a mossy mid-basin boulder (no dark hole underneath!)
    add_hex_column(asset, "splitter_pillar", (0.85, 2.35, 2.95), 1.12, 7.45, mat_column, seed=51, mat_moss=mat_grass)
    add_sculpted_rock(asset, "splitter_seat", (0.85, 1.85, 3.05), (1.42, 1.28, 0.95), mat_rock, seed=52, subdivs=1)
    add_sculpted_rock(asset, "splitter_moss", (0.85, 1.65, 3.65), (0.88, 0.72, 0.25), mat_grass, seed=53, subdivs=1)

    # 3. Natural lip boulders along the mid-basin spill edge (breaks up any straight horizontal edge!)
    mid_lip_boulders = [
        (-3.45, -0.75, 3.15, (0.95, 0.82, 0.65), mat_rock, 111),
        (3.55, -0.72, 3.12, (0.98, 0.84, 0.68), mat_rock, 112),
        (-2.65, -0.95, 2.98, (0.58, 0.52, 0.44), mat_pebble, 113),
        (2.75, -0.92, 2.96, (0.62, 0.50, 0.45), mat_pebble, 114),
        (0.55, -0.98, 2.86, (0.52, 0.44, 0.36), mat_wet, 115),
    ]
    for idx, (bx, by, bz, sc, bm_m, sd) in enumerate(mid_lip_boulders):
        add_sculpted_rock(asset, f"mid_lip_rock_{idx}", (bx, by, bz), sc, bm_m, seed=sd, subdivs=1)

    # 4. Stepped hexagonal basalt/limestone gorge columns stepping smoothly into the flanking continuous mountain slopes
    west_cols = [
        (-4.5, 3.4, 0.0, 1.85, 10.6, 61, True),
        (-5.5, 1.2, 0.0, 1.80, 8.2, 62, True),
        (-5.0, -1.2, 0.0, 1.65, 5.4, 63, True),
        (-4.4, -3.2, 0.0, 1.40, 3.2, 64, True),
        (-7.4, 1.8, 0.0, 2.25, 9.0, 65, True),
        (-7.2, -0.8, 0.0, 2.00, 5.8, 66, True),
    ]
    for idx, (cx, cy, cz, rad, h, sd, moss) in enumerate(west_cols):
        add_hex_column(asset, f"w_col_{idx}", (cx, cy, cz), rad, h, mat_column if idx % 2 == 0 else mat_rock, seed=sd, mat_moss=mat_grass if moss else None)

    east_cols = [
        (4.6, 3.3, 0.0, 1.80, 10.2, 71, True),
        (5.5, 1.0, 0.0, 1.75, 7.8, 72, True),
        (4.9, -1.3, 0.0, 1.60, 5.1, 73, True),
        (4.3, -3.3, 0.0, 1.40, 3.0, 74, True),
        (7.3, 1.6, 0.0, 2.20, 8.6, 75, True),
        (7.1, -0.9, 0.0, 1.95, 5.5, 76, True),
    ]
    for idx, (cx, cy, cz, rad, h, sd, moss) in enumerate(east_cols):
        add_hex_column(asset, f"e_col_{idx}", (cx, cy, cz), rad, h, mat_column if idx % 2 == 0 else mat_rock, seed=sd, mat_moss=mat_grass if moss else None)

    # 5. Hanging emerald moss/ivy vines draping down the front faces of the rocky gorge columns!
    vine_specs = [
        (-4.2, 1.7, 10.2, 2.8, 121),
        (-5.2, -0.5, 7.9, 2.4, 122),
        (-4.6, -2.7, 5.1, 1.9, 123),
        (0.75, 1.25, 10.1, 2.6, 124),
        (4.3, 1.6, 9.8, 2.7, 125),
        (5.1, -0.6, 7.5, 2.2, 126),
        (4.4, -2.8, 4.8, 1.8, 127),
    ]
    for idx, (vx, vy, vz, vlen, sd) in enumerate(vine_specs):
        add_hanging_vine(asset, f"cliff_vine_{idx}", (vx, vy, vz), vlen, mat_vine, seed=sd)

    # 6. Pale sculpted river boulders in the lower plunge pool & rapids (seated at sunken river level z=-0.9..0.1)
    pale_boulders = [
        (-3.6, -4.4, -0.35, (1.45, 1.22, 0.92), 81),
        (3.5, -4.6, -0.32, (1.50, 1.25, 0.96), 82),
        (-2.1, -5.6, -0.62, (0.92, 0.78, 0.62), 83),
        (2.2, -5.4, -0.60, (0.98, 0.80, 0.64), 84),
        (-0.3, -6.2, -0.82, (0.62, 0.54, 0.42), 85),
    ]
    for idx, (bx, by, bz, sc, sd) in enumerate(pale_boulders):
        add_sculpted_rock(asset, f"pale_boulder_{idx}", (bx, by, bz), sc, mat_pebble, seed=sd, subdivs=1)

    # 7. Tall highland pines framing the rocky gorge walls & upper ledges
    pines = [
        (-8.6, 2.0, 8.6, 4.6),
        (-6.2, 3.4, 10.4, 4.0),
        (-7.8, -1.2, 5.6, 4.2),
        (-6.4, -3.8, 0.8, 4.4),
        (8.4, 1.8, 8.2, 4.5),
        (6.0, 3.3, 10.0, 3.9),
        (7.6, -1.4, 5.3, 4.1),
        (6.2, -3.6, 0.8, 4.3),
    ]
    for idx, (px, py, pz, ph) in enumerate(pines):
        add_mini_pine(asset, f"pine_{idx}", (px, py, pz), ph, mat_trunk, mat_pine)

    # 8. Golden-yellow & bright-lime flowering shrubs nestled around the gorge base & ledges
    bushes = [
        (-5.8, -3.4, 0.3, 1.30, mat_gold, 91),
        (-7.8, -2.6, 0.6, 1.35, mat_lime, 92),
        (-5.2, -5.2, 0.15, 1.15, mat_gold, 93),
        (5.6, -3.2, 0.3, 1.30, mat_gold, 95),
        (7.6, -2.4, 0.6, 1.35, mat_lime, 96),
        (5.0, -5.0, 0.15, 1.15, mat_lime, 97),
        (-6.6, 1.6, 6.2, 1.05, mat_gold, 99),
        (6.5, 1.5, 5.8, 1.05, mat_gold, 100),
    ]
    for idx, (bx, by, bz, sc, bm_mat, sd) in enumerate(bushes):
        add_bush_cluster(asset, f"bush_{idx}", (bx, by, bz), sc, bm_mat, seed=sd)

    export_river_asset(asset, "waterfall_cliff_gorge.glb", dark_bottom=0.78, bright_top=1.10)


def build_river_lily_cluster():
    """Floating stylized lily pads with pink & cream lotus blossoms for calm river edges."""
    reset_scene()
    asset = new_asset("RiverLilyCluster")

    mat_pad_a = mat("LilyPadA", "2e7429", rough=0.65)
    mat_pad_b = mat("LilyPadB", "3d8c30", rough=0.62)
    mat_petal = mat("LotusPetal", "f49ec0", rough=0.55)
    mat_core = mat("LotusCore", "facc3c", rough=0.60)

    pads = [
        (0.0, 0.0, 0.34, 0.4, mat_pad_a, True),
        (0.42, 0.22, 0.27, 2.1, mat_pad_b, False),
        (-0.36, 0.26, 0.25, 4.3, mat_pad_b, False),
        (0.18, -0.38, 0.29, 5.2, mat_pad_a, True),
        (-0.42, -0.22, 0.22, 1.3, mat_pad_a, False),
    ]

    for idx, (px, py, rad, rot_z, pad_mat, has_flower) in enumerate(pads):
        bm = bmesh.new()
        center_v = bm.verts.new((0.0, 0.0, 0.03))
        segs = 9
        ring = []
        for i in range(segs):
            ang = 0.28 + (i / (segs - 1)) * (math.tau - 0.56)
            ring.append(bm.verts.new((math.cos(ang) * rad, math.sin(ang) * rad, 0.04)))
        for i in range(segs - 1):
            bm.faces.new((center_v, ring[i], ring[i + 1]))
        add_mesh(asset, f"pad_{idx}", bm, pad_mat, (px, py, 0.0), (0.0, 0.0, rot_z))

        if has_flower:
            for p_i in range(6):
                ang = (p_i / 6) * math.tau + rot_z
                add_cone_mesh(
                    asset,
                    f"petal_{idx}_{p_i}",
                    (px + math.cos(ang) * 0.075, py + math.sin(ang) * 0.075, 0.095),
                    0.055,
                    0.13,
                    mat_petal,
                    segs=5,
                    rot=(math.sin(ang) * 0.55, -math.cos(ang) * 0.55, ang),
                )
            add_sculpted_rock(asset, f"core_{idx}", (px, py, 0.095), (0.055, 0.055, 0.045), mat_core, seed=90 + idx, subdivs=1)

    export_river_asset(asset, "river_lily_cluster.glb", dark_bottom=0.88, bright_top=1.08)


def build_river_pebble_bank():
    """Smooth wet river pebbles, stepping cobbles & mossy stones hugging the riverbank."""
    reset_scene()
    asset = new_asset("RiverPebbleBank")

    mat_pebble_a = mat("PebbleWetA", "5f6260", rough=0.52)
    mat_pebble_b = mat("PebbleWarmB", "7d7362", rough=0.68)
    mat_moss = mat("BankMoss", "4a782f", rough=0.88)

    specs = [
        (0.0, 0.0, 0.06, (0.42, 0.32, 0.22), mat_pebble_a, 101),
        (0.46, 0.18, 0.04, (0.30, 0.24, 0.16), mat_pebble_b, 102),
        (-0.42, 0.24, 0.05, (0.34, 0.26, 0.18), mat_pebble_b, 103),
        (0.22, -0.34, 0.03, (0.24, 0.20, 0.14), mat_pebble_a, 104),
        (-0.28, -0.28, 0.04, (0.28, 0.22, 0.15), mat_pebble_a, 105),
        (0.68, -0.14, 0.02, (0.20, 0.16, 0.11), mat_pebble_b, 106),
        (-0.62, -0.06, 0.03, (0.22, 0.18, 0.12), mat_pebble_a, 107),
    ]
    for idx, (x, y, z, sc, m, sd) in enumerate(specs):
        add_sculpted_rock(asset, f"pebble_{idx}", (x, y, z), sc, m, seed=sd, subdivs=1)
    add_sculpted_rock(asset, "pebble_moss", (0.04, 0.02, 0.21), (0.24, 0.18, 0.08), mat_moss, seed=108, subdivs=1)

    export_river_asset(asset, "river_pebble_bank.glb", dark_bottom=0.78, bright_top=1.08)


def build_river_willow_bamboo():
    """Graceful Lao riverbank bamboo clump overhanging the water."""
    reset_scene()
    asset = new_asset("RiverWillowBamboo")

    mat_culm = mat("BambooCulm", "749438", rough=0.68)
    mat_node = mat("BambooNode", "526e28", rough=0.76)
    mat_leaf = mat("BambooLeaf", "3b822e", rough=0.82)

    culm_specs = [
        (0.0, 0.0, 2.75, 0.22, 0.15),
        (0.20, 0.12, 2.35, 0.34, 0.45),
        (-0.18, 0.15, 2.45, -0.26, 0.32),
        (0.14, -0.18, 2.05, 0.28, -0.28),
        (-0.16, -0.14, 1.85, -0.20, -0.35),
    ]

    for c_idx, (bx, by, height, lean_x, lean_y) in enumerate(culm_specs):
        segs = 5
        prev = (bx, by, -0.15)
        for s in range(1, segs + 1):
            t = s / segs
            curve = t * t
            nx = bx + lean_x * curve * height * 0.45
            ny = by + lean_y * curve * height * 0.45
            nz = t * height
            rad_bot = 0.055 * (1.0 - (s - 1) / segs * 0.42)
            rad_top = 0.055 * (1.0 - t * 0.42)

            cylinder(asset, f"culm_{c_idx}_{s}", prev, (nx, ny, nz), rad_bot, mat_culm, segments=6, top_radius=rad_top)
            cylinder(
                asset,
                f"node_{c_idx}_{s}",
                (nx, ny, nz - 0.018),
                (nx, ny, nz + 0.018),
                rad_top * 1.28,
                mat_node,
                segments=6,
            )

            if s >= 4:
                for l_i in range(3):
                    ang = c_idx * 1.4 + s * 2.1 + l_i * 2.1
                    lx = nx + math.cos(ang) * 0.26
                    ly = ny + math.sin(ang) * 0.26
                    lz = nz + 0.06
                    add_sculpted_rock(
                        asset,
                        f"leaf_{c_idx}_{s}_{l_i}",
                        (lx, ly, lz),
                        (0.32, 0.14, 0.12),
                        mat_leaf,
                        seed=200 + c_idx * 10 + s * 3 + l_i,
                        subdivs=1,
                        rot=(0.25, 0.15, ang),
                    )
            prev = (nx, ny, nz)

    export_river_asset(asset, "river_willow_bamboo.glb", dark_bottom=0.76, bright_top=1.12)


def build_river_fishing_trap():
    """Traditional Lao woven bamboo fish trap ('xai') moored with wooden stakes in shallow water."""
    reset_scene()
    asset = new_asset("RiverFishingTrap")

    mat_bamboo = mat("WovenBamboo", "a88446", rough=0.84)
    mat_binding = mat("RattanBind", "58391f", rough=0.90)
    mat_stake = mat("WetStake", "4a3422", rough=0.92)

    cylinder(asset, "trap_body", (-0.42, -0.08, 0.11), (0.44, 0.09, 0.22), 0.24, mat_bamboo, segments=8, top_radius=0.18)
    cylinder(asset, "trap_tail", (-0.78, -0.15, 0.08), (-0.40, -0.08, 0.11), 0.04, mat_bamboo, segments=8, top_radius=0.23)

    for idx, t in enumerate([0.2, 0.5, 0.8]):
        px = -0.42 + t * 0.86
        py = -0.08 + t * 0.17
        pz = 0.11 + t * 0.11
        cylinder(
            asset,
            f"bind_{idx}",
            (px - 0.025, py - 0.005, pz - 0.003),
            (px + 0.025, py + 0.005, pz + 0.003),
            0.255 - t * 0.04,
            mat_binding,
            segments=8,
        )

    cylinder(asset, "stake_1", (0.16, 0.28, -0.25), (0.22, 0.22, 0.72), 0.048, mat_stake, segments=6, top_radius=0.036)
    cylinder(asset, "stake_2", (-0.24, -0.28, -0.25), (-0.18, -0.20, 0.66), 0.045, mat_stake, segments=6, top_radius=0.034)

    export_river_asset(asset, "river_fishing_trap.glb", dark_bottom=0.76, bright_top=1.08)


if __name__ == "__main__":
    build_waterfall_cliff_gorge()
    build_river_lily_cluster()
    build_river_pebble_bank()
    build_river_willow_bamboo()
    build_river_fishing_trap()
    print("[DONE] River & Waterfall Detail Kit exported cleanly.")
