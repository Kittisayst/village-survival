"""Builds the builder's workshop and the quarry hut (2 levels each).

Run inside Blender:  exec(open(r".../art/blender/workshops.py", encoding="utf-8").read())
"""
exec(open(r"D:\developer\game\village-survival\art\blender\common.py", encoding="utf-8").read())


def workshop():
    """Open-sided work shed: yellow roof, workbench, planks and a giant saw."""
    clear_scene()
    random.seed(91)
    T, Wd, WW = mat("Timber", "timber"), mat("Wood", "wood"), mat("WoodWall", "wood_wall")
    S, steel = mat("StoneDark", "stone_dark"), mat("Steel", "b9bec4", 0.5)
    out = []
    for lv, x0 in ((1, -1.3), (2, 1.3)):
        a = new_asset(f"Workshop{lv}", (x0, 0, 0))
        box(a, "Ground", (1.88, 1.88, 0.07), (0, 0, 0.035), mat("Earth", "earth"))
        h = 0.72 if lv == 1 else 0.92
        w, d, cy = 1.4, 0.95, 0.34
        roof = mat(f"Roof_Workshop{lv}", "d9a21b" if lv == 1 else "b8860b")
        box(a, "BackWall", (w, 0.09, h), (-0.1, cy + d / 2, 0.07 + h / 2), WW)
        box(a, "SideWall", (0.09, d, h), (-0.1 - w / 2, cy, 0.07 + h / 2), WW)
        posts(a, w, d, 0.07, 0.07 + h, 0.06, (-0.1, cy))
        gable_ends(a, w, d, 0.07 + h, 0.42, WW, (-0.1, cy))
        gable_roof(a, "Roof", w, d, 0.07 + h, 0.44, roof, over=0.16, at=(-0.1, cy), rows=3)
        # workbench with a hammer, out in front where it can be seen
        box(a, "benchTop", (0.7, 0.34, 0.07), (-0.38, -0.45, 0.4), Wd)
        for x in (-0.68, -0.08):
            box(a, "benchLeg", (0.07, 0.28, 0.32), (x, -0.45, 0.23), T)
        box(a, "hammerHandle", (0.24, 0.035, 0.035), (-0.5, -0.48, 0.455), T)
        box(a, "hammerHead", (0.07, 0.12, 0.07), (-0.37, -0.48, 0.47), steel)
        # saw hanging on the side wall's outer post
        box(a, "sawBlade", (0.44, 0.02, 0.12), (-0.28, cy + d / 2 - 0.07, 0.55), steel)
        box(a, "sawGrip", (0.09, 0.03, 0.14), (-0.55, cy + d / 2 - 0.07, 0.55), T)
        # plank stack
        for row in range(3 if lv == 1 else 5):
            for i in range(3):
                box(a, "plank", (0.13, 0.62, 0.05), (0.42 + i * 0.15, -0.38, 0.1 + row * 0.056), Wd)
        # cut stone blocks
        for i, (x, y, z) in enumerate(((0.74, 0.28, 0.16), (0.74, 0.52, 0.16), (0.74, 0.4, 0.34))):
            box(a, f"block{i}", (0.2, 0.2, 0.18), (x, y, z), mat("Stone", "stone"), (0, 0, i * 0.12))
        if lv == 2:
            chimney(a, -0.55, cy + 0.2, 0.9, 1.62)
            flag(a, 0.78, 0.74, 0.07, 1.55, "d9a21b")
            rock(a, "grindstone", (0.12, -0.7, 0.24), (0.16, 0.05, 0.16), S)
            box(a, "grindFrame", (0.3, 0.14, 0.1), (0.12, -0.7, 0.12), T)
        out.append(a)
    finish("workshop", [(out[0], "buildings/workshop_lv1.glb"),
                        (out[1], "buildings/workshop_lv2.glb")])


def quarry():
    """Stone-cutters' hut: lean-to, pile of cut rock, mine cart and a hoist."""
    clear_scene()
    random.seed(92)
    T, WW = mat("Timber", "timber"), mat("WoodWall", "wood_wall")
    S, SD = mat("Stone", "stone"), mat("StoneDark", "stone_dark")
    steel, dark = mat("Steel", "b9bec4", 0.5), mat("Dark", "dark")
    out = []
    for lv, x0 in ((1, -1.3), (2, 1.3)):
        a = new_asset(f"Quarry{lv}", (x0, 0, 0))
        box(a, "Ground", (1.88, 1.88, 0.07), (0, 0, 0.035), SD)
        h = 0.62 if lv == 1 else 0.8
        w, d, cx, cy = 0.9, 0.85, -0.4, 0.42
        roof = mat(f"Roof_Quarry{lv}", "6f7782" if lv == 1 else "4d5662")
        box(a, "Walls", (w, d, h), (cx, cy, 0.07 + h / 2), WW)
        posts(a, w, d, 0.07, 0.07 + h, 0.06, (cx, cy))
        gable_ends(a, w, d, 0.07 + h, 0.4, WW, (cx, cy))
        gable_roof(a, "Roof", w, d, 0.07 + h, 0.42, roof, over=0.13, at=(cx, cy), rows=3)
        door(a, cx, cy - d / 2, h=0.44, w=0.3, z=0.07)
        # rock face being worked
        for i, (x, y, z, s) in enumerate(((0.55, 0.55, 0.25, 0.34), (0.35, 0.72, 0.18, 0.24),
                                          (0.72, 0.18, 0.2, 0.24), (0.62, 0.45, 0.55, 0.22))):
            rock(a, f"face{i}", (x, y, z), (s, s * 0.9, s), S if i % 2 else SD)
        # mine cart full of stone
        box(a, "cart", (0.42, 0.28, 0.2), (0.35, -0.5, 0.27), T)
        for x in (0.2, 0.5):
            for y in (-0.66, -0.34):
                cylinder(a, "wheel", (x, y - 0.02, 0.15), (x, y + 0.02, 0.15), 0.08, dark, 8)
        for i in range(4):
            rock(a, "load", (0.23 + i * 0.08, -0.5 + (i % 2) * 0.06, 0.41), (0.09, 0.09, 0.07), S)
        # loose rock and a pickaxe
        for i in range(5):
            rock(a, "loose", (-0.7 + i * 0.13, -0.55 + (i % 3) * 0.08, 0.13), (0.09, 0.09, 0.07), S)
        cylinder(a, "pickHandle", (-0.05, -0.3, 0.1), (0.04, -0.12, 0.5), 0.022, T, 5)
        box(a, "pickHead", (0.3, 0.045, 0.045), (0.04, -0.12, 0.5), steel, (0, 0.2, 0))
        if lv == 2:
            cylinder(a, "mast", (0.08, 0.3, 0.07), (0.08, 0.3, 1.45), 0.05, T, 6)
            cylinder(a, "arm", (0.08, 0.3, 1.4), (0.6, 0.0, 1.5), 0.035, T, 6)
            cylinder(a, "rope", (0.58, 0.01, 1.48), (0.58, 0.01, 0.9), 0.008, dark, 4)
            box(a, "hung", (0.2, 0.2, 0.16), (0.58, 0.01, 0.82), S)
        out.append(a)
    finish("quarry", [(out[0], "buildings/quarry_lv1.glb"),
                      (out[1], "buildings/quarry_lv2.glb")])
