"""Builds the five human characters.

Each character is a few rigid parts with the origin at the joint:
Body, ArmL, ArmR, LegL, LegR (and Tool_* under ArmR). The game rotates them,
so there is no armature. Facing -Y, so the character's right hand is at -X.

Run inside Blender:  exec(open(r".../art/blender/characters.py", encoding="utf-8").read())
"""
exec(open(r"D:\developer\game\village-survival\art\blender\common.py", encoding="utf-8").read())
from mathutils import Matrix

HIP, SHOULDER, ARM_X, HAND_Z = 0.27, 0.53, 0.175, 0.29


def part(asset, name, pivot, parent, build):
    """Join everything `build` creates into one object whose origin is `pivot`."""
    col, root = asset
    before = set(col.objects)
    build()
    bpy.context.view_layer.update()
    pieces = [o for o in col.objects if o not in before]
    pivot = Vector(pivot)
    bm, materials = bmesh.new(), []
    for o in pieces:
        me = o.data.copy()
        me.transform(Matrix.Translation(-pivot) @ o.matrix_basis)
        index = []
        for m in me.materials:
            if m not in materials:
                materials.append(m)
            index.append(materials.index(m))
        for p in me.polygons:
            p.material_index = index[p.material_index]
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    for o in pieces:
        mesh = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(mesh)
    out = bpy.data.meshes.new(name)
    bm.to_mesh(out)
    bm.free()
    for m in materials:
        out.materials.append(m)
    joined = bpy.data.objects.new(name, out)
    col.objects.link(joined)
    joined.parent = parent
    parent_pivot = Vector(parent.get("pivot", (0, 0, 0)))
    joined.location = pivot - parent_pivot
    joined["pivot"] = list(pivot)
    return joined


def character(name, kind):
    clear_scene()
    random.seed(len(name))
    a = new_asset(name)
    root = a[1]
    bandit = kind in ("bandit", "bandit_boss")
    skin = mat("Skin", "e8b98a")
    tunic = mat("Tunic", {"bandit": "8f2323", "bandit_boss": "5e1414"}.get(kind, "c9c2b0"))
    pants = mat("Pants", "3b3128" if bandit else "5a4634")
    leather = mat("Leather", "4a2f1a", 0.76)
    metal = mat_metal("Metal", "c8d2dc", metal=0.82, rough=0.30)
    wood = mat("Timber", "timber", 0.88)
    dark = mat("Dark", "dark")
    gold = mat("Gold", "e0b21f", 0.3)
    hair = mat("Hair", "3a2415")

    for side, x in (("L", 0.075), ("R", -0.075)):
        def leg(x=x):
            box(a, "thigh", (0.1, 0.11, 0.22), (x, 0, 0.16), pants)
            box(a, "boot", (0.115, 0.155, 0.085), (x, -0.02, 0.043), leather)
        part(a, "Leg" + side, (x, 0, HIP), root, leg)

    def body():
        cylinder(a, "torso", (0, 0, 0.24), (0, 0, 0.56), 0.15, tunic, 8, 0.125)
        cylinder(a, "belt", (0, 0, 0.31), (0, 0, 0.35), 0.153, leather, 8)
        cylinder(a, "neck", (0, 0, 0.55), (0, 0, 0.6), 0.05, skin, 6)
        rock(a, "head", (0, 0, 0.7), (0.125, 0.12, 0.125), skin)
        for ex in (-0.045, 0.045):
            box(a, "eye", (0.028, 0.02, 0.03), (ex, -0.116, 0.71), dark)
        # Villager headwear lives in the Hat_<job> parts below, one per job
        if kind == "soldier":
            cylinder(a, "helmet", (0, 0, 0.745), (0, 0, 0.86), 0.145, metal, 8, 0.08)
            cylinder(a, "spike", (0, 0, 0.86), (0, 0, 0.94), 0.03, metal, 6, 0.0)
            box(a, "nose", (0.025, 0.025, 0.09), (0, -0.128, 0.72), metal)
            box(a, "plate", (0.2, 0.05, 0.17), (0, -0.125, 0.45), metal)
            for sx in (-0.15, 0.15):
                rock(a, "pauldron", (sx, 0, 0.55), (0.075, 0.08, 0.055), metal)
        if kind == "archer":
            cylinder(a, "hood", (0, 0.02, 0.74), (0, 0.06, 0.9), 0.15, mat("Hood", "2f5d33"), 7, 0.0)
            cylinder(a, "quiver", (0.07, 0.16, 0.3), (-0.07, 0.16, 0.6), 0.055, leather, 7)
            for dx in (-0.03, 0.0, 0.03):
                cylinder(a, "shaft", (-0.07 + dx, 0.16, 0.58), (-0.12 + dx, 0.16, 0.7), 0.01, wood, 4)
                box(a, "fletch", (0.03, 0.012, 0.045), (-0.12 + dx, 0.16, 0.7), mat("Flag_b3262e", "b3262e"))
        if bandit:
            box(a, "mask", (0.2, 0.04, 0.07), (0, -0.105, 0.655), mat("Cloth", "26201c"))
            cylinder(a, "bandana", (0, 0, 0.74), (0, 0, 0.8), 0.135, mat("Cloth", "26201c"), 8, 0.09)
            box(a, "strap", (0.05, 0.31, 0.05), (0, 0, 0.44), leather, (0, 0.7, 0))
        if kind == "bandit_boss":
            cylinder(a, "crownBand", (0, 0, 0.79), (0, 0, 0.84), 0.105, gold, 8)
            for i in range(5):
                ang = i / 5 * math.tau
                p = (math.cos(ang) * 0.09, math.sin(ang) * 0.09, 0.84)
                cylinder(a, "crownTip", p, (p[0], p[1], 0.92), 0.028, gold, 4, 0.0)
            box(a, "cape", (0.3, 0.04, 0.42), (0, 0.16, 0.36), mat("Cape", "241c2e"), (0.12, 0, 0))
            for sx in (-0.16, 0.16):
                rock(a, "pauldron", (sx, 0, 0.55), (0.085, 0.09, 0.065), dark)
        if kind == "villager":
            rock(a, "hair", (0, 0.045, 0.72), (0.12, 0.1, 0.11), hair)

    body_obj = part(a, "Body", (0, 0, HIP), root, body)

    arms = {}
    for side, x in (("L", ARM_X), ("R", -ARM_X)):
        def arm(x=x):
            cylinder(a, "sleeve", (x, 0, SHOULDER + 0.01), (x, 0, 0.34), 0.055, tunic, 6, 0.045)
            rock(a, "hand", (x, 0, HAND_Z + 0.015), (0.048, 0.048, 0.05), skin)
            if kind == "soldier" and x > 0:
                cylinder(a, "shield", (x + 0.04, -0.01, 0.36), (x + 0.085, -0.01, 0.36), 0.16, mat("Flag_b3262e", "b3262e"), 8)
                cylinder(a, "boss", (x + 0.085, -0.01, 0.36), (x + 0.11, -0.01, 0.36), 0.055, metal, 8)
            if kind == "archer" and x > 0:
                pts = [(0.15, HAND_Z + 0.27), (-0.005, HAND_Z + 0.17), (-0.05, HAND_Z), (-0.005, HAND_Z - 0.17), (0.15, HAND_Z - 0.25)]
                for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
                    cylinder(a, "bow", (x, y0 - 0.02, z0), (x, y1 - 0.02, z1), 0.018, wood, 5)
                cylinder(a, "string", (x, 0.13, HAND_Z + 0.27), (x, 0.13, HAND_Z - 0.25), 0.004, dark, 3)
        arms[side] = part(a, "Arm" + side, (x, 0, SHOULDER), root, arm)

    hx, hz = -ARM_X, HAND_Z + 0.015

    def handle(length=0.3):
        cylinder(a, "handle", (hx, 0.05, hz), (hx, -length, hz), 0.018, wood, 5)

    def tool(tool_name, build):
        part(a, "Tool_" + tool_name, (hx, 0, hz), arms["R"], build)

    if kind == "villager":
        # Outfit per job: Hat_<job> and Gear_<job> hang off Body, and the game shows
        # only the ones for the villager's job (see CharacterModel.tsx).
        def outfit(prefix, job, build):
            part(a, prefix + "_" + job, (0, 0, HIP), body_obj, build)

        straw = mat("Straw", "d9b24c")
        red = mat("RedCloth", "b3262e")
        green = mat("HunterGreen", "2f5d33")
        yellow = mat("HardHat", "f2c200")
        steel = mat("HelmetGrey", "6b6560")
        brown_cap = mat("CapBrown", "7a5a3a")

        def hat_laborer():
            cylinder(a, "cap", (0, 0, 0.755), (0, 0, 0.825), 0.145, brown_cap, 8, 0.125)
            box(a, "visor", (0.14, 0.07, 0.014), (0, -0.145, 0.78), brown_cap)

        def hat_farmer():
            cylinder(a, "brim", (0, 0, 0.775), (0, 0, 0.79), 0.24, straw, 10)
            cylinder(a, "crown", (0, 0, 0.785), (0, 0, 0.88), 0.115, straw, 10, 0.08)
            cylinder(a, "band", (0, 0, 0.79), (0, 0, 0.82), 0.12, red, 10)

        def hat_builder():
            cylinder(a, "dome", (0, 0, 0.75), (0, 0, 0.855), 0.148, yellow, 9, 0.09)
            cylinder(a, "brim", (0, 0, 0.75), (0, 0, 0.765), 0.19, yellow, 9)
            box(a, "ridge", (0.04, 0.2, 0.022), (0, 0, 0.862), yellow)

        def gear_builder():
            box(a, "apron", (0.21, 0.025, 0.27), (0, -0.138, 0.37), mat("ApronTan", "8a5a2b"))
            box(a, "pocket", (0.11, 0.03, 0.07), (0, -0.15, 0.32), leather)

        def hat_lumberjack():
            cylinder(a, "beanie", (0, 0, 0.74), (0, 0, 0.87), 0.142, red, 8, 0.06)
            rock(a, "pompom", (0, 0, 0.885), (0.042, 0.042, 0.042), red)

        def gear_lumberjack():
            rock(a, "beard", (0, -0.095, 0.655), (0.085, 0.05, 0.07), hair)
            for sx in (-0.065, 0.065):
                box(a, "suspender", (0.028, 0.022, 0.3), (sx, -0.138, 0.42), leather)

        def hat_miner():
            cylinder(a, "helmet", (0, 0, 0.75), (0, 0, 0.86), 0.148, steel, 8, 0.1)
            cylinder(a, "rim", (0, 0, 0.75), (0, 0, 0.762), 0.172, steel, 8)
            box(a, "lamp", (0.055, 0.045, 0.05), (0, -0.15, 0.82), mat("LampGlow", "glass"))

        def gear_miner():
            box(a, "kerchief", (0.17, 0.15, 0.045), (0, -0.01, 0.525), mat("Kerchief", "c27a2a"))
            box(a, "oreBag", (0.1, 0.085, 0.15), (0.17, 0.0, 0.27), leather)
            box(a, "oreFleck", (0.04, 0.04, 0.04), (0.17, -0.045, 0.3), mat("OreFleck", "f97316"))

        def hat_hunter():
            cylinder(a, "cap", (0, 0, 0.75), (0, 0, 0.86), 0.147, green, 8, 0.07)
            cylinder(a, "feather", (0.085, 0.0, 0.83), (0.17, 0.07, 0.975), 0.013, mat("Feather", "e8e2d0"), 4, 0.004)

        def gear_hunter():
            # Quiver of arrows and a short cloak on the back, plus a bandolier
            cylinder(a, "quiver", (0.07, 0.16, 0.3), (-0.07, 0.16, 0.6), 0.055, leather, 7)
            for dx in (-0.03, 0.0, 0.03):
                cylinder(a, "shaft", (-0.07 + dx, 0.16, 0.58), (-0.12 + dx, 0.16, 0.7), 0.01, wood, 4)
                box(a, "fletch", (0.03, 0.012, 0.045), (-0.12 + dx, 0.16, 0.7), mat("Flag_b3262e", "b3262e"))
            box(a, "cloak", (0.3, 0.035, 0.3), (0, 0.15, 0.4), green, (0.1, 0, 0))
            box(a, "bandolier", (0.05, 0.31, 0.05), (0, 0, 0.44), leather, (0, 0.7, 0))

        def hat_tailor():
            # Soft cloth beret tilted slightly
            plum = mat("TailorPlum", "7c2d5e")
            cylinder(a, "beretBand", (0, 0, 0.755), (0, 0, 0.785), 0.145, plum, 9)
            cylinder(a, "beretTop", (0.02, 0.01, 0.785), (0.02, 0.01, 0.845), 0.175, plum, 9, 0.12)

        def gear_tailor():
            # Cloth apron + golden measuring tape draped around the neck
            box(a, "tailorApron", (0.2, 0.025, 0.25), (0, -0.138, 0.36), mat("ApronCream", "e7dcc8"))
            for sx in (-0.07, 0.07):
                box(a, "tape", (0.022, 0.022, 0.22), (sx, -0.142, 0.46), gold)

        def hat_forager():
            # Soft leaf-green kerchief / bandana tied on the head
            leaf_green = mat("ForagerGreen", "4d7c0f")
            cylinder(a, "kerchief", (0, 0.01, 0.75), (0, 0.02, 0.835), 0.146, leaf_green, 8, 0.1)
            box(a, "knot", (0.05, 0.07, 0.045), (0, 0.145, 0.77), leaf_green)

        def gear_forager():
            # Woven wicker basket on the back filled with red berries
            wicker = mat("Wicker", "b88c4a")
            berry = mat("BerryRed", "d12c42")
            cylinder(a, "basket", (0, 0.185, 0.31), (0, 0.195, 0.56), 0.105, wicker, 8, 0.13)
            rock(a, "berries", (0, 0.195, 0.575), (0.105, 0.105, 0.055), berry)
            for sx in (-0.075, 0.075):
                box(a, "strap", (0.025, 0.24, 0.025), (sx, 0.04, 0.52), leather)

        def hat_toolsmith():
            # Dark forge headband
            band = mat("SmithBand", "27272a")
            cylinder(a, "headband", (0, 0, 0.745), (0, 0, 0.785), 0.138, band, 9)

        def gear_toolsmith():
            # Heavy dark leather blacksmith apron
            apron = mat("SmithApron", "3f2a1d")
            box(a, "smithApron", (0.22, 0.03, 0.3), (0, -0.142, 0.36), apron)
            box(a, "smithStrap", (0.16, 0.025, 0.04), (0, -0.138, 0.52), leather)

        def hat_guard():
            # Iron watchman kettle helm with warm orange-red plume
            cylinder(a, "guardBrim", (0, 0, 0.77), (0, 0, 0.795), 0.175, metal, 9, 0.145)
            cylinder(a, "guardDome", (0, 0, 0.795), (0, 0, 0.89), 0.135, metal, 9, 0.08)
            box(a, "guardPlume", (0.032, 0.14, 0.065), (0, 0.01, 0.90), mat("GuardPlume", "ea580c"))

        def gear_guard():
            # Short watchman shoulder cloak + leather belt
            box(a, "guardCloak", (0.31, 0.04, 0.32), (0, 0.15, 0.41), mat("GuardCloak", "c2410c"), (0.1, 0, 0))
            box(a, "guardBelt", (0.28, 0.20, 0.045), (0, 0, 0.33), leather)

        def hat_healer():
            # Herbalist sage-green kerchief with golden leaf emblem
            sage = mat("HealerSage", "10b981")
            cylinder(a, "healerCap", (0, 0.01, 0.76), (0, 0.02, 0.84), 0.148, sage, 9, 0.105)
            box(a, "healerPin", (0.045, 0.025, 0.055), (0, -0.135, 0.79), gold)

        def gear_healer():
            # Clean cream apothecary apron + green herb pouch at the hip
            box(a, "healerApron", (0.22, 0.03, 0.28), (0, -0.142, 0.36), mat("ApronCream", "f1eadc"))
            box(a, "healerCross", (0.075, 0.018, 0.024), (0, -0.158, 0.42), mat("HealerSage", "10b981"), bevel=0)
            box(a, "healerCrossV", (0.024, 0.018, 0.075), (0, -0.158, 0.42), mat("HealerSage", "10b981"), bevel=0)
            box(a, "herbPouch", (0.08, 0.09, 0.10), (0.14, -0.02, 0.31), leather)
            box(a, "herbSprig", (0.06, 0.05, 0.08), (0.14, -0.02, 0.39), mat("HealerSage", "10b981"))

        for job, hat, gear in (
            ("laborer", hat_laborer, None),
            ("farmer", hat_farmer, None),
            ("builder", hat_builder, gear_builder),
            ("lumberjack", hat_lumberjack, gear_lumberjack),
            ("miner", hat_miner, gear_miner),
            ("forager", hat_forager, gear_forager),
            ("hunter", hat_hunter, gear_hunter),
            ("guard", hat_guard, gear_guard),
            ("tailor", hat_tailor, gear_tailor),
            ("toolsmith", hat_toolsmith, gear_toolsmith),
            ("healer", hat_healer, gear_healer),
        ):
            outfit("Hat", job, hat)
            if gear:
                outfit("Gear", job, gear)

        def bow():
            # Held in the left hand, like the archer's
            pts = [(0.15, HAND_Z + 0.27), (-0.005, HAND_Z + 0.17), (-0.05, HAND_Z), (-0.005, HAND_Z - 0.17), (0.15, HAND_Z - 0.25)]
            for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
                cylinder(a, "bow", (ARM_X, y0 - 0.02, z0), (ARM_X, y1 - 0.02, z1), 0.018, wood, 5)
            cylinder(a, "string", (ARM_X, 0.13, HAND_Z + 0.27), (ARM_X, 0.13, HAND_Z - 0.25), 0.004, dark, 3)

        part(a, "Tool_bow", (ARM_X, 0, HAND_Z), arms["L"], bow)

        def axe():
            handle()
            box(a, "head", (0.03, 0.08, 0.13), (hx, -0.27, hz + 0.045), metal)

        def hammer():
            handle(0.24)
            box(a, "head", (0.07, 0.075, 0.15), (hx, -0.23, hz), mat("StoneDark", "stone_dark"))

        def pickaxe():
            handle()
            cylinder(a, "pickUp", (hx, -0.27, hz), (hx, -0.2, hz + 0.15), 0.028, metal, 4, 0.0)
            cylinder(a, "pickDown", (hx, -0.27, hz), (hx, -0.2, hz - 0.15), 0.028, metal, 4, 0.0)

        def hoe():
            handle(0.36)
            box(a, "blade", (0.11, 0.025, 0.1), (hx, -0.36, hz - 0.045), metal)

        def scissors():
            # Tailor metallic shears
            box(a, "bladeA", (0.018, 0.22, 0.032), (hx - 0.012, -0.15, hz + 0.015), metal, (0.18, 0, 0))
            box(a, "bladeB", (0.018, 0.22, 0.032), (hx + 0.012, -0.15, hz - 0.015), metal, (-0.18, 0, 0))
            box(a, "ring", (0.055, 0.06, 0.055), (hx, -0.02, hz), gold)

        def sickle():
            # Curved forager harvest sickle
            handle(0.14)
            box(a, "curve1", (0.02, 0.14, 0.035), (hx, -0.19, hz + 0.03), metal, (0.35, 0, 0))
            box(a, "curve2", (0.02, 0.12, 0.032), (hx, -0.25, hz + 0.09), metal, (1.0, 0, 0))

        def mortar():
            # Healer wooden pestle + emerald herb sprig
            cylinder(a, "pestle", (hx, -0.02, hz), (hx, -0.22, hz + 0.04), 0.024, wood, 6, 0.032)
            box(a, "herb", (0.06, 0.09, 0.06), (hx, -0.24, hz + 0.06), mat("HealerSage", "10b981"))

        for tool_name, build in (
            ("axe", axe),
            ("hammer", hammer),
            ("pickaxe", pickaxe),
            ("hoe", hoe),
            ("scissors", scissors),
            ("sickle", sickle),
            ("mortar", mortar),
        ):
            tool(tool_name, build)
    elif kind == "soldier":
        def sword():
            handle(0.07)
            box(a, "guard", (0.11, 0.025, 0.035), (hx, -0.08, hz), gold)
            box(a, "blade", (0.022, 0.32, 0.055), (hx, -0.25, hz), metal)
            cylinder(a, "tip", (hx, -0.41, hz), (hx, -0.47, hz), 0.03, metal, 4, 0.0)

        tool("sword", sword)
    elif bandit:
        def weapon():
            big = 1.25 if kind == "bandit_boss" else 1.0
            handle(0.28 * big)
            box(a, "axeHead", (0.03, 0.09, 0.17 * big), (hx, -0.26 * big, hz + 0.04), metal)
            if kind == "bandit_boss":
                box(a, "axeBack", (0.03, 0.09, 0.15), (hx, -0.26 * big, hz - 0.07), metal)

        tool("weapon", weapon)

    sun = bpy.data.lights.new("Sun", "SUN")
    sun.energy = 3
    so = bpy.data.objects.new("Sun", sun)
    bpy.context.scene.collection.objects.link(so)
    so.rotation_euler = (0.7, 0.4, 0.3)
    return a


def export_character(a, filename):
    """Keep the part hierarchy: no joining."""
    col, _ = a
    path = os.path.join(ROOT, "public", "models", "characters", filename + ".glb")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "art", "blender", filename + ".blend"))
    bpy.ops.object.select_all(action="DESELECT")
    for o in col.objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True,
                              export_yup=True, export_animations=False)
    print("DONE", filename, "tris", triangle_count(a), "bytes", os.path.getsize(path))


KINDS = ("villager", "soldier", "archer", "bandit", "bandit_boss")
