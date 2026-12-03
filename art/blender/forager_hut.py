"""Builds the forager hut (level 1 and level 2).

Run inside Blender:  exec(open(r".../art/blender/forager_hut.py", encoding="utf-8").read())
"""
exec(open(r"D:\developer\game\village-survival\art\blender\common.py", encoding="utf-8").read())


def forager_hut_level(level):
    """A forest hut with berry baskets, herb drying racks, and leafy/thatch roof."""
    clear_scene()
    random.seed(71 + level)
    T, Wd, WW = mat("Timber", "timber"), mat("Wood", "wood"), mat("WoodWall", "wood_wall")
    stone = mat("Stone", "stone")
    basket_mat = mat("Wicker", "b88c4a")
    berry_red = mat("BerryRed", "d12c42")
    berry_blue = mat("BerryBlue", "3b5998")
    leaf = mat("HerbLeaf", "3f7d20")
    roof_mat = mat(f"Roof_Forager{level}", "4d7c0f" if level == 1 else "365314")

    a = new_asset(f"ForagerHut{level}")
    box(a, "Ground", (1.88, 1.88, 0.07), (0, 0, 0.035), mat("Earth", "earth"))

    # Cottage body
    w, d = (1.1, 0.88) if level == 1 else (1.26, 0.96)
    cx, cy = -0.26, 0.36
    h = 0.7 if level == 1 else 0.82
    base_z = 0.07
    if level == 2:
        box(a, "Plinth", (w + 0.08, d + 0.08, 0.12), (cx, cy, base_z + 0.06), stone)
        base_z += 0.12

    box(a, "Walls", (w, d, h), (cx, cy, base_z + h / 2), WW)
    posts(a, w, d, base_z, base_z + h, 0.055, (cx, cy))
    gable_ends(a, w, d, base_z + h, 0.44, WW, (cx, cy))
    gable_roof(a, "Roof", w, d, base_z + h, 0.46, roof_mat, over=0.14, at=(cx, cy), rows=3)
    door(a, cx - 0.16, cy - d / 2, h=0.48, w=0.28, z=base_z)
    window(a, "win", (cx + 0.28, cy - d / 2, base_z + 0.42), s=0.2)

    # Herb & berry drying rack on the right side
    rx, ry = 0.6, 0.25
    for sy in (-0.34, 0.34):
        cylinder(a, f"rackPost_{sy}", (rx, ry + sy, 0.07), (rx, ry + sy, 0.72), 0.026, T, 5)
    cylinder(a, "rackTop", (rx, ry - 0.36, 0.68), (rx, ry + 0.36, 0.68), 0.022, T, 5)
    for hy in (-0.2, 0.0, 0.2):
        cylinder(a, f"herb_{hy}", (rx, ry + hy, 0.66), (rx, ry + hy, 0.44), 0.055, leaf, 5, 0.02)

    # Sorting table in front with baskets of berries
    box(a, "table", (0.64, 0.34, 0.055), (-0.36, -0.52, 0.35), Wd)
    for lx in (-0.62, -0.1):
        box(a, f"leg_{lx}", (0.055, 0.26, 0.27), (lx, -0.52, 0.195), T)

    baskets = [
        (-0.52, -0.52, 0.38, 0.11, berry_red),
        (-0.22, -0.52, 0.38, 0.11, berry_blue),
        (0.32, -0.56, 0.07, 0.15, berry_red),
    ]
    if level == 2:
        baskets.append((0.64, -0.48, 0.07, 0.15, berry_blue))
        # Extra awning over the front sorting table at Lv.2
        for ax in (-0.72, 0.0):
            cylinder(a, f"awningPost_{ax}", (ax, -0.72, 0.07), (ax, -0.72, 0.76), 0.028, T, 5)
        box(a, "awning", (0.86, 0.56, 0.05), (-0.36, -0.45, 0.78), roof_mat, (0.2, 0, 0))

    for i, (bx, by, bz, r, bmat) in enumerate(baskets):
        cylinder(a, f"basket_{i}", (bx, by, bz), (bx, by, bz + 0.18), r * 0.85, basket_mat, 8, r)
        rock(a, f"berries_{i}", (bx, by, bz + 0.19), (r * 0.85, r * 0.85, 0.06), bmat)

    return a


lv1 = forager_hut_level(1)
lv2 = forager_hut_level(2)
# Export each separately from a clean scene so finish() saves both cleanly
for lvl in (1, 2):
    asset = forager_hut_level(lvl)
    export_glb(asset, f"buildings/forager_hut_lv{lvl}.glb")
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "art", "blender", "forager_hut.blend"))
print("DONE forager_hut lv1 & lv2")
