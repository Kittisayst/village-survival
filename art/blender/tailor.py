"""Builds the tailor's hut (one level).

Run inside Blender:  exec(open(r".../art/blender/tailor.py", encoding="utf-8").read())
"""
exec(open(r"D:\developer\game\village-survival\art\blender\common.py", encoding="utf-8").read())


def tailor():
    """A cottage with a green roof, hides stretched on frames and a roll of cloth."""
    clear_scene()
    random.seed(93)
    T, Wd, WW = mat("Timber", "timber"), mat("Wood", "wood"), mat("WoodWall", "wood_wall")
    hide, dark_hide = mat("Hide", "b58a5c"), mat("DarkHide", "7a5636")
    cloth = mat("ClothRed", "a83a32")
    a = new_asset("Tailor1")
    box(a, "Ground", (1.88, 1.88, 0.07), (0, 0, 0.035), mat("Earth", "earth"))
    w, d, cx, cy, h = 1.15, 0.9, -0.28, 0.4, 0.74
    roof = mat("Roof_Tailor1", "4f7a4a")
    box(a, "Walls", (w, d, h), (cx, cy, 0.07 + h / 2), WW)
    posts(a, w, d, 0.07, 0.07 + h, 0.06, (cx, cy))
    gable_ends(a, w, d, 0.07 + h, 0.46, WW, (cx, cy))
    gable_roof(a, "Roof", w, d, 0.07 + h, 0.48, roof, over=0.14, at=(cx, cy), rows=3)
    door(a, cx - 0.18, cy - d / 2, h=0.5, w=0.3, z=0.07)
    window(a, "win", (cx + 0.3, cy - d / 2, 0.52), s=0.22)
    # two hides stretched on frames
    for n, (x, y, colour) in enumerate(((0.62, 0.42, hide), (0.62, -0.12, dark_hide))):
        for s in (-0.24, 0.24):
            cylinder(a, f"post{n}", (x, y + s, 0.07), (x, y + s, 0.72), 0.028, T, 5)
        cylinder(a, f"bar{n}", (x, y - 0.26, 0.7), (x, y + 0.26, 0.7), 0.022, T, 5)
        cylinder(a, f"foot{n}", (x, y - 0.26, 0.22), (x, y + 0.26, 0.22), 0.018, T, 5)
        box(a, f"pelt{n}", (0.03, 0.36, 0.42), (x, y, 0.46), colour)
        for s in (-0.16, 0.16):
            box(a, f"peltLeg{n}", (0.028, 0.09, 0.1), (x, y + s, 0.7 - 0.06), colour)
    # sewing table with a roll of cloth and a finished coat
    box(a, "table", (0.62, 0.36, 0.06), (-0.4, -0.52, 0.36), Wd)
    for x in (-0.66, -0.14):
        box(a, "leg", (0.06, 0.28, 0.28), (x, -0.52, 0.2), T)
    cylinder(a, "roll", (-0.62, -0.52, 0.45), (-0.34, -0.52, 0.45), 0.06, cloth, 8)
    box(a, "coat", (0.22, 0.26, 0.05), (-0.22, -0.52, 0.42), dark_hide)
    # a basket of hides
    cylinder(a, "basket", (0.2, -0.66, 0.07), (0.2, -0.66, 0.25), 0.14, T, 8, 0.17)
    rock(a, "bundle", (0.2, -0.66, 0.27), (0.13, 0.13, 0.08), hide)
    finish("tailor", [(a, "buildings/tailor_lv1.glb")])
