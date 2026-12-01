"""Builds the hunting lodge (2 levels) and the deer.

Run inside Blender:  exec(open(r".../art/blender/hunting.py", encoding="utf-8").read())
The deer uses the same parts as the other animals: Body, Head, Leg??, Tail.
"""
exec(open(r"D:\developer\game\village-survival\art\blender\characters.py", encoding="utf-8").read())


def lodge():
    clear_scene()
    random.seed(81)
    T, Wd, WW = mat("Timber", "timber"), mat("Wood", "wood"), mat("WoodWall", "wood_wall")
    B, S = mat("Bark", "bark"), mat("StoneDark", "stone_dark")
    hide, antler, red = mat("Hide", "b58a5c"), mat("Antler", "e8ddc4"), mat("Meat", "a8403a")
    out = []

    def antlers(a, x, y, z):
        for s in (-1, 1):
            cylinder(a, "antler", (x + s * 0.03, y, z), (x + s * 0.17, y, z + 0.16), 0.016, antler, 5)
            cylinder(a, "tine", (x + s * 0.09, y, z + 0.07), (x + s * 0.09, y, z + 0.18), 0.012, antler, 4)
            cylinder(a, "tine", (x + s * 0.17, y, z + 0.16), (x + s * 0.2, y, z + 0.25), 0.01, antler, 4)
        box(a, "skull", (0.08, 0.04, 0.11), (x, y, z - 0.03), antler)

    for lv, x0 in ((1, -1.3), (2, 1.3)):
        a = new_asset(f"Lodge{lv}", (x0, 0, 0))
        box(a, "Ground", (1.88, 1.88, 0.07), (0, 0, 0.035), mat("Earth", "earth"))
        h = 0.66 if lv == 1 else 0.86
        w, d, cy = 1.3, 0.9, 0.38
        box(a, "Walls", (w, d, h), (-0.2, cy, 0.07 + h / 2), WW)
        posts(a, w, d, 0.07, 0.07 + h, 0.06, (-0.2, cy))
        roof = mat(f"Roof_Lodge{lv}", "7a5a34" if lv == 1 else "5d4426")
        gable_ends(a, w, d, 0.07 + h, 0.5, WW, (-0.2, cy))
        gable_roof(a, "Roof", w, d, 0.07 + h, 0.52, roof, over=0.14, at=(-0.2, cy), rows=3)
        door(a, -0.2, cy - d / 2, h=0.5, w=0.32, z=0.07)
        antlers(a, -0.2, cy - d / 2 - 0.2, 0.07 + h + 0.08)
        # hide drying rack
        for x in (0.52, 0.88):
            cylinder(a, "rackPost", (x, -0.45, 0.07), (x, -0.45, 0.68), 0.028, T, 5)
        cylinder(a, "rackBar", (0.5, -0.45, 0.66), (0.9, -0.45, 0.66), 0.022, T, 5)
        box(a, "pelt", (0.28, 0.025, 0.34), (0.7, -0.45, 0.46), hide)
        # chopping table with meat
        box(a, "table", (0.42, 0.3, 0.05), (-0.62, -0.52, 0.34), Wd)
        for x in (-0.78, -0.46):
            box(a, "leg", (0.05, 0.22, 0.26), (x, -0.52, 0.2), T)
        rock(a, "meat", (-0.62, -0.52, 0.42), (0.11, 0.08, 0.05), red)
        # fire pit
        for i in range(6):
            ang = i / 6 * math.tau
            rock(a, "pit", (0.06 + math.cos(ang) * 0.13, -0.58 + math.sin(ang) * 0.13, 0.09), (0.05, 0.05, 0.035), S)
        cylinder(a, "log", (-0.02, -0.58, 0.1), (0.15, -0.57, 0.12), 0.03, B, 5)
        if lv == 2:
            for x in (0.55, 0.9):
                cylinder(a, "towerPost", (x, 0.55, 0.07), (x, 0.55, 1.2), 0.04, T, 6)
                cylinder(a, "towerPost", (x, 0.2, 0.07), (x, 0.2, 1.2), 0.04, T, 6)
            box(a, "stand", (0.5, 0.5, 0.06), (0.72, 0.38, 1.2), Wd)
            hip_roof(a, "Roof2", 0.58, 0.58, 1.62, 0.3, roof, (0.72, 0.38))
            for x in (0.5, 0.94):
                for y in (0.16, 0.6):
                    box(a, "standPost", (0.04, 0.04, 0.42), (x, y, 1.42), T)
            antlers(a, 0.72, -0.45, 0.86)
        out.append(a)
    finish("hunting_lodge", [(out[0], "buildings/hunting_lodge_lv1.glb"),
                             (out[1], "buildings/hunting_lodge_lv2.glb")])


def deer():
    clear_scene()
    random.seed(9)
    a = new_asset("deer")
    root = a[1]
    fur, belly = mat("Fur", "a9713f"), mat("FurLight", "e6cfa8")
    dark, antler = mat("Dark", "211c19"), mat("Antler", "e8ddc4")
    hip = 0.36

    for name, x, y in (("LegFL", 0.085, -0.17), ("LegFR", -0.085, -0.17),
                       ("LegBL", 0.085, 0.2), ("LegBR", -0.085, 0.2)):
        def leg(x=x, y=y):
            cylinder(a, "leg", (x, y, hip + 0.04), (x, y, 0.04), 0.022, fur, 6, 0.04)
            box(a, "hoof", (0.05, 0.06, 0.05), (x, y, 0.025), dark)
        part(a, name, (x, y, hip), root, leg)

    def body():
        for o in (rock(a, "chest", (0, -0.12, 0.45), (0.13, 0.19, 0.13), fur),
                  rock(a, "rump", (0, 0.15, 0.45), (0.12, 0.19, 0.12), fur),
                  rock(a, "under", (0, 0.02, 0.39), (0.09, 0.22, 0.07), belly)):
            o.rotation_euler = (0, 0, 0)

    part(a, "Body", (0, 0, hip), root, body)

    def head():
        cylinder(a, "neck", (0, -0.2, 0.48), (0, -0.33, 0.7), 0.065, fur, 6, 0.045)
        rock(a, "skull", (0, -0.36, 0.74), (0.075, 0.09, 0.07), fur)
        box(a, "muzzle", (0.065, 0.1, 0.055), (0, -0.455, 0.72), belly)
        box(a, "nose", (0.035, 0.025, 0.03), (0, -0.51, 0.73), dark)
        for s in (-1, 1):
            box(a, "eye", (0.02, 0.02, 0.022), (s * 0.055, -0.42, 0.76), dark)
            cylinder(a, "ear", (s * 0.055, -0.32, 0.77), (s * 0.13, -0.3, 0.83), 0.028, fur, 4, 0.0)
            cylinder(a, "antler", (s * 0.03, -0.33, 0.79), (s * 0.1, -0.29, 0.98), 0.014, antler, 5)
            cylinder(a, "tine", (s * 0.065, -0.31, 0.88), (s * 0.06, -0.4, 0.95), 0.01, antler, 4)
            cylinder(a, "tine", (s * 0.1, -0.29, 0.98), (s * 0.17, -0.3, 1.04), 0.009, antler, 4)

    part(a, "Head", (0, -0.2, 0.5), root, head)

    def tail():
        rock(a, "scut", (0, 0.34, 0.49), (0.04, 0.05, 0.055), belly)

    part(a, "Tail", (0, 0.31, 0.48), root, tail)

    sun = bpy.data.lights.new("Sun", "SUN")
    sun.energy = 3
    so = bpy.data.objects.new("Sun", sun)
    bpy.context.scene.collection.objects.link(so)
    so.rotation_euler = (0.7, 0.4, 0.3)
    return a


export_character(deer(), "deer")
lodge()
