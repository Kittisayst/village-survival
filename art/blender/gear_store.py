"""Builds the equipment & mineral storehouse (gear_store) level 1 and level 2.
Footprint: 3x2 grid cells. Designed as an open-bay timber & stone warehouse depot
with a hoist beam, stone/iron stockpile yard, crates, chests, and armor/weapon racks
so it reads clearly as a storehouse rather than a house.

Run inside Blender:  exec(open(r".../art/blender/gear_store.py", encoding="utf-8").read())
"""
exec(open(r"D:\developer\game\village-survival\art\blender\common.py", encoding="utf-8").read())


def gear_store_level(level):
    clear_scene()
    random.seed(211 + level)
    T = mat("Timber", "timber")
    Wd = mat("Wood", "wood")
    WW = mat("WoodWall", "wood_wall")
    stone = mat("Stone", "stone")
    stone_dark = mat("StoneDark", "stone_dark")
    metal = mat("Metal", "94a3b8", 0.35)
    iron = mat("IronIngot", "475569", 0.3)
    ore_glow = mat("OreFleck", "ea580c", 0.5)
    leather = mat("Leather", "6b4423")
    cloth = mat("BannerCloth", "991b1b")
    roof_mat = mat(f"Roof_GearStore{level}", "57534e" if level == 1 else "334155")

    a = new_asset(f"GearStore{level}")

    # 3x2 ground pad & heavy stone loading platform
    box(a, "Ground", (2.88, 1.88, 0.07), (0, 0, 0.035), mat("Earth", "earth"))
    box(a, "StoneDeck", (2.68, 1.66, 0.14), (0, 0.04, 0.14), stone_dark)

    # --- LEFT & CENTER: Wide Open-Bay Warehouse Barn (no cottage windows!) ---
    bw, bd = 1.72, 1.38
    bx, by = -0.42, 0.12
    bh = 0.96 if level == 1 else 1.12
    base_z = 0.21

    # Back wall & side walls only (front is wide open loading bay!)
    box(a, "BackWall", (bw, 0.12, bh), (bx, by + bd / 2 - 0.06, base_z + bh / 2), stone if level == 2 else WW)
    box(a, "LeftWall", (0.12, bd, bh), (bx - bw / 2 + 0.06, by, base_z + bh / 2), stone if level == 2 else WW)
    # Half-height partition on right side so crates/racks stay visible
    box(a, "RightLowWall", (0.12, bd * 0.85, bh * 0.55), (bx + bw / 2 - 0.06, by + 0.06, base_z + bh * 0.275), stone)

    # Heavy timber corner & front bay pillars
    for px in (bx - bw / 2 + 0.07, bx, bx + bw / 2 - 0.07):
        for py in (by - bd / 2 + 0.07, by + bd / 2 - 0.07):
            box(a, f"pillar_{px:.2f}_{py:.2f}", (0.11, 0.11, bh + 0.06), (px, py, base_z + bh / 2), T)

    # Horizontal crossbeam over open front bay
    box(a, "FrontBeam", (bw + 0.06, 0.12, 0.12), (bx, by - bd / 2 + 0.07, base_z + bh - 0.04), T)

    # Wide warehouse roof + gable ends
    roof_h = 0.54 if level == 1 else 0.64
    gable_ends(a, bw, bd, base_z + bh, roof_h - 0.02, WW, (bx, by))
    gable_roof(a, "Roof", bw, bd, base_z + bh, roof_h, roof_mat, over=0.18, at=(bx, by), rows=4)

    # Protruding hoist crane beam & pulley from the front gable (unmistakable warehouse silhouette!)
    hoist_z = base_z + bh + roof_h * 0.52
    box(a, "HoistBeam", (0.1, 0.62, 0.1), (bx, by - bd / 2 - 0.22, hoist_z), T)
    cylinder(a, "HoistRope", (bx, by - bd / 2 - 0.45, hoist_z - 0.04), (bx, by - bd / 2 - 0.45, hoist_z - 0.52), 0.018, leather, 5)
    box(a, "HoistCrate", (0.28, 0.28, 0.26), (bx, by - bd / 2 - 0.45, hoist_z - 0.64), Wd)

    if level == 2:
        # Raised roof vent / clerestory ridge on top of warehouse
        box(a, "RidgeVent", (bw * 0.62, 0.34, 0.24), (bx, by, base_z + bh + roof_h + 0.06), T)
        box(a, "RidgeCap", (bw * 0.68, 0.44, 0.08), (bx, by, base_z + bh + roof_h + 0.2), roof_mat)

    # --- INSIDE OPEN BAY: Stacked crates, barrels, and iron-banded gear chests ---
    crates = [
        (bx - 0.52, by + 0.24, base_z, 0.38, 0.34, 0.34, Wd),
        (bx - 0.52, by + 0.24, base_z + 0.34, 0.32, 0.3, 0.28, leather),
        (bx - 0.1, by + 0.28, base_z, 0.42, 0.36, 0.3, Wd),
        (bx + 0.34, by + 0.24, base_z, 0.4, 0.34, 0.34, Wd),
        (bx - 0.48, by - 0.24, base_z, 0.36, 0.28, 0.26, leather),
    ]
    for i, (cx, cy, cz, sx, sy, sz, m) in enumerate(crates):
        box(a, f"crate_{i}", (sx, sy, sz), (cx, cy, cz + sz / 2), m)
        box(a, f"crateBand_{i}", (sx + 0.02, sy + 0.02, 0.045), (cx, cy, cz + sz * 0.72), metal)

    # --- RIGHT YARD: Open Stone, Iron Ore & Equipment Stockpile Pen ---
    yx = 0.92
    # Low timber/stone retaining border around stockpile yard
    box(a, "YardBack", (0.86, 0.08, 0.28), (yx, 0.78, base_z + 0.14), stone)
    box(a, "YardRight", (0.08, 1.46, 0.28), (1.32, 0.08, base_z + 0.14), stone)

    # Stacked cut stone blocks (back-right)
    stone_blocks = [
        (0.76, 0.46, base_z, 0.34, 0.26, 0.2),
        (1.1, 0.46, base_z, 0.32, 0.26, 0.2),
        (0.92, 0.48, base_z + 0.2, 0.36, 0.24, 0.2),
    ]
    if level == 2:
        stone_blocks.append((0.92, 0.48, base_z + 0.4, 0.28, 0.22, 0.18))
    for i, (sx, sy, sz, w, d, h) in enumerate(stone_blocks):
        box(a, f"stoneBlock_{i}", (w, d, h), (sx, sy, sz + h / 2), stone if i % 2 == 0 else stone_dark)

    # Iron ore rocks & stacked metallic iron ingots (mid-right)
    rock(a, "ironOre1", (0.76, -0.02, base_z + 0.14), (0.18, 0.16, 0.14), iron)
    rock(a, "ironOre2", (0.98, 0.04, base_z + 0.12), (0.15, 0.14, 0.12), ore_glow)
    for row in range(2 if level == 1 else 3):
        for col in range(2):
            box(
                a,
                f"ingot_{row}_{col}",
                (0.24, 0.1, 0.07),
                (0.84 + col * 0.26, -0.34, base_z + 0.035 + row * 0.072),
                metal if (row + col) % 2 == 0 else iron,
            )

    # Weapon & armor rack at front-right corner
    rx, ry = 1.02, -0.66
    for sx in (-0.24, 0.24):
        cylinder(a, f"rackPost_{sx}", (rx + sx, ry, base_z), (rx + sx, ry, base_z + 0.68), 0.026, T, 5)
    cylinder(a, "rackBar", (rx - 0.26, ry, base_z + 0.56), (rx + 0.26, ry, base_z + 0.56), 0.022, T, 5)
    # Leaning spears/blades
    for sx in (-0.12, 0.02):
        cylinder(a, f"spear_{sx}", (rx + sx, ry - 0.05, base_z), (rx + sx, ry + 0.05, base_z + 0.84), 0.018, T, 5)
        box(a, f"blade_{sx}", (0.04, 0.02, 0.18), (rx + sx, ry + 0.06, base_z + 0.88), metal)
    # Round shield hung on the rack
    cylinder(a, "shield", (rx + 0.16, ry - 0.05, base_z + 0.4), (rx + 0.16, ry - 0.1, base_z + 0.4), 0.14, cloth, 8)
    cylinder(a, "shieldBoss", (rx + 0.16, ry - 0.1, base_z + 0.4), (rx + 0.16, ry - 0.13, base_z + 0.4), 0.05, metal, 8)

    if level == 2:
        # Standing armor dummy beside the front loading bay
        ax, ay = 0.42, -0.62
        cylinder(a, "stand", (ax, ay, base_z), (ax, ay, base_z + 0.72), 0.03, T, 5)
        box(a, "standBar", (0.3, 0.04, 0.04), (ax, ay, base_z + 0.62), T)
        box(a, "armorPlate", (0.24, 0.15, 0.28), (ax, ay, base_z + 0.52), iron)

    return a


for lvl in (1, 2):
    asset = gear_store_level(lvl)
    export_glb(asset, f"buildings/gear_store_lv{lvl}.glb")
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "art", "blender", "gear_store.blend"))
print("DONE gear_store 3x2 warehouse lv1 & lv2")
