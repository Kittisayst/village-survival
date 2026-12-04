"""Phase D: Stylized Low-Poly Building Upgrades (Lao Stilt Houses, Grand Town Hall,
Apothecary, Coal Mine, Tailor Lv.2, Toolsmith Lv.1/2) + re-exporting upgraded building scripts.
Run with:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python art/blender/upgrade_buildings.py
"""
import math
import os
import random
import bmesh
import bpy
from mathutils import Vector

ROOT = r"D:\developer\game\village-survival"
exec(open(os.path.join(ROOT, "art", "blender", "common.py"), encoding="utf-8").read())


def lao_ridge_finials(a, w, z_top, over=0.14, at=(0, 0), gold=False):
    """Traditional Lao crossed gable finials (ຂາປາ / Kalae) on both ends of the roof ridge."""
    ax, ay = at
    hw = w / 2 + over
    m = mat_metal("GoldFinial", "e6b84c", metal=0.78, rough=0.32) if gold else mat("Timber", "timber")
    for sx in (-1, 1):
        x = ax + sx * (hw - 0.02)
        cylinder(a, f"FinL{sx}", (x, ay - 0.12, z_top - 0.08), (x, ay + 0.14, z_top + 0.24), 0.026, m, 5, 0.012)
        cylinder(a, f"FinR{sx}", (x, ay + 0.12, z_top - 0.08), (x, ay - 0.14, z_top + 0.24), 0.026, m, 5, 0.012)


def water_jar(a, name, x, y, z=0.0):
    """Traditional Lao terracotta drinking water jar (ໄຫນ້ຳ)."""
    m_clay = mat("Terracotta", "a85232", 0.78)
    m_lid = mat("Wood", "wood")
    cylinder(a, name + "B", (x, y, z), (x, y, z + 0.18), 0.08, m_clay, 8, 0.11)
    cylinder(a, name + "T", (x, y, z + 0.18), (x, y, z + 0.28), 0.11, m_clay, 8, 0.07)
    cylinder(a, name + "L", (x, y, z + 0.28), (x, y, z + 0.31), 0.08, m_lid, 8, 0.06)


def lantern(a, name, x, y, z):
    """Warm hanging lantern that glows at night."""
    m_iron = mat_metal("IronDark", "3c424a", metal=0.78, rough=0.36)
    m_glow = mat_emissive("LanternGlow", "ffbe55", strength=1.9)
    cylinder(a, name + "Hook", (x, y, z + 0.14), (x, y, z + 0.07), 0.012, m_iron, 4)
    box(a, name + "Core", (0.09, 0.09, 0.12), (x, y, z), m_glow, bevel=0.01)
    box(a, name + "Cap", (0.12, 0.12, 0.03), (x, y, z + 0.07), m_iron, bevel=0.005)


def ladder(a, name, x, y_bot, y_top, z_bot, z_top, w=0.28):
    m = mat("Timber", "timber")
    for sx in (-w / 2, w / 2):
        cylinder(a, f"{name}Rail{sx}", (x + sx, y_bot, z_bot), (x + sx, y_top, z_top), 0.022, m, 5)
    for k in range(1, 4):
        t = k / 4
        y = y_bot + (y_top - y_bot) * t
        z = z_bot + (z_top - z_bot) * t
        cylinder(a, f"{name}Rung{k}", (x - w / 2, y, z), (x + w / 2, y, z), 0.016, m, 5)


# ==============================================================================
# 1. HOUSE Lv.1, Lv.2, Lv.3 (Traditional Lao Elevated Stilt House — ເຮືອນລາວ)
# ==============================================================================
def build_houses():
    for lv in (1, 2, 3):
        clear_scene()
        a = new_asset(f"HouseLv{lv}")
        w, d = (1.36, 1.18) if lv == 1 else ((1.50, 1.32) if lv == 2 else (1.64, 1.44))
        stilt_h = 0.34 if lv == 1 else (0.38 if lv == 2 else 0.42)
        wall_h = 0.72 if lv == 1 else (0.80 if lv == 2 else 0.88)
        rise = 0.62 if lv == 1 else (0.72 if lv == 2 else 0.82)
        roof_mat = mat("Roof", "thatch" if lv == 1 else ("tile_red" if lv == 2 else "tile_blue"), 0.85)
        wall_mat = mat("Wall", "wood_wall" if lv == 1 else "plaster", 0.88)
        timber = mat("Timber", "timber")
        wood = mat("Wood", "wood")

        # Stone footings + Elevated timber stilts
        for sx in (-w / 2 + 0.12, 0, w / 2 - 0.12):
            for sy in (-d / 2 - 0.16, 0, d / 2 - 0.12):
                box(a, "Footing", (0.16, 0.16, 0.08), (sx, sy, 0.04), mat("StoneDark", "stone_dark"))
                cylinder(a, "Stilt", (sx, sy, 0.06), (sx, sy, stilt_h), 0.055, timber, 6)

        # Raised wooden deck + front veranda (ຊານບ້ານ)
        box(a, "Deck", (w + 0.14, d + 0.38, 0.07), (0, -0.14, stilt_h), wood)
        # Veranda low railing
        for sx in (-w / 2, w / 2):
            box(a, "RailS", (0.04, 0.32, 0.24), (sx, -d / 2 - 0.14, stilt_h + 0.15), timber)
        box(a, "RailFL", (w * 0.34, 0.04, 0.22), (-w * 0.32, -d / 2 - 0.30, stilt_h + 0.15), timber)
        box(a, "RailFR", (w * 0.34, 0.04, 0.22), (w * 0.32, -d / 2 - 0.30, stilt_h + 0.15), timber)
        ladder(a, "Stairs", 0, -d / 2 - 0.56, -d / 2 - 0.30, 0.0, stilt_h + 0.02, w=0.34)
        water_jar(a, "Jar", w * 0.36, -d / 2 - 0.18, stilt_h + 0.03)
        log_stack(a, -w * 0.25, 0.05, z=0.0, length=0.45, r=0.05, rows=2)

        # Main house walls + corner timber framing
        z0 = stilt_h + 0.035
        box(a, "Walls", (w, d, wall_h), (0, 0.04, z0 + wall_h / 2), wall_mat)
        posts(a, w + 0.03, d + 0.03, z0, z0 + wall_h, r=0.055, at=(0, 0.04))
        door(a, 0, -d / 2 + 0.04, h=0.58, w=0.34, z=z0)
        window(a, "WinL", (-w * 0.33, -d / 2 + 0.04, z0 + wall_h * 0.56), axis="y", sign=-1, s=0.22)
        window(a, "WinR", (w * 0.33, -d / 2 + 0.04, z0 + wall_h * 0.56), axis="y", sign=-1, s=0.22)
        window(a, "WinSideL", (-w / 2, 0.04, z0 + wall_h * 0.56), axis="x", sign=-1, s=0.22)
        window(a, "WinSideR", (w / 2, 0.04, z0 + wall_h * 0.56), axis="x", sign=1, s=0.22)

        # Steep Lao gable roof + crossed ridge finials
        z_roof = z0 + wall_h
        gable_ends(a, w, d, z_roof, rise, wall_mat, at=(0, 0.04))
        gable_roof(a, "Roof", w, d + 0.26, z_roof, rise, roof_mat, over=0.18, thick=0.08, at=(0, -0.04), rows=4 + lv)
        lao_ridge_finials(a, w, z_roof + rise + 0.08, over=0.18, at=(0, -0.04), gold=(lv == 3))
        if lv >= 2:
            chimney(a, w * 0.32, d * 0.22, z_roof + 0.15, z_roof + rise + 0.42)
            lantern(a, "PorchLamp", -w * 0.38, -d / 2 - 0.24, z_roof - 0.12)
        if lv == 3:
            flag(a, w * 0.44, -d / 2 - 0.22, z0, z_roof + 0.55, color="c82333")

        print(f"OK buildings/house_lv{lv}.glb:", export_glb(a, f"buildings/house_lv{lv}.glb") // 1024, "KB")


# ==============================================================================
# 2. TOWN HALL Lv.1, Lv.2, Lv.3 (Grand Lao Sala / Village Hall — ສາລາກາງ)
# ==============================================================================
def build_town_halls():
    for lv in (1, 2, 3):
        clear_scene()
        a = new_asset(f"TownHallLv{lv}")
        w, d = 2.35, 2.05
        plinth_h = 0.24 + lv * 0.05
        wall_h = 0.95 + lv * 0.12
        rise = 0.85 + lv * 0.14
        roof_mat = mat("Roof", "thatch" if lv == 1 else ("tile_red" if lv == 2 else "tile_blue"), 0.82)
        wall_mat = mat("Wall", "wood_wall" if lv == 1 else "plaster", 0.86)
        timber = mat("Timber", "timber")
        gold = mat_metal("GoldTrim", "e6b84c", metal=0.80, rough=0.30)

        # Broad stone plinth & entrance steps
        slab(a, w + 0.42, d + 0.52, h=plinth_h)
        box(a, "Steps", (0.95, 0.36, plinth_h * 0.55), (0, -(d + 0.52) / 2 - 0.14, plinth_h * 0.28), mat("Stone", "stone"))

        # Main hall body & colonnade pillars
        box(a, "Hall", (w, d, wall_h), (0, 0.08, plinth_h + wall_h / 2), wall_mat)
        posts(a, w + 0.06, d + 0.06, plinth_h, plinth_h + wall_h, r=0.08, at=(0, 0.08))
        for sx in (-0.85, -0.35, 0.35, 0.85):
            cylinder(a, "Col", (sx, -d / 2 - 0.16, plinth_h), (sx, -d / 2 - 0.16, plinth_h + wall_h), 0.065, timber, 7)

        door(a, 0, -d / 2 + 0.08, h=0.76, w=0.52, z=plinth_h)
        for sx in (-0.68, 0.68):
            window(a, f"WF{sx}", (sx, -d / 2 + 0.08, plinth_h + wall_h * 0.55), axis="y", sign=-1, s=0.30)
            lantern(a, f"Lantern{sx}", sx * 1.1, -d / 2 - 0.18, plinth_h + wall_h - 0.18)
        for sy in (-0.38, 0.46):
            window(a, f"WL{sy}", (-w / 2, sy, plinth_h + wall_h * 0.55), axis="x", sign=-1, s=0.28)
            window(a, f"WR{sy}", (w / 2, sy, plinth_h + wall_h * 0.55), axis="x", sign=1, s=0.28)

        # Tier 1 steep gable roof
        z_roof = plinth_h + wall_h
        gable_ends(a, w, d, z_roof, rise, wall_mat, at=(0, 0.08))
        gable_roof(a, "Roof1", w, d + 0.45, z_roof, rise, roof_mat, over=0.24, thick=0.09, at=(0, -0.02), rows=5)
        lao_ridge_finials(a, w, z_roof + rise + 0.09, over=0.24, at=(0, -0.02), gold=(lv >= 2))

        # Lv.2 & Lv.3: Upper clerestory lantern tier (multi-tiered Lao Sala silhouette!)
        if lv >= 2:
            tw, td, th = w * 0.56, d * 0.54, 0.46
            zt = z_roof + rise * 0.52
            box(a, "UpperWalls", (tw, td, th), (0, 0.06, zt + th / 2), wall_mat)
            gable_ends(a, tw, td, zt + th, 0.46, wall_mat, at=(0, 0.06))
            gable_roof(a, "Roof2", tw, td, zt + th, 0.46, roof_mat, over=0.16, thick=0.07, at=(0, 0.06), rows=3)
            lao_ridge_finials(a, tw, zt + th + 0.46 + 0.07, over=0.16, at=(0, 0.06), gold=True)
        if lv == 3:
            # Golden spire & twin village banners
            cylinder(a, "Spire", (0, 0.06, z_roof + rise + 0.65), (0, 0.06, z_roof + rise + 1.25), 0.055, gold, 6, 0.008)
            flag(a, -w / 2 - 0.14, -d / 2 - 0.18, plinth_h, z_roof + 0.70, color="1d4ed8")
            flag(a, w / 2 + 0.14, -d / 2 - 0.18, plinth_h, z_roof + 0.70, color="b91c1c")

        print(f"OK buildings/town_hall_lv{lv}.glb:", export_glb(a, f"buildings/town_hall_lv{lv}.glb") // 1024, "KB")


# ==============================================================================
# 3. APOTHECARY Lv.1 & Lv.2 (ໂຮງຢາສະໝຸນໄພ — Herb Beds, Drying Rack, Cauldron)
# ==============================================================================
def build_apothecary():
    for lv in (1, 2):
        clear_scene()
        a = new_asset(f"ApothecaryLv{lv}")
        w, d, h = 1.65, 1.45, 0.92 if lv == 1 else 1.05
        rise = 0.68 if lv == 1 else 0.78
        roof_mat = mat("Roof", "2e6f40" if lv == 1 else "1f5c3a", 0.84)
        wall_mat = mat("Wall", "plaster", 0.88)
        timber = mat("Timber", "timber")
        herb_green = mat("HerbLeaf", "10b981", 0.84)
        herb_flower = mat("HerbFlower", "fde047", 0.65)
        iron = mat_metal("CauldronIron", "374151", metal=0.78, rough=0.35)
        ember = mat_emissive("HearthGlow", "f97316", strength=2.0)

        slab(a, 2.25, 2.05, h=0.12)
        box(a, "Body", (w, d, h), (-0.12, 0.08, 0.12 + h / 2), wall_mat)
        posts(a, w + 0.04, d + 0.04, 0.12, 0.12 + h, r=0.06, at=(-0.12, 0.08))
        door(a, -0.12, -d / 2 + 0.08, h=0.64, w=0.36, z=0.12)
        window(a, "WinF", (-0.60, -d / 2 + 0.08, 0.58), axis="y", sign=-1, s=0.24)
        window(a, "WinR", (-0.12 + w / 2, 0.08, 0.58), axis="x", sign=1, s=0.24)
        gable_ends(a, w, d, 0.12 + h, rise, wall_mat, at=(-0.12, 0.08))
        gable_roof(a, "Roof", w, d, 0.12 + h, rise, roof_mat, over=0.18, thick=0.075, at=(-0.12, 0.08), rows=4 + lv)
        lao_ridge_finials(a, w, 0.12 + h + rise + 0.075, over=0.18, at=(-0.12, 0.08), gold=(lv == 2))
        chimney(a, -0.58, 0.42, 0.12 + h + 0.1, 0.12 + h + rise + 0.40)

        # Raised herb garden bed on the right
        box(a, "BedFrame", (0.52, 0.82, 0.16), (0.86, 0.05, 0.20), timber)
        box(a, "BedSoil", (0.44, 0.74, 0.08), (0.86, 0.05, 0.26), mat("Earth", "earth"))
        for i, sy in enumerate((-0.22, 0.05, 0.30)):
            rock(a, f"HerbClump{i}", (0.86, sy, 0.34), (0.14, 0.13, 0.10), herb_green)
            rock(a, f"Blossom{i}", (0.86, sy, 0.43), (0.06, 0.06, 0.05), herb_flower)

        # Outdoor boiling cauldron over glowing hearth + hanging drying rack
        cylinder(a, "FireBase", (0.68, -0.68, 0.12), (0.68, -0.68, 0.22), 0.18, ember, 8)
        cylinder(a, "Cauldron", (0.68, -0.68, 0.20), (0.68, -0.68, 0.44), 0.19, iron, 9, 0.16)
        # Hanging green herb sign / lantern
        lantern(a, "ApoLamp", 0.32, -0.78, 0.88)
        if lv == 2:
            # Wooden herb drying rack on left
            cylinder(a, "RackL", (-1.04, -0.25, 0.12), (-1.04, -0.25, 0.78), 0.03, timber, 5)
            cylinder(a, "RackR", (-1.04, 0.40, 0.12), (-1.04, 0.40, 0.78), 0.03, timber, 5)
            cylinder(a, "RackBar", (-1.04, -0.28, 0.74), (-1.04, 0.43, 0.74), 0.025, timber, 5)
            for k in range(3):
                cylinder(a, f"Bundle{k}", (-1.04, -0.10 + k * 0.18, 0.72), (-1.04, -0.10 + k * 0.18, 0.50), 0.045, herb_green, 5, 0.02)

        print(f"OK buildings/apothecary_lv{lv}.glb:", export_glb(a, f"buildings/apothecary_lv{lv}.glb") // 1024, "KB")


# ==============================================================================
# 4. COAL MINE Lv.1 & Lv.2 (ເໝືອງຖ່ານຫີນ — Timber Portal, Rails, Coal Cart, Lantern)
# ==============================================================================
def build_coal_mine():
    for lv in (1, 2):
        clear_scene()
        a = new_asset(f"CoalMineLv{lv}")
        timber = mat("Timber", "timber")
        rock_m = mat("StoneDark", "4b4f56", 0.92)
        coal_m = mat_metal("CoalShiny", "17191e", metal=0.48, rough=0.22)
        iron = mat_metal("IronRail", "64748b", metal=0.80, rough=0.34)
        dark = mat("MineVoid", "0e1014", 0.98)

        # Rocky hillside mound behind portal
        rock(a, "HillMain", (0, 0.35, 0.62), (1.05, 0.72, 0.74), rock_m)
        rock(a, "HillL", (-0.68, 0.42, 0.42), (0.55, 0.52, 0.48), rock_m)
        rock(a, "HillR", (0.68, 0.40, 0.44), (0.54, 0.50, 0.50), rock_m)
        # Dark tunnel mouth + heavy timber archway
        box(a, "TunnelVoid", (0.76, 0.32, 0.86), (0, -0.16, 0.44), dark, bevel=0)
        for sx in (-0.44, 0.44):
            box(a, "ArchPost", (0.14, 0.24, 0.98), (sx, -0.26, 0.49), timber)
        box(a, "ArchBeam", (1.14, 0.28, 0.16), (0, -0.26, 0.98), timber)
        lantern(a, "MineLamp", 0.0, -0.40, 0.82)

        # Iron minecart rails + wooden ties
        for sx in (-0.22, 0.22):
            box(a, "Rail", (0.04, 1.05, 0.03), (sx, -0.62, 0.03), iron, bevel=0.005)
        for k in range(5):
            box(a, f"Tie{k}", (0.60, 0.07, 0.025), (0, -0.22 - k * 0.20, 0.015), timber, bevel=0.004)

        # Loaded coal minecart on rails
        box(a, "CartBody", (0.44, 0.54, 0.26), (0, -0.78, 0.24), iron)
        rock(a, "CartCoal", (0, -0.78, 0.40), (0.20, 0.22, 0.12), coal_m)
        # Coal heap on the side
        for i, (cx, cy, cz, s) in enumerate([
            (0.76, -0.52, 0.16, 0.22),
            (0.88, -0.34, 0.12, 0.16),
            (0.66, -0.36, 0.24, 0.14),
        ]):
            rock(a, f"CoalPile{i}", (cx, cy, cz), (s, s, s * 0.85), coal_m)

        if lv == 2:
            # Wooden hoist derrick + pulley beam
            for sx in (-0.82, -0.48):
                cylinder(a, "HoistLeg", (sx, -0.62, 0.0), (-0.65, -0.52, 1.48), 0.05, timber, 5)
            box(a, "HoistTop", (0.55, 0.14, 0.12), (-0.65, -0.52, 1.48), timber)
            cylinder(a, "Pulley", (-0.65, -0.52, 1.38), (-0.65, -0.52, 0.60), 0.015, iron, 4)
            box(a, "CoalCrate", (0.30, 0.30, 0.24), (-0.65, -0.52, 0.48), mat("Wood", "wood"))

        print(f"OK buildings/coal_mine_lv{lv}.glb:", export_glb(a, f"buildings/coal_mine_lv{lv}.glb") // 1024, "KB")


# ==============================================================================
# 5. TAILOR Lv.2 (ໂຮງຫຍິບ Lv.2 — Dyed Cloth Bolts, Garment Rack, Tiled Roof)
# ==============================================================================
def build_tailor_lv2():
    clear_scene()
    a = new_asset("TailorLv2")
    w, d, h, rise = 1.62, 1.42, 0.98, 0.74
    roof_mat = mat("Roof", "7c2d6e", 0.84)
    wall_mat = mat("Wall", "plaster", 0.88)
    timber = mat("Timber", "timber")
    slab(a, 2.20, 1.98, h=0.12)
    box(a, "Body", (w, d, h), (-0.10, 0.08, 0.12 + h / 2), wall_mat)
    posts(a, w + 0.04, d + 0.04, 0.12, 0.12 + h, r=0.06, at=(-0.10, 0.08))
    door(a, -0.10, -d / 2 + 0.08, h=0.64, w=0.36, z=0.12)
    window(a, "WinF", (-0.56, -d / 2 + 0.08, 0.62), axis="y", sign=-1, s=0.25)
    window(a, "WinR", (0.36, -d / 2 + 0.08, 0.62), axis="y", sign=-1, s=0.25)
    gable_ends(a, w, d, 0.12 + h, rise, wall_mat, at=(-0.10, 0.08))
    gable_roof(a, "Roof", w, d, 0.12 + h, rise, roof_mat, over=0.18, thick=0.08, at=(-0.10, 0.08), rows=5)
    lao_ridge_finials(a, w, 0.12 + h + rise + 0.08, over=0.18, at=(-0.10, 0.08), gold=True)
    lantern(a, "TailorLamp", 0.45, -0.74, 0.88)
    # Outdoor colorful cloth rack
    cylinder(a, "RackA", (0.86, -0.35, 0.12), (0.86, -0.35, 0.88), 0.032, timber, 5)
    cylinder(a, "RackB", (0.86, 0.42, 0.12), (0.86, 0.42, 0.88), 0.032, timber, 5)
    cylinder(a, "RackBar", (0.86, -0.38, 0.84), (0.86, 0.45, 0.84), 0.025, timber, 5)
    for k, col_hex in enumerate(("c82333", "2563eb", "d97706")):
        box(a, f"Cloth{k}", (0.06, 0.20, 0.42), (0.86, -0.18 + k * 0.22, 0.60), mat(f"Cloth_{col_hex}", col_hex, 0.78))
    print("OK buildings/tailor_lv2.glb:", export_glb(a, "buildings/tailor_lv2.glb") // 1024, "KB")


# ==============================================================================
# 6. TOOLSMITH Lv.1 & Lv.2 (ໂຮງສ້າງເຄື່ອງມື — Glowing Forge, Metallic Anvil, Ingots)
# ==============================================================================
def build_toolsmith():
    for lv in (1, 2):
        clear_scene()
        a = new_asset(f"ToolsmithLv{lv}")
        w, d, h, rise = 1.65, 1.48, 0.96 if lv == 1 else 1.08, 0.68 if lv == 1 else 0.78
        roof_mat = mat("Roof", "5b4b3e" if lv == 1 else "3f4854", 0.82)
        stone = mat("Stone", "stone")
        timber = mat("Timber", "timber")
        iron = mat_metal("AnvilIron", "525b66", metal=0.84, rough=0.30)
        steel = mat_metal("SteelIngot", "cbd5e1", metal=0.88, rough=0.24)
        glow = mat_emissive("ForgeGlow", "ff5a1f", strength=2.4)

        slab(a, 2.25, 2.05, h=0.14)
        # Open-front timber forge pavilion + stone back wall
        box(a, "BackWall", (w, 0.24, h), (-0.10, d / 2, 0.14 + h / 2), stone)
        box(a, "LeftWall", (0.22, d, h), (-0.10 - w / 2, 0.08, 0.14 + h / 2), stone)
        posts(a, w + 0.04, d + 0.04, 0.14, 0.14 + h, r=0.075, at=(-0.10, 0.08))
        gable_ends(a, w, d, 0.14 + h, rise, mat("Wall", "wood_wall"), at=(-0.10, 0.08))
        gable_roof(a, "Roof", w, d, 0.14 + h, rise, roof_mat, over=0.20, thick=0.08, at=(-0.10, 0.08), rows=4 + lv)

        # Stone forge hearth with glowing embers + tall chimney
        box(a, "ForgeBase", (0.68, 0.56, 0.48), (-0.42, 0.24, 0.38), stone)
        box(a, "ForgeCoal", (0.44, 0.36, 0.12), (-0.42, 0.20, 0.64), glow, bevel=0.01)
        chimney(a, -0.42, 0.38, 0.62, 0.14 + h + rise + 0.58)

        # Heavy metallic Anvil on wooden stump
        cylinder(a, "AnvilLog", (0.28, -0.22, 0.14), (0.28, -0.22, 0.44), 0.15, mat("Bark", "bark"), 7)
        box(a, "AnvilBody", (0.34, 0.18, 0.16), (0.28, -0.22, 0.52), iron)
        cylinder(a, "AnvilHorn", (0.45, -0.22, 0.54), (0.60, -0.22, 0.54), 0.055, iron, 5, 0.015)

        # Quenching water barrel + weapon/ingot display
        cylinder(a, "Barrel", (0.86, -0.52, 0.14), (0.86, -0.52, 0.50), 0.16, mat("Wood", "wood"), 8)
        if lv == 2:
            for k in range(3):
                box(a, f"Ingot{k}", (0.22, 0.10, 0.07), (0.84, 0.10 + k * 0.14, 0.18), steel)
            lantern(a, "SmithLamp", 0.58, -0.72, 0.96)

        print(f"OK buildings/toolsmith_lv{lv}.glb:", export_glb(a, f"buildings/toolsmith_lv{lv}.glb") // 1024, "KB")


build_houses()
build_town_halls()
build_apothecary()
build_coal_mine()
build_tailor_lv2()
build_toolsmith()
print("ALL HERO & V2 BUILDINGS UPGRADED!")
