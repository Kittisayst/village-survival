"""Phase C: Upgrade v2.0 characters, handcart, and animals with micro-bevel, metallic PBR,
Lao cultural details, and strong top-down silhouettes.
Run with:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python art/blender/upgrade_v2_units.py
"""
import math
import os
import random
import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = r"D:\developer\game\village-survival"
exec(open(os.path.join(ROOT, "art", "blender", "characters.py"), encoding="utf-8").read())

CHAR_OUT = os.path.join(ROOT, "public", "models", "characters")


def export_unit(asset, filename):
    col, root = asset
    path = os.path.join(CHAR_OUT, filename)
    os.makedirs(CHAR_OUT, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in col.objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_animations=False,
    )
    print(f"OK characters/{filename}: {os.path.getsize(path)//1024} KB")


# 1. villager_female.glb — Traditional Lao Sinh + Sash + Hair Bun + Full Hat/Tool/Gear slots
def build_villager_female():
    clear_scene()
    a = new_asset("villager_female")
    root = a[1]
    skin = mat("Skin", "ecbe92", 0.78)
    tunic = mat("Tunic", "d8cfc0", 0.82)
    sinh = mat("Sinh", "5c2d4a", 0.80)
    sinh_hem = mat("SinhHem", "d49b35", 0.72)
    sash = mat("Sash", "b8423e", 0.78)
    hair = mat("Hair", "241c18", 0.85)
    gold = mat_metal("GoldPin", "e6b84c", metal=0.80, rough=0.30)
    leather = mat("Leather", "4a2f1a", 0.76)
    metal = mat_metal("Metal", "c8d2dc", metal=0.82, rough=0.30)
    wood = mat("Timber", "timber", 0.88)

    # Legs (under sinh)
    for name, sx in (("LegL", 0.065), ("LegR", -0.065)):
        def leg(sx=sx):
            cylinder(a, "shin", (sx, 0, HIP), (sx, 0, 0.05), 0.044, skin, 6, 0.036)
            box(a, "foot", (0.075, 0.11, 0.055), (sx, -0.02, 0.028), leather)
        part(a, name, (sx, 0, HIP), root, leg)

    # Body + Lao Sinh + Sash + Head + Hair Bun with golden pin
    def body():
        # Tapered Lao Sinh (skirt) + patterned gold bottom border
        cylinder(a, "sinh_top", (0, 0, 0.36), (0, 0, 0.16), 0.125, sinh, 8, 0.145)
        cylinder(a, "sinh_hem", (0, 0, 0.16), (0, 0, 0.09), 0.145, sinh_hem, 8, 0.152)
        # Blouse / Tunic + diagonal Lao Pha Biang sash
        box(a, "torso", (0.24, 0.16, 0.25), (0, 0, 0.45), tunic)
        box(a, "belt", (0.25, 0.17, 0.04), (0, 0, 0.34), sinh_hem)
        box(a, "sash", (0.07, 0.18, 0.27), (0.05, 0, 0.45), sash, rot=(0, 0.32, 0))
        # Neck + Head (KayKit 3.5-head proportion for top-down clarity)
        cylinder(a, "neck", (0, 0, 0.56), (0, 0, 0.62), 0.048, skin, 6)
        box(a, "head", (0.22, 0.21, 0.22), (0, 0, 0.72), skin, bevel=0.035)
        # Eyes
        for ex in (-0.048, 0.048):
            box(a, "eye", (0.025, 0.015, 0.028), (ex, -0.105, 0.73), hair, bevel=0)
        # Hair cap + Traditional Lao high hair bun + golden pin
        box(a, "hair_top", (0.24, 0.23, 0.11), (0, 0.01, 0.80), hair, bevel=0.025)
        box(a, "hair_back", (0.23, 0.09, 0.18), (0, 0.095, 0.72), hair, bevel=0.02)
        cylinder(a, "bun", (0.04, 0.08, 0.84), (0.07, 0.12, 0.93), 0.072, hair, 7, 0.055)
        cylinder(a, "pin", (-0.01, 0.10, 0.89), (0.15, 0.12, 0.92), 0.010, gold, 5)
        box(a, "flower", (0.045, 0.03, 0.045), (0.09, 0.05, 0.87), mat("Flower", "fde047", 0.6))
    body_obj = part(a, "Body", (0, 0, HIP), root, body)

    # Arms
    def arm_l():
        box(a, "sleeve", (0.085, 0.085, 0.12), (ARM_X, 0, SHOULDER - 0.05), tunic)
        cylinder(a, "fore", (ARM_X, 0, SHOULDER - 0.10), (ARM_X, 0, HAND_Z), 0.036, skin, 6, 0.032)
    part(a, "ArmL", (ARM_X, 0, SHOULDER), root, arm_l)

    def arm_r():
        box(a, "sleeve", (0.085, 0.085, 0.12), (-ARM_X, 0, SHOULDER - 0.05), tunic)
        cylinder(a, "fore", (-ARM_X, 0, SHOULDER - 0.10), (-ARM_X, 0, HAND_Z), 0.036, skin, 6, 0.032)
    arm_r_obj = part(a, "ArmR", (-ARM_X, 0, SHOULDER), root, arm_r)

    # Complete Job Hats & Gear for ALL 11 non-military villager professions (female)
    sage = mat("HealerSage", "10b981", 0.80)
    cream = mat("ApronCream", "f1eadc", 0.84)
    wicker = mat("Wicker", "b88c4a", 0.88)
    berry_red = mat("BerryRed", "d12c42", 0.55)
    plum = mat("TailorPlum", "7c2d5e", 0.80)

    def hat_laborer():
        cylinder(a, "band", (0, 0, 0.80), (0, 0, 0.85), 0.135, mat("LaborBand", "5a7d9a"), 8, 0.13)
    part(a, "Hat_laborer", (0, 0, 0.80), body_obj, hat_laborer)

    def hat_farmer():
        cylinder(a, "brim", (0, 0, 0.82), (0, 0, 0.86), 0.25, mat("Straw", "d4b26a"), 9, 0.18)
        cylinder(a, "crown", (0, 0, 0.86), (0, 0, 0.95), 0.14, mat("Straw", "d4b26a"), 8, 0.04)
    part(a, "Hat_farmer", (0, 0, 0.82), body_obj, hat_farmer)

    def hat_builder():
        cylinder(a, "cap", (0, 0, 0.81), (0, 0, 0.89), 0.145, mat("BuilderCap", "c28538"), 8, 0.11)
    part(a, "Hat_builder", (0, 0, 0.81), body_obj, hat_builder)

    def gear_builder():
        box(a, "belt", (0.27, 0.19, 0.055), (0, 0, 0.34), leather)
        box(a, "pouch", (0.08, 0.09, 0.10), (0.14, -0.02, 0.31), leather)
    part(a, "Gear_builder", (0, 0, 0.34), body_obj, gear_builder)

    def hat_lumberjack():
        cylinder(a, "beanie", (0, 0, 0.81), (0, 0, 0.90), 0.142, mat("LumberRed", "9e2a2b"), 8, 0.10)
    part(a, "Hat_lumberjack", (0, 0, 0.81), body_obj, hat_lumberjack)

    def gear_lumberjack():
        box(a, "pack", (0.18, 0.10, 0.20), (0, 0.14, 0.44), leather)
    part(a, "Gear_lumberjack", (0, 0.14, 0.44), body_obj, gear_lumberjack)

    def hat_miner():
        cylinder(a, "helm", (0, 0, 0.81), (0, 0, 0.91), 0.148, mat("MinerHelm", "64748b"), 8, 0.11)
        box(a, "lamp", (0.055, 0.04, 0.055), (0, -0.14, 0.85), mat_emissive("MinerLamp", "fde047", strength=1.8))
    part(a, "Hat_miner", (0, 0, 0.81), body_obj, hat_miner)

    def gear_miner():
        box(a, "orepack", (0.20, 0.11, 0.22), (0, 0.14, 0.44), leather)
    part(a, "Gear_miner", (0, 0.14, 0.44), body_obj, gear_miner)

    def hat_forager():
        cylinder(a, "kerchief", (0, 0.01, 0.81), (0, 0.02, 0.89), 0.145, mat("ForagerGreen", "4d7c0f"), 8, 0.10)
    part(a, "Hat_forager", (0, 0, 0.81), body_obj, hat_forager)

    def gear_forager():
        cylinder(a, "basket", (0, 0.17, 0.32), (0, 0.18, 0.54), 0.10, wicker, 8, 0.125)
        rock(a, "berries", (0, 0.18, 0.56), (0.095, 0.095, 0.05), berry_red)
    part(a, "Gear_forager", (0, 0.17, 0.44), body_obj, gear_forager)

    def hat_hunter():
        box(a, "hood", (0.26, 0.25, 0.14), (0, 0.02, 0.82), mat("HunterHood", "2e5e32"), bevel=0.02)
    part(a, "Hat_hunter", (0, 0, 0.82), body_obj, hat_hunter)

    def gear_hunter():
        cylinder(a, "quiver", (0.06, 0.15, 0.32), (-0.06, 0.15, 0.60), 0.05, leather, 7)
        box(a, "cloak", (0.28, 0.04, 0.28), (0, 0.13, 0.42), mat("HunterHood", "2e5e32"))
    part(a, "Gear_hunter", (0, 0.14, 0.44), body_obj, gear_hunter)

    def hat_guard():
        cylinder(a, "helm", (0, 0, 0.80), (0, 0, 0.92), 0.145, metal, 8, 0.11)
        box(a, "crest", (0.03, 0.16, 0.07), (0, 0, 0.93), mat("Crest", "ea580c"))
    part(a, "Hat_guard", (0, 0, 0.80), body_obj, hat_guard)

    def gear_guard():
        box(a, "cloak", (0.29, 0.04, 0.30), (0, 0.13, 0.42), mat("GuardCloak", "c2410c"))
    part(a, "Gear_guard", (0, 0.13, 0.42), body_obj, gear_guard)

    def hat_tailor():
        cylinder(a, "beret", (0.02, 0.01, 0.81), (0.02, 0.01, 0.88), 0.165, plum, 9, 0.11)
    part(a, "Hat_tailor", (0, 0, 0.81), body_obj, hat_tailor)

    def gear_tailor():
        box(a, "apron", (0.20, 0.03, 0.25), (0, -0.11, 0.38), cream)
        for sx in (-0.065, 0.065):
            box(a, "tape", (0.022, 0.022, 0.21), (sx, -0.115, 0.46), gold)
    part(a, "Gear_tailor", (0, -0.11, 0.40), body_obj, gear_tailor)

    def hat_toolsmith():
        cylinder(a, "band", (0, 0, 0.79), (0, 0, 0.83), 0.138, mat("SmithBand", "27272a"), 9)
    part(a, "Hat_toolsmith", (0, 0, 0.79), body_obj, hat_toolsmith)

    def gear_toolsmith():
        box(a, "apron", (0.21, 0.03, 0.28), (0, -0.11, 0.38), mat("SmithApron", "3f2a1d"))
    part(a, "Gear_toolsmith", (0, -0.11, 0.38), body_obj, gear_toolsmith)

    def hat_healer():
        cylinder(a, "cap", (0, 0.01, 0.81), (0, 0.02, 0.89), 0.145, sage, 9, 0.105)
        box(a, "pin", (0.042, 0.025, 0.05), (0, -0.13, 0.84), gold)
    part(a, "Hat_healer", (0, 0, 0.81), body_obj, hat_healer)

    def gear_healer():
        box(a, "apron", (0.20, 0.03, 0.26), (0, -0.11, 0.38), cream)
        box(a, "crossH", (0.07, 0.018, 0.022), (0, -0.128, 0.43), sage, bevel=0)
        box(a, "crossV", (0.022, 0.018, 0.07), (0, -0.128, 0.43), sage, bevel=0)
        box(a, "pouch", (0.075, 0.085, 0.095), (0.14, -0.02, 0.32), leather)
        box(a, "sprig", (0.055, 0.05, 0.075), (0.14, -0.02, 0.39), sage)
    part(a, "Gear_healer", (0, -0.11, 0.38), body_obj, gear_healer)

    # Job Tools under ArmR (including scissors, sickle, mortar)
    def tool_axe():
        cylinder(a, "h", (-ARM_X, -0.04, HAND_Z - 0.05), (-ARM_X, -0.34, HAND_Z + 0.06), 0.018, wood, 5)
        box(a, "b", (0.03, 0.12, 0.13), (-ARM_X, -0.32, HAND_Z + 0.09), metal)
    part(a, "Tool_axe", (-ARM_X, 0, HAND_Z), arm_r_obj, tool_axe)

    def tool_pick():
        cylinder(a, "h", (-ARM_X, -0.04, HAND_Z - 0.05), (-ARM_X, -0.34, HAND_Z + 0.06), 0.018, wood, 5)
        box(a, "b", (0.03, 0.04, 0.22), (-ARM_X, -0.33, HAND_Z + 0.06), metal)
    part(a, "Tool_pickaxe", (-ARM_X, 0, HAND_Z), arm_r_obj, tool_pick)

    def tool_hammer():
        cylinder(a, "h", (-ARM_X, -0.04, HAND_Z - 0.04), (-ARM_X, -0.28, HAND_Z + 0.05), 0.018, wood, 5)
        box(a, "b", (0.07, 0.10, 0.08), (-ARM_X, -0.28, HAND_Z + 0.07), metal)
    part(a, "Tool_hammer", (-ARM_X, 0, HAND_Z), arm_r_obj, tool_hammer)

    def tool_hoe():
        cylinder(a, "h", (-ARM_X, -0.04, HAND_Z - 0.05), (-ARM_X, -0.38, HAND_Z + 0.08), 0.018, wood, 5)
        box(a, "b", (0.09, 0.03, 0.08), (-ARM_X, -0.38, HAND_Z + 0.03), metal)
    part(a, "Tool_hoe", (-ARM_X, 0, HAND_Z), arm_r_obj, tool_hoe)

    def tool_bow():
        cylinder(a, "b1", (-ARM_X, -0.08, HAND_Z), (-ARM_X, -0.14, HAND_Z + 0.24), 0.016, wood, 5)
        cylinder(a, "b2", (-ARM_X, -0.08, HAND_Z), (-ARM_X, -0.14, HAND_Z - 0.24), 0.016, wood, 5)
    part(a, "Tool_bow", (-ARM_X, 0, HAND_Z), arm_r_obj, tool_bow)

    def tool_scissors():
        box(a, "bA", (0.018, 0.22, 0.032), (-ARM_X - 0.012, -0.15, HAND_Z + 0.015), metal, (0.18, 0, 0))
        box(a, "bB", (0.018, 0.22, 0.032), (-ARM_X + 0.012, -0.15, HAND_Z - 0.015), metal, (-0.18, 0, 0))
        box(a, "ring", (0.055, 0.06, 0.055), (-ARM_X, -0.02, HAND_Z), gold)
    part(a, "Tool_scissors", (-ARM_X, 0, HAND_Z), arm_r_obj, tool_scissors)

    def tool_sickle():
        cylinder(a, "h", (-ARM_X, -0.02, HAND_Z), (-ARM_X, -0.15, HAND_Z + 0.02), 0.016, wood, 5)
        box(a, "c1", (0.02, 0.14, 0.035), (-ARM_X, -0.20, HAND_Z + 0.04), metal, (0.35, 0, 0))
        box(a, "c2", (0.02, 0.11, 0.030), (-ARM_X, -0.25, HAND_Z + 0.09), metal, (1.0, 0, 0))
    part(a, "Tool_sickle", (-ARM_X, 0, HAND_Z), arm_r_obj, tool_sickle)

    def tool_mortar():
        cylinder(a, "p", (-ARM_X, -0.02, HAND_Z), (-ARM_X, -0.22, HAND_Z + 0.04), 0.024, wood, 6, 0.032)
        box(a, "herb", (0.06, 0.08, 0.06), (-ARM_X, -0.24, HAND_Z + 0.06), sage)
    part(a, "Tool_mortar", (-ARM_X, 0, HAND_Z), arm_r_obj, tool_mortar)

    export_unit(a, "villager_female.glb")


# 2. shieldbearer.glb — Heavy Armored Tank with Tower Shield + Crest Helmet
def build_shieldbearer():
    clear_scene()
    a = new_asset("shieldbearer")
    root = a[1]
    skin = mat("Skin", "e8b98a", 0.78)
    steel = mat_metal("Armor", "9aa8b8", metal=0.84, rough=0.28)
    dark_steel = mat_metal("ArmorDark", "4f5b69", metal=0.80, rough=0.35)
    tunic = mat("Tunic", "1e40af", 0.78)
    gold = mat_metal("GoldTrim", "e2b444", metal=0.82, rough=0.30)
    leather = mat("Leather", "4a2f1a", 0.76)

    for name, sx in (("LegL", 0.075), ("LegR", -0.075)):
        def leg(sx=sx):
            box(a, "greave", (0.10, 0.10, 0.22), (sx, 0, 0.14), dark_steel)
            box(a, "boot", (0.10, 0.14, 0.07), (sx, -0.02, 0.035), leather)
        part(a, name, (sx, 0, HIP), root, leg)

    def body():
        box(a, "cuirass", (0.30, 0.21, 0.28), (0, 0, 0.44), steel)
        box(a, "tabard", (0.22, 0.22, 0.20), (0, -0.01, 0.30), tunic)
        box(a, "belt", (0.31, 0.22, 0.045), (0, 0, 0.31), leather)
        box(a, "buckle", (0.06, 0.04, 0.05), (0, -0.11, 0.31), gold)
        # Pauldrons (Synty chunky style)
        for sx in (-0.19, 0.19):
            box(a, "pauldron", (0.12, 0.16, 0.11), (sx, 0, 0.56), steel)
            box(a, "trim", (0.13, 0.17, 0.025), (sx, 0, 0.51), gold)
        # Head + Visored Great Helm + Crest
        box(a, "head", (0.22, 0.21, 0.22), (0, 0, 0.72), skin, bevel=0.03)
        cylinder(a, "helm", (0, 0, 0.74), (0, 0, 0.90), 0.15, steel, 8, 0.12)
        box(a, "visor", (0.20, 0.06, 0.05), (0, -0.11, 0.76), dark_steel)
        box(a, "crest", (0.04, 0.18, 0.09), (0, 0.01, 0.93), tunic)
    part(a, "Body", (0, 0, HIP), root, body)

    # Left arm holds giant metallic Tower Shield
    def arm_l():
        box(a, "arm", (0.095, 0.095, 0.24), (ARM_X + 0.02, 0, SHOULDER - 0.11), dark_steel)
        # Tower shield
        box(a, "shield_body", (0.05, 0.34, 0.52), (ARM_X + 0.08, -0.10, HAND_Z + 0.05), tunic)
        box(a, "shield_rim", (0.06, 0.38, 0.56), (ARM_X + 0.07, -0.10, HAND_Z + 0.05), steel)
        box(a, "shield_boss", (0.04, 0.10, 0.12), (ARM_X + 0.11, -0.10, HAND_Z + 0.07), gold)
    part(a, "ArmL", (ARM_X + 0.02, 0, SHOULDER), root, arm_l)

    # Right arm holds sturdy metallic short sword
    def arm_r():
        box(a, "arm", (0.095, 0.095, 0.24), (-ARM_X - 0.02, 0, SHOULDER - 0.11), dark_steel)
        cylinder(a, "hilt", (-ARM_X - 0.02, -0.02, HAND_Z), (-ARM_X - 0.02, -0.14, HAND_Z), 0.02, leather, 5)
        box(a, "guard", (0.11, 0.03, 0.03), (-ARM_X - 0.02, -0.14, HAND_Z), gold)
        box(a, "blade", (0.045, 0.36, 0.025), (-ARM_X - 0.02, -0.33, HAND_Z), steel)
    part(a, "ArmR", (-ARM_X - 0.02, 0, SHOULDER), root, arm_r)

    export_unit(a, "shieldbearer.glb")


# 3. bandit_archer.glb & 4. bandit_raider.glb
def build_bandit_archer():
    clear_scene()
    a = new_asset("bandit_archer")
    root = a[1]
    skin = mat("Skin", "d9a87c", 0.78)
    cloak = mat("Tunic", "6d1e1e", 0.84)
    leather = mat("Leather", "38261a", 0.78)
    wood = mat("Timber", "7c4a24", 0.86)
    metal = mat_metal("Metal", "9ca3af", metal=0.78, rough=0.34)

    for name, sx in (("LegL", 0.068), ("LegR", -0.068)):
        def leg(sx=sx):
            box(a, "l", (0.085, 0.09, 0.24), (sx, 0, 0.14), leather)
        part(a, name, (sx, 0, HIP), root, leg)

    def body():
        box(a, "torso", (0.25, 0.17, 0.26), (0, 0, 0.44), cloak)
        box(a, "cape", (0.26, 0.05, 0.32), (0, 0.10, 0.40), cloak)
        cylinder(a, "quiver", (0.07, 0.13, 0.35), (0.11, 0.14, 0.62), 0.045, leather, 6)
        box(a, "head", (0.21, 0.20, 0.21), (0, 0, 0.71), skin, bevel=0.03)
        box(a, "mask", (0.22, 0.06, 0.08), (0, -0.09, 0.66), leather)
        box(a, "hood", (0.25, 0.25, 0.16), (0, 0.02, 0.78), cloak, bevel=0.025)
    part(a, "Body", (0, 0, HIP), root, body)

    def arm_l():
        box(a, "arm", (0.08, 0.08, 0.23), (ARM_X, 0, SHOULDER - 0.10), cloak)
        # Recurve bow
        cylinder(a, "bow1", (ARM_X, -0.08, HAND_Z), (ARM_X, -0.15, HAND_Z + 0.28), 0.018, wood, 5)
        cylinder(a, "bow2", (ARM_X, -0.08, HAND_Z), (ARM_X, -0.15, HAND_Z - 0.28), 0.018, wood, 5)
    part(a, "ArmL", (ARM_X, 0, SHOULDER), root, arm_l)

    def arm_r():
        box(a, "arm", (0.08, 0.08, 0.23), (-ARM_X, 0, SHOULDER - 0.10), cloak)
        cylinder(a, "arrow", (-ARM_X, -0.04, HAND_Z), (-ARM_X, -0.34, HAND_Z), 0.010, wood, 4)
        box(a, "tip", (0.025, 0.05, 0.025), (-ARM_X, -0.36, HAND_Z), metal)
    part(a, "ArmR", (-ARM_X, 0, SHOULDER), root, arm_r)
    export_unit(a, "bandit_archer.glb")


def build_bandit_raider():
    clear_scene()
    a = new_asset("bandit_raider")
    root = a[1]
    skin = mat("Skin", "d49e72", 0.78)
    tunic = mat("Tunic", "5c1414", 0.84)
    iron = mat_metal("Armor", "545b64", metal=0.82, rough=0.34)
    blade = mat_metal("Blade", "b8c2cc", metal=0.86, rough=0.26)
    leather = mat("Leather", "382214", 0.78)
    wood = mat("Timber", "5c3419", 0.88)

    for name, sx in (("LegL", 0.08), ("LegR", -0.08)):
        def leg(sx=sx):
            box(a, "l", (0.105, 0.11, 0.25), (sx, 0, 0.14), leather)
        part(a, name, (sx, 0, HIP), root, leg)

    def body():
        box(a, "torso", (0.31, 0.22, 0.29), (0, 0, 0.45), tunic)
        box(a, "plate", (0.28, 0.23, 0.16), (0, -0.01, 0.48), iron)
        for sx in (-0.20, 0.20):
            box(a, "pauldron", (0.12, 0.16, 0.12), (sx, 0, 0.56), iron)
            cylinder(a, "spike", (sx, 0, 0.62), (sx * 1.25, 0, 0.72), 0.028, blade, 5, 0.004)
        box(a, "head", (0.23, 0.22, 0.22), (0, 0, 0.73), skin, bevel=0.03)
        cylinder(a, "helm", (0, 0, 0.78), (0, 0, 0.90), 0.15, iron, 8, 0.12)
        for sx in (-0.12, 0.12):
            cylinder(a, "horn", (sx, 0, 0.84), (sx * 1.9, -0.04, 0.96), 0.030, mat("Horn", "e8dec8"), 5, 0.006)
    part(a, "Body", (0, 0, HIP), root, body)

    def arm_l():
        box(a, "arm", (0.10, 0.10, 0.24), (ARM_X + 0.03, 0, SHOULDER - 0.10), leather)
    part(a, "ArmL", (ARM_X + 0.03, 0, SHOULDER), root, arm_l)

    def arm_r():
        box(a, "arm", (0.10, 0.10, 0.24), (-ARM_X - 0.03, 0, SHOULDER - 0.10), leather)
        # Massive double-bladed siege war axe
        cylinder(a, "haft", (-ARM_X - 0.03, 0.05, HAND_Z - 0.08), (-ARM_X - 0.03, -0.48, HAND_Z + 0.10), 0.024, wood, 6)
        box(a, "axe1", (0.04, 0.18, 0.26), (-ARM_X - 0.03, -0.44, HAND_Z + 0.11), blade)
    part(a, "ArmR", (-ARM_X - 0.03, 0, SHOULDER), root, arm_r)
    export_unit(a, "bandit_raider.glb")


# 5. handcart.glb — Spoked Wheels + Iron Rims + Slatted Wooden Cart
def build_handcart():
    clear_scene()
    a = new_asset("handcart")
    wood = mat("Wood", "b07a42", 0.86)
    timber = mat("Timber", "5c381a", 0.88)
    iron = mat_metal("IronRim", "525964", metal=0.80, rough=0.34)
    # Cargo bed
    box(a, "floor", (0.48, 0.64, 0.04), (0, 0, 0.24), wood)
    for sx in (-0.23, 0.23):
        box(a, "side_b", (0.04, 0.64, 0.07), (sx, 0, 0.30), wood)
        box(a, "side_t", (0.04, 0.64, 0.07), (sx, 0, 0.42), wood)
        for sy in (-0.28, 0.0, 0.28):
            box(a, "post", (0.045, 0.045, 0.24), (sx, sy, 0.35), timber)
    box(a, "front", (0.48, 0.04, 0.22), (0, -0.31, 0.35), wood)
    box(a, "back", (0.48, 0.04, 0.16), (0, 0.31, 0.32), wood)
    # Push handles extending toward +Y (behind cart, toward villager)
    for sx in (-0.21, 0.21):
        cylinder(a, "handle", (sx, 0.30, 0.28), (sx, 0.72, 0.42), 0.025, timber, 6)
    # Axle & 2 spoked wheels with iron rims
    cylinder(a, "axle", (-0.32, 0, 0.20), (0.32, 0, 0.20), 0.025, iron, 6)
    for sx in (-0.30, 0.30):
        cylinder(a, "rim", (sx - 0.025, 0, 0.20), (sx + 0.025, 0, 0.20), 0.20, iron, 12)
        cylinder(a, "wood_w", (sx - 0.028, 0, 0.20), (sx + 0.028, 0, 0.20), 0.175, timber, 12)
        cylinder(a, "hub", (sx - 0.04, 0, 0.20), (sx + 0.04, 0, 0.20), 0.045, iron, 8)
    export_unit(a, "handcart.glb")


# 6. boar.glb — Bristled Wild Boar with Curved Ivory Tusks
def build_boar():
    clear_scene()
    a = new_asset("boar")
    root = a[1]
    fur = mat("Fur", "523928", 0.90)
    mane = mat("Mane", "2e2018", 0.92)
    tusk = mat("Tusk", "f2ead6", 0.45)
    dark = mat("Dark", "1e1916", 0.85)
    hip = 0.20
    for name, x, y in (("LegFL", 0.10, -0.15), ("LegFR", -0.10, -0.15), ("LegBL", 0.10, 0.16), ("LegBR", -0.10, 0.16)):
        def leg(x=x, y=y):
            cylinder(a, "l", (x, y, hip + 0.04), (x, y, 0.04), 0.042, fur, 6, 0.032)
            box(a, "hoof", (0.055, 0.07, 0.045), (x, y - 0.01, 0.022), dark)
        part(a, name, (x, y, hip), root, leg)

    def body():
        box(a, "torso", (0.28, 0.46, 0.26), (0, 0.0, 0.34), fur, bevel=0.045)
        box(a, "ridge", (0.08, 0.40, 0.08), (0, -0.02, 0.49), mane, bevel=0.02)
    part(a, "Body", (0, 0, hip), root, body)

    def head():
        box(a, "skull", (0.22, 0.22, 0.20), (0, -0.30, 0.34), fur, bevel=0.035)
        cylinder(a, "snout", (0, -0.39, 0.30), (0, -0.49, 0.28), 0.075, mat("Snout", "8c614c"), 7, 0.062)
        for sx in (-0.09, 0.09):
            cylinder(a, "tusk", (sx, -0.42, 0.27), (sx * 1.45, -0.49, 0.37), 0.022, tusk, 5, 0.005)
            box(a, "ear", (0.05, 0.04, 0.07), (sx * 0.9, -0.25, 0.46), fur)
            box(a, "eye", (0.025, 0.02, 0.025), (sx * 0.8, -0.40, 0.39), dark, bevel=0)
    part(a, "Head", (0, -0.22, 0.34), root, head)

    def tail():
        cylinder(a, "t", (0, 0.23, 0.36), (0, 0.34, 0.30), 0.018, mane, 5, 0.012)
    part(a, "Tail", (0, 0.23, 0.36), root, tail)
    export_unit(a, "boar.glb")


# 7. alpha_wolf.glb — Frost-Maned Alpha Wolf with Glowing Amber Eyes
def build_alpha_wolf():
    clear_scene()
    a = new_asset("alpha_wolf")
    root = a[1]
    fur = mat("Fur", "374151", 0.88)
    mane = mat("Mane", "cbd5e1", 0.84)
    dark = mat("Dark", "111827", 0.88)
    eye = mat_emissive("Eye", "facc15", strength=2.2)
    hip = 0.32
    for name, x, y in (("LegFL", 0.12, -0.22), ("LegFR", -0.12, -0.22), ("LegBL", 0.12, 0.24), ("LegBR", -0.12, 0.24)):
        def leg(x=x, y=y):
            cylinder(a, "l", (x, y, hip + 0.05), (x, y, 0.05), 0.052, fur, 6, 0.038)
            box(a, "paw", (0.08, 0.11, 0.05), (x, y - 0.02, 0.025), dark)
        part(a, name, (x, y, hip), root, leg)

    def body():
        box(a, "chest", (0.30, 0.30, 0.26), (0, -0.15, 0.46), fur, bevel=0.045)
        box(a, "rump", (0.24, 0.30, 0.22), (0, 0.18, 0.43), fur, bevel=0.04)
        # Dramatic layered frost mane
        box(a, "mane1", (0.36, 0.22, 0.28), (0, -0.24, 0.50), mane, bevel=0.04)
        box(a, "mane2", (0.28, 0.18, 0.14), (0, -0.16, 0.62), mane, bevel=0.03)
    part(a, "Body", (0, 0, hip), root, body)

    def head():
        box(a, "skull", (0.22, 0.22, 0.20), (0, -0.44, 0.62), fur, bevel=0.035)
        box(a, "muzzle", (0.12, 0.19, 0.10), (0, -0.59, 0.58), mane, bevel=0.02)
        box(a, "nose", (0.06, 0.04, 0.045), (0, -0.69, 0.60), dark)
        for sx in (-0.085, 0.085):
            cylinder(a, "ear", (sx, -0.38, 0.70), (sx * 1.25, -0.36, 0.88), 0.052, fur, 4, 0.005)
            box(a, "eye", (0.032, 0.02, 0.030), (sx * 0.75, -0.55, 0.65), eye, bevel=0)
    part(a, "Head", (0, -0.32, 0.56), root, head)

    def tail():
        cylinder(a, "t", (0, 0.32, 0.45), (0, 0.64, 0.56), 0.068, mane, 6, 0.024)
    part(a, "Tail", (0, 0.32, 0.45), root, tail)
    export_unit(a, "alpha_wolf.glb")


build_villager_female()
build_shieldbearer()
build_bandit_archer()
build_bandit_raider()
build_handcart()
build_boar()
build_alpha_wolf()
print("ALL PHASE C V2 UNITS UPGRADED!")
