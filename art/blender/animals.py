"""Builds the wolf and the bear as rigid parts with joint origins.

Parts: Body, Head, LegFL, LegFR, LegBL, LegBR, Tail. Facing -Y.
Run inside Blender:  exec(open(r".../art/blender/animals.py", encoding="utf-8").read())
"""
exec(open(r"D:\developer\game\village-survival\art\blender\characters.py", encoding="utf-8").read())


def animal(kind):
    clear_scene()
    random.seed(len(kind) * 3)
    a = new_asset(kind)
    root = a[1]
    bear = kind == "bear"
    fur = mat("Fur", "6b4325" if bear else "7b8794")
    fur2 = mat("FurLight", "a87a4f" if bear else "c3cad2")
    dark = mat("Dark", "211c19")
    eye = mat("Eye", "e0b21f" if not bear else "211c19", 0.4)

    hip = 0.24 if bear else 0.27
    half_x, front, back = (0.15, -0.2, 0.22) if bear else (0.095, -0.17, 0.2)
    leg_w = 0.14 if bear else 0.075

    for name, x, y in (("LegFL", half_x, front), ("LegFR", -half_x, front),
                       ("LegBL", half_x, back), ("LegBR", -half_x, back)):
        def leg(x=x, y=y):
            cylinder(a, "leg", (x, y, hip + 0.03), (x, y, 0.045), leg_w * 0.55, fur, 6, leg_w * 0.62)
            box(a, "paw", (leg_w, leg_w * 1.3, 0.06), (x, y - leg_w * 0.2, 0.03), dark if not bear else fur)
        part(a, name, (x, y, hip), root, leg)

    def body():
        if bear:
            rock(a, "chest", (0, -0.14, 0.43), (0.26, 0.27, 0.24), fur)
            rock(a, "rump", (0, 0.18, 0.4), (0.25, 0.25, 0.22), fur)
            rock(a, "hump", (0, -0.12, 0.57), (0.17, 0.17, 0.11), fur)
        else:
            rock(a, "chest", (0, -0.13, 0.38), (0.15, 0.2, 0.15), fur)
            rock(a, "rump", (0, 0.17, 0.36), (0.12, 0.2, 0.12), fur)
            rock(a, "belly", (0, 0.0, 0.31), (0.1, 0.24, 0.08), fur2)
            rock(a, "ruff", (0, -0.24, 0.43), (0.12, 0.1, 0.12), fur2)
        for o in a[0].objects:
            if o.type == "MESH" and o.parent == root and o.name.split(".")[0] in ("chest", "rump", "hump", "belly", "ruff"):
                o.rotation_euler = (0, 0, 0)

    part(a, "Body", (0, 0, hip), root, body)

    neck = (0, -0.33, 0.48) if bear else (0, -0.27, 0.45)

    def head():
        if bear:
            rock(a, "skull", (0, -0.44, 0.52), (0.17, 0.15, 0.15), fur)
            box(a, "muzzle", (0.14, 0.13, 0.1), (0, -0.58, 0.48), fur2)
            box(a, "nose", (0.07, 0.04, 0.05), (0, -0.655, 0.505), dark)
            for ex in (-0.11, 0.11):
                rock(a, "ear", (ex, -0.4, 0.66), (0.055, 0.035, 0.055), fur)
            for ex in (-0.07, 0.07):
                box(a, "eye", (0.03, 0.02, 0.03), (ex, -0.575, 0.56), eye)
        else:
            rock(a, "skull", (0, -0.35, 0.54), (0.11, 0.11, 0.1), fur)
            box(a, "muzzle", (0.09, 0.15, 0.075), (0, -0.47, 0.51), fur2)
            box(a, "nose", (0.05, 0.035, 0.04), (0, -0.555, 0.525), dark)
            for ex in (-0.065, 0.065):
                cylinder(a, "ear", (ex, -0.31, 0.6), (ex * 1.25, -0.3, 0.74), 0.045, fur, 4, 0.0)
                box(a, "eye", (0.028, 0.02, 0.026), (ex * 0.7, -0.445, 0.565), eye)

    part(a, "Head", neck, root, head)

    tail_at = (0, 0.4, 0.45) if bear else (0, 0.34, 0.4)

    def tail():
        if bear:
            rock(a, "stub", (0, 0.43, 0.43), (0.06, 0.06, 0.06), fur)
        else:
            cylinder(a, "brush", (0, 0.33, 0.4), (0, 0.55, 0.31), 0.045, fur, 6, 0.075)
            cylinder(a, "tip", (0, 0.55, 0.31), (0, 0.68, 0.25), 0.075, fur2, 6, 0.0)

    part(a, "Tail", tail_at, root, tail)

    sun = bpy.data.lights.new("Sun", "SUN")
    sun.energy = 3
    so = bpy.data.objects.new("Sun", sun)
    bpy.context.scene.collection.objects.link(so)
    so.rotation_euler = (0.7, 0.4, 0.3)
    return a
