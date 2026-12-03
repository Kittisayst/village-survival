"""Builds the toolsmith (blacksmith / tool workshop) level 1 and level 2.

Run inside Blender:  exec(open(r".../art/blender/toolsmith.py", encoding="utf-8").read())
"""
exec(open(r"D:\developer\game\village-survival\art\blender\common.py", encoding="utf-8").read())


def toolsmith_level(level):
    """A forge workshop with glowing furnace, stone chimney, anvil, and quench trough."""
    clear_scene()
    random.seed(131 + level)
    T, Wd, WW = mat("Timber", "timber"), mat("Wood", "wood"), mat("WoodWall", "wood_wall")
    stone = mat("Stone", "stone")
    stone_dark = mat("StoneDark", "stone_dark")
    iron = mat("IronDark", "334155", 0.35)
    ember = mat("ForgeEmber", "f97316", 0.4)
    water = mat("Water", "38bdf8", 0.2)
    roof_mat = mat(f"Roof_Toolsmith{level}", "52525b" if level == 1 else "3f3f46")

    a = new_asset(f"Toolsmith{level}")
    box(a, "Ground", (1.88, 1.88, 0.07), (0, 0, 0.035), mat("Earth", "earth"))

    # Workshop building on back-left
    w, d = (1.16, 0.92) if level == 1 else (1.28, 1.0)
    cx, cy = -0.24, 0.36
    h = 0.76 if level == 1 else 0.88
    base_z = 0.07
    box(a, "Plinth", (w + 0.08, d + 0.08, 0.12), (cx, cy, base_z + 0.06), stone_dark)
    base_z += 0.12

    box(a, "Walls", (w, d, h), (cx, cy, base_z + h / 2), stone if level == 2 else WW)
    posts(a, w, d, base_z, base_z + h, 0.06, (cx, cy))
    gable_ends(a, w, d, base_z + h, 0.45, WW, (cx, cy))
    gable_roof(a, "Roof", w, d, base_z + h, 0.47, roof_mat, over=0.14, at=(cx, cy), rows=3)
    door(a, cx - 0.15, cy - d / 2, h=0.5, w=0.32, z=base_z)

    # Tall stone forge furnace + chimney on right
    fx, fy = 0.58, 0.32
    box(a, "ForgeBase", (0.52, 0.52, 0.56), (fx, fy, 0.07 + 0.28), stone_dark)
    box(a, "EmberBed", (0.28, 0.16, 0.16), (fx, fy - 0.22, 0.42), ember)
    box(a, "Chimney", (0.34, 0.34, 1.05 if level == 1 else 1.35), (fx, fy + 0.04, 0.63 + (0.52 if level == 1 else 0.67)), stone)

    # Anvil on a tree stump in front of the forge
    ax, ay = 0.48, -0.45
    cylinder(a, "stump", (ax, ay, 0.07), (ax, ay, 0.36), 0.14, T, 8)
    box(a, "anvilBase", (0.22, 0.14, 0.1), (ax, ay, 0.41), iron)
    box(a, "anvilTop", (0.32, 0.16, 0.08), (ax, ay, 0.49), iron)

    # Water quench trough
    tx, ty = -0.32, -0.56
    box(a, "trough", (0.48, 0.26, 0.22), (tx, ty, 0.18), Wd)
    box(a, "water", (0.4, 0.18, 0.04), (tx, ty, 0.28), water)

    if level == 2:
        # Covered smithing awning over the anvil
        for px in (0.18, 0.82):
            cylinder(a, f"awPost_{px}", (px, -0.74, 0.07), (px, -0.74, 0.84), 0.03, T, 5)
        box(a, "awRoof", (0.76, 0.62, 0.06), (0.5, -0.44, 0.86), roof_mat, (0.18, 0, 0))

    return a


for lvl in (1, 2):
    asset = toolsmith_level(lvl)
    export_glb(asset, f"buildings/toolsmith_lv{lvl}.glb")
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "art", "blender", "toolsmith.blend"))
print("DONE toolsmith lv1 & lv2")
