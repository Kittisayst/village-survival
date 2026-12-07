"""Upgrade Village Survival human characters from boxy Roblox silhouettes to warm,
expressive stylized low-poly humans with sculpted faces, ears, eyebrows, eyes with
catchlights, noses, cheeks, smiles, rounded shoulders, tapered limbs, and real hands
with thumbs and finger clusters.

Preserves 100% of joint pivots (Body, ArmL, ArmR, LegL, LegR), Hat_*, Gear_*, Tool_*,
and material names for full compatibility with CharacterModel.tsx & UnitLayer.tsx.

Upgrades:
  - public/models/characters/villager.glb
  - public/models/characters/villager_female.glb
  - public/models/characters/soldier.glb
  - public/models/characters/archer.glb
  - public/models/characters/shieldbearer.glb

Run with:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python art/blender/upgrade_human_villagers.py
"""
import math
import os
import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = r"D:\developer\game\village-survival"
exec(open(os.path.join(ROOT, "art", "blender", "characters.py"), encoding="utf-8").read())

CHAR_OUT = os.path.join(ROOT, "public", "models", "characters")
PREVIEW_DIR = r"C:\Users\kitti\.gemini\antigravity\brain\afff0ab0-5767-403b-9eb1-82487a7a70ed"


def ellipsoid(asset, name, loc, radii, material, segs=10, rings=7, rot=(0, 0, 0), smooth=False):
    """Smooth contoured UV sphere scaled to `radii` (rx, ry, rz) for organic human forms."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    for v in bm.verts:
        v.co.x *= radii[0]
        v.co.y *= radii[1]
        v.co.z *= radii[2]
    o = add_mesh(asset, name, bm, material, loc, rot)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def sculpted_head_mesh(asset, name, center_z, material, female=False):
    """Contoured stylized human head: rounded cranium, tapered jawline, soft cheeks & chin."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=1.0)
    rx = 0.106 if female else 0.112
    ry = 0.110 if female else 0.115
    rz = 0.122 if female else 0.125
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Slightly taper lower jaw & chin for natural human face silhouette
        jaw_taper = 1.0 - max(0.0, -z) * (0.28 if female else 0.20)
        # Subtle cheekbone fullness near mid-front
        cheek = 1.0 + (0.06 if (-0.35 < z < 0.15 and y < -0.2) else 0.0)
        # Gentle chin extension forward & down
        chin_y = -0.008 if (z < -0.55 and y < -0.25) else 0.0
        v.co.x = x * rx * jaw_taper * cheek
        v.co.y = y * ry * jaw_taper + chin_y
        v.co.z = z * rz
    return add_mesh(asset, name, bm, material, (0, 0, center_z))


def build_human_face(asset, center_z, skin, hair, female=False, smile=True):
    """Detailed stylized human face: ears, nose, sclera+iris+catchlight eyes, eyebrows, cheeks, smile."""
    eye_white = mat("EyeWhite", "f8fafc", 0.35)
    eye_dark = mat("EyeDark", "1d1917", 0.20)
    blush = mat("Blush", "e88b7a" if female else "d9957d", 0.80)
    lip = mat("Lip", "c8685c" if female else "b5725c", 0.72)
    nose_mat = mat("SkinNose", "dfab7e", 0.78)

    # Sculpted head + ears
    sculpted_head_mesh(asset, "head", center_z, skin, female=female)
    for side in (-1, 1):
        ellipsoid(
            asset, f"ear_{side}",
            (side * (0.105 if female else 0.110), 0.006, center_z - 0.006),
            (0.020, 0.022, 0.032), skin, segs=7, rings=5, rot=(0, 0, side * 0.15)
        )

    # Expressive eyes (white sclera + dark iris + bright catchlight sparkle!)
    ey = -0.098 if female else -0.104
    ez = center_z + 0.012
    for side in (-1, 1):
        ex = side * 0.042
        # Sclera oval
        ellipsoid(asset, f"sclera_{side}", (ex, ey, ez), (0.022, 0.011, 0.022 if female else 0.019), eye_white, segs=8, rings=5)
        # Dark iris/pupil
        ellipsoid(asset, f"iris_{side}", (ex, ey - 0.006, ez - 0.001), (0.014, 0.009, 0.016 if female else 0.014), eye_dark, segs=8, rings=5)
        # Catchlight dot
        ellipsoid(asset, f"glint_{side}", (ex - 0.005, ey - 0.012, ez + 0.006), (0.005, 0.004, 0.005), eye_white, segs=5, rings=4)
        # Eyebrow arch
        box(
            asset, f"brow_{side}",
            (0.036, 0.010, 0.011 if female else 0.014),
            (ex, ey - 0.005, ez + 0.029),
            hair, rot=(0, side * (-0.12 if female else -0.08), side * 0.10), bevel=0.002
        )
        # Subtle rosy cheek
        ellipsoid(
            asset, f"cheek_{side}",
            (side * 0.062, ey + 0.012, ez - 0.028),
            (0.019, 0.008, 0.012), blush, segs=6, rings=4
        )

    # Sculpted nose
    ellipsoid(asset, "nose", (0, ey - 0.012, center_z - 0.012), (0.015, 0.019, 0.017), nose_mat, segs=7, rings=5)

    # Friendly smile / mouth
    if smile:
        ellipsoid(asset, "mouth_c", (0, ey - 0.003, center_z - 0.048), (0.024, 0.009, 0.009), lip, segs=7, rings=4)
        for side in (-1, 1):
            ellipsoid(asset, f"mouth_{side}", (side * 0.019, ey + 0.002, center_z - 0.044), (0.009, 0.007, 0.007), lip, segs=5, rings=4)


def build_human_torso(asset, tunic, belt_mat, skin, female=False, sash=None, sinh=None, sinh_hem=None, buckle_mat=None):
    """Anatomically contoured stylized torso (chest -> waist -> flared hem) instead of a box."""
    if female and sinh and sinh_hem:
        # Flared traditional Lao Sinh skirt with gold woven hem
        cylinder(asset, "sinh_top", (0, 0, 0.35), (0, 0, 0.16), 0.118, sinh, 10, 0.148)
        cylinder(asset, "sinh_hem", (0, 0, 0.16), (0, 0, 0.09), 0.148, sinh_hem, 10, 0.156)
        # Contoured waist & chest blouse
        cylinder(asset, "waist", (0, 0, 0.33), (0, 0, 0.44), 0.112, tunic, 10, 0.102)
        ellipsoid(asset, "chest", (0, -0.008, 0.47), (0.122, 0.092, 0.088), tunic, segs=10, rings=7)
        # Neckline collar & Lao Pha Biang diagonal sash
        cylinder(asset, "belt", (0, 0, 0.33), (0, 0, 0.365), 0.116, sinh_hem, 10, 0.114)
        if sash:
            box(asset, "sash_front", (0.068, 0.178, 0.25), (0.042, -0.008, 0.45), sash, rot=(0, 0.30, 0), bevel=0.012)
    else:
        # Broad-shouldered tapered male tunic + waist + flared tunic skirt
        cylinder(asset, "tunic_skirt", (0, 0, 0.23), (0, 0, 0.34), 0.148, tunic, 10, 0.126)
        cylinder(asset, "chest_core", (0, 0, 0.33), (0, 0, 0.54), 0.124, tunic, 10, 0.142)
        ellipsoid(asset, "upper_chest", (0, -0.005, 0.49), (0.148, 0.102, 0.085), tunic, segs=10, rings=7)
        # Belt + metallic buckle
        cylinder(asset, "belt", (0, 0, 0.315), (0, 0, 0.355), 0.132, belt_mat, 10, 0.130)
        if buckle_mat:
            box(asset, "buckle", (0.052, 0.030, 0.046), (0, -0.126, 0.335), buckle_mat, bevel=0.006)

    # Neck + subtle collarbone (natural cozy proportion)
    cylinder(asset, "neck", (0, 0, 0.525), (0, 0, 0.605), 0.046, skin, 8, 0.042)
    ellipsoid(asset, "collar_skin", (0, -0.042, 0.535), (0.052, 0.038, 0.022), skin, segs=8, rings=5)


def build_human_arm(asset, side_sign, x, sleeve_mat, skin, cuffed=True):
    """Sculpted human arm: natural sloped shoulder, tapered sleeve, forearm, wrist & real hand w/ thumb & fingers!"""
    # Natural sloped deltoid shoulder tucked cleanly into torso
    ellipsoid(asset, "shoulder", (x - side_sign * 0.012, 0, SHOULDER - 0.022), (0.046, 0.046, 0.044), sleeve_mat, segs=8, rings=6)
    # Upper arm sleeve
    cylinder(asset, "upper_sleeve", (x, 0, SHOULDER - 0.02), (x, 0, SHOULDER - 0.12), 0.045, sleeve_mat, 8, 0.040)
    if cuffed:
        cylinder(asset, "cuff", (x, 0, SHOULDER - 0.115), (x, 0, SHOULDER - 0.130), 0.043, sleeve_mat, 8, 0.042)
    # Tapered bare forearm + elbow contour
    ellipsoid(asset, "elbow", (x, 0, SHOULDER - 0.125), (0.036, 0.036, 0.037), skin, segs=7, rings=5)
    cylinder(asset, "forearm", (x, 0, SHOULDER - 0.125), (x, -0.012, HAND_Z + 0.032), 0.035, skin, 8, 0.027)

    # Detailed stylized human hand: palm + opposable thumb + curled fingers!
    hy = -0.016
    hz = HAND_Z + 0.008
    # Sculpted palm
    ellipsoid(asset, "palm", (x, hy, hz + 0.008), (0.030, 0.036, 0.034), skin, segs=8, rings=6)
    # Finger cluster (slightly curled forward toward -Y)
    ellipsoid(asset, "fingers", (x, hy - 0.018, hz - 0.018), (0.027, 0.028, 0.026), skin, segs=7, rings=5, rot=(0.35, 0, 0))
    # Distinct opposable thumb angled inward toward body!
    thumb_x = x - side_sign * 0.028
    ellipsoid(
        asset, "thumb",
        (thumb_x, hy - 0.024, hz + 0.002),
        (0.015, 0.022, 0.015), skin, segs=6, rings=4, rot=(0.2, 0, side_sign * 0.55)
    )


def build_human_leg(asset, x, pants_mat, boot_mat, skin_calf=None):
    """Contoured human leg with rounded hip, tapered thigh/shin & rounded-toe leather boot."""
    ellipsoid(asset, "hip", (x, 0, HIP), (0.052, 0.052, 0.050), pants_mat, segs=8, rings=5)
    if skin_calf:
        cylinder(asset, "shin", (x, 0, HIP), (x, 0, 0.06), 0.044, skin_calf, 8, 0.034)
    else:
        cylinder(asset, "thigh", (x, 0, HIP), (x, 0, 0.14), 0.052, pants_mat, 8, 0.044)
        cylinder(asset, "calf", (x, 0, 0.14), (x, 0, 0.06), 0.044, boot_mat, 8, 0.038)
    # Rounded-toe leather boot/shoe (no boxy Roblox feet!)
    ellipsoid(asset, "boot_heel", (x, 0.005, 0.038), (0.044, 0.052, 0.038), boot_mat, segs=8, rings=5)
    ellipsoid(asset, "boot_toe", (x, -0.042, 0.030), (0.040, 0.050, 0.030), boot_mat, segs=8, rings=5)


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
    print(f"[PASS] characters/{filename}: {max(1, os.path.getsize(path)//1024)} KB")
    return path


def render_char_preview(glb_path, png_path):
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=glb_path)
    bpy.context.view_layer.update()
    # Hide Job Hats/Gear/Tools in base preview so the sculpted face, hair & hands are clearly visible
    for o in bpy.context.scene.objects:
        if any(o.name.startswith(p) for p in ("Hat_", "Gear_", "Tool_")):
            o.hide_render = True
            o.hide_viewport = True

    points = [o.matrix_world @ Vector(c) for o in bpy.context.scene.objects
              if o.type == "MESH" and not o.hide_render for c in o.bound_box]
    centre = Vector([(min(p[i] for p in points) + max(p[i] for p in points)) / 2 for i in range(3)])

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    direction = Vector((0.35, -1.0, 0.28)).normalized()
    cam.location = centre + direction * 6
    cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    inverse = cam.matrix_world.inverted()
    local = [inverse @ p for p in points]
    cam_data.ortho_scale = 1.18 * max(max(p[i] for p in local) - min(p[i] for p in local) for i in (0, 1))
    bpy.context.scene.camera = cam

    for name, energy, rot in (("Key", 3.2, (0.7, 0.2, 0.45)), ("Fill", 1.5, (1.1, -0.5, -0.8))):
        light = bpy.data.lights.new(name, "SUN")
        light.energy = energy
        lamp = bpy.data.objects.new(name, light)
        bpy.context.scene.collection.objects.link(lamp)
        lamp.rotation_euler = rot

    scene = bpy.context.scene
    scene.render.resolution_x = scene.render.resolution_y = 384
    scene.render.film_transparent = False
    world = bpy.data.worlds.get("World") or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.14, 0.22, 0.28, 1.0)
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = png_path
    bpy.ops.render.render(write_still=True)
    print(f"[PASS] preview: {os.path.basename(png_path)}")


def add_villager_hats_gear_tools(a, body_obj, arm_r_obj, leather, metal, wood, gold):
    """Attach all 11 job hats/gear and 8 tools with exact naming for CharacterModel.tsx."""
    sage = mat("HealerSage", "10b981", 0.80)
    cream = mat("ApronCream", "f1eadc", 0.84)
    wicker = mat("Wicker", "b88c4a", 0.88)
    berry_red = mat("BerryRed", "d12c42", 0.55)
    plum = mat("TailorPlum", "7c2d5e", 0.80)

    def hat_laborer():
        cylinder(a, "band", (0, 0, 0.80), (0, 0, 0.85), 0.128, mat("LaborBand", "5a7d9a"), 10, 0.124)
    part(a, "Hat_laborer", (0, 0, 0.80), body_obj, hat_laborer)

    def hat_farmer():
        cylinder(a, "brim", (0, 0, 0.82), (0, 0, 0.86), 0.25, mat("Straw", "d4b26a"), 10, 0.18)
        cylinder(a, "crown", (0, 0, 0.86), (0, 0, 0.95), 0.135, mat("Straw", "d4b26a"), 9, 0.04)
    part(a, "Hat_farmer", (0, 0, 0.82), body_obj, hat_farmer)

    def hat_builder():
        cylinder(a, "cap", (0, 0, 0.81), (0, 0, 0.89), 0.138, mat("BuilderCap", "c28538"), 10, 0.105)
    part(a, "Hat_builder", (0, 0, 0.81), body_obj, hat_builder)

    def gear_builder():
        box(a, "pouch", (0.075, 0.085, 0.095), (0.135, -0.02, 0.31), leather)
    part(a, "Gear_builder", (0, 0, 0.34), body_obj, gear_builder)

    def hat_lumberjack():
        cylinder(a, "beanie", (0, 0, 0.81), (0, 0, 0.90), 0.136, mat("LumberRed", "9e2a2b"), 10, 0.095)
    part(a, "Hat_lumberjack", (0, 0, 0.81), body_obj, hat_lumberjack)

    def gear_lumberjack():
        box(a, "pack", (0.18, 0.10, 0.20), (0, 0.14, 0.44), leather)
    part(a, "Gear_lumberjack", (0, 0.14, 0.44), body_obj, gear_lumberjack)

    def hat_miner():
        cylinder(a, "helm", (0, 0, 0.81), (0, 0, 0.91), 0.142, mat("MinerHelm", "64748b"), 10, 0.105)
        box(a, "lamp", (0.055, 0.04, 0.055), (0, -0.135, 0.85), mat_emissive("MinerLamp", "fde047", strength=1.8))
    part(a, "Hat_miner", (0, 0, 0.81), body_obj, hat_miner)

    def gear_miner():
        box(a, "orepack", (0.20, 0.11, 0.22), (0, 0.14, 0.44), leather)
    part(a, "Gear_miner", (0, 0.14, 0.44), body_obj, gear_miner)

    def hat_forager():
        cylinder(a, "kerchief", (0, 0.01, 0.81), (0, 0.02, 0.89), 0.138, mat("ForagerGreen", "4d7c0f"), 10, 0.095)
    part(a, "Hat_forager", (0, 0, 0.81), body_obj, hat_forager)

    def gear_forager():
        cylinder(a, "basket", (0, 0.17, 0.32), (0, 0.18, 0.54), 0.10, wicker, 8, 0.125)
        ellipsoid(a, "berries", (0, 0.18, 0.56), (0.095, 0.095, 0.05), berry_red, segs=7, rings=5)
    part(a, "Gear_forager", (0, 0.17, 0.44), body_obj, gear_forager)

    def hat_hunter():
        ellipsoid(a, "hood", (0, 0.02, 0.82), (0.14, 0.14, 0.09), mat("HunterHood", "2e5e32"), segs=10, rings=6)
    part(a, "Hat_hunter", (0, 0, 0.82), body_obj, hat_hunter)

    def gear_hunter():
        cylinder(a, "quiver", (0.06, 0.15, 0.32), (-0.06, 0.15, 0.60), 0.05, leather, 7)
        box(a, "cloak", (0.28, 0.04, 0.28), (0, 0.13, 0.42), mat("HunterHood", "2e5e32"))
    part(a, "Gear_hunter", (0, 0.14, 0.44), body_obj, gear_hunter)

    def hat_guard():
        cylinder(a, "helm", (0, 0, 0.80), (0, 0, 0.92), 0.140, metal, 10, 0.105)
        box(a, "crest", (0.03, 0.16, 0.07), (0, 0, 0.93), mat("Crest", "ea580c"))
    part(a, "Hat_guard", (0, 0, 0.80), body_obj, hat_guard)

    def gear_guard():
        box(a, "cloak", (0.29, 0.04, 0.30), (0, 0.13, 0.42), mat("GuardCloak", "c2410c"))
    part(a, "Gear_guard", (0, 0.13, 0.42), body_obj, gear_guard)

    def hat_tailor():
        cylinder(a, "beret", (0.02, 0.01, 0.81), (0.02, 0.01, 0.88), 0.16, plum, 10, 0.105)
    part(a, "Hat_tailor", (0, 0, 0.81), body_obj, hat_tailor)

    def gear_tailor():
        box(a, "apron", (0.20, 0.03, 0.25), (0, -0.11, 0.38), cream)
        for sx in (-0.065, 0.065):
            box(a, "tape", (0.022, 0.022, 0.21), (sx, -0.115, 0.46), gold)
    part(a, "Gear_tailor", (0, -0.11, 0.40), body_obj, gear_tailor)

    def hat_toolsmith():
        cylinder(a, "band", (0, 0, 0.79), (0, 0, 0.83), 0.132, mat("SmithBand", "27272a"), 10)
    part(a, "Hat_toolsmith", (0, 0, 0.79), body_obj, hat_toolsmith)

    def gear_toolsmith():
        box(a, "apron", (0.21, 0.03, 0.28), (0, -0.11, 0.38), mat("SmithApron", "3f2a1d"))
    part(a, "Gear_toolsmith", (0, -0.11, 0.38), body_obj, gear_toolsmith)

    def hat_healer():
        cylinder(a, "cap", (0, 0.01, 0.81), (0, 0.02, 0.89), 0.138, sage, 10, 0.10)
        box(a, "pin", (0.042, 0.025, 0.05), (0, -0.125, 0.84), gold)
    part(a, "Hat_healer", (0, 0, 0.81), body_obj, hat_healer)

    def gear_healer():
        box(a, "apron", (0.20, 0.03, 0.26), (0, -0.11, 0.38), cream)
        box(a, "crossH", (0.07, 0.018, 0.022), (0, -0.128, 0.43), sage, bevel=0)
        box(a, "crossV", (0.022, 0.018, 0.07), (0, -0.128, 0.43), sage, bevel=0)
        box(a, "pouch", (0.075, 0.085, 0.095), (0.14, -0.02, 0.32), leather)
        box(a, "sprig", (0.055, 0.05, 0.075), (0.14, -0.02, 0.39), sage)
    part(a, "Gear_healer", (0, -0.11, 0.38), body_obj, gear_healer)

    # Tools under ArmR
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


# =============================================================================
# 1. villager.glb — Upgraded Male Villager (Sculpted Face, Hair, Hands, Contoured Body)
# =============================================================================
def build_villager_male():
    clear_scene()
    a = new_asset("villager")
    root = a[1]
    skin = mat("Skin", "e8b98a", 0.78)
    tunic = mat("Tunic", "c9c2b0", 0.82)
    pants = mat("Pants", "5a4634", 0.84)
    leather = mat("Leather", "4a2f1a", 0.76)
    metal = mat_metal("Metal", "c8d2dc", metal=0.82, rough=0.30)
    gold = mat_metal("Gold", "e0b21f", metal=0.78, rough=0.30)
    wood = mat("Timber", "timber", 0.88)
    hair = mat("Hair", "342115", 0.86)

    for side, sx in (("L", 0.072), ("R", -0.072)):
        part(a, "Leg" + side, (sx, 0, HIP), root, lambda sx=sx: build_human_leg(a, sx, pants, leather))

    def body():
        build_human_torso(a, tunic, leather, skin, female=False, buckle_mat=gold)
        build_human_face(a, 0.705, skin, hair, female=False, smile=True)
        # Sculpted stylized swept hair (no boxy cap!)
        ellipsoid(a, "hair_crown", (0, 0.015, 0.765), (0.118, 0.118, 0.082), hair, segs=12, rings=7)
        ellipsoid(a, "hair_back", (0, 0.068, 0.705), (0.106, 0.066, 0.088), hair, segs=10, rings=6)
        ellipsoid(a, "hair_bangs", (-0.02, -0.072, 0.785), (0.092, 0.052, 0.042), hair, segs=9, rings=5, rot=(0.25, 0, -0.18))
    body_obj = part(a, "Body", (0, 0, HIP), root, body)

    part(a, "ArmL", (ARM_X, 0, SHOULDER), root, lambda: build_human_arm(a, 1, ARM_X, tunic, skin))
    arm_r_obj = part(a, "ArmR", (-ARM_X, 0, SHOULDER), root, lambda: build_human_arm(a, -1, -ARM_X, tunic, skin))

    add_villager_hats_gear_tools(a, body_obj, arm_r_obj, leather, metal, wood, gold)
    glb = export_unit(a, "villager.glb")
    render_char_preview(glb, os.path.join(PREVIEW_DIR, "preview_villager_male.png"))


# =============================================================================
# 2. villager_female.glb — Upgraded Female Villager (Lao Sinh + Sculpted Face, Hair Bun, Hands)
# =============================================================================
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

    for side, sx in (("L", 0.062), ("R", -0.062)):
        part(a, "Leg" + side, (sx, 0, HIP), root, lambda sx=sx: build_human_leg(a, sx, sinh, leather, skin_calf=skin))

    def body():
        build_human_torso(a, tunic, leather, skin, female=True, sash=sash, sinh=sinh, sinh_hem=sinh_hem)
        build_human_face(a, 0.705, skin, hair, female=True, smile=True)
        # Sleek parted stylized hair + sculpted Lao chignon bun + gold pin + Dok Champa flower
        ellipsoid(a, "hair_crown", (0, 0.016, 0.765), (0.114, 0.116, 0.080), hair, segs=12, rings=7)
        ellipsoid(a, "hair_back", (0, 0.072, 0.705), (0.104, 0.068, 0.095), hair, segs=10, rings=6)
        ellipsoid(a, "hair_sideL", (0.088, -0.015, 0.715), (0.036, 0.068, 0.076), hair, segs=8, rings=5)
        ellipsoid(a, "hair_sideR", (-0.088, -0.015, 0.715), (0.036, 0.068, 0.076), hair, segs=8, rings=5)
        ellipsoid(a, "bun", (0.048, 0.086, 0.855), (0.062, 0.058, 0.062), hair, segs=10, rings=7)
        cylinder(a, "pin", (-0.01, 0.09, 0.86), (0.145, 0.11, 0.89), 0.009, gold, 5)
        ellipsoid(a, "flower", (0.095, 0.042, 0.845), (0.028, 0.022, 0.028), mat("Flower", "fde047", 0.6), segs=7, rings=5)
    body_obj = part(a, "Body", (0, 0, HIP), root, body)

    part(a, "ArmL", (ARM_X - 0.024, 0, SHOULDER), root, lambda: build_human_arm(a, 1, ARM_X - 0.024, tunic, skin))
    arm_r_obj = part(a, "ArmR", (-(ARM_X - 0.024), 0, SHOULDER), root, lambda: build_human_arm(a, -1, -(ARM_X - 0.024), tunic, skin))

    add_villager_hats_gear_tools(a, body_obj, arm_r_obj, leather, metal, wood, gold)
    glb = export_unit(a, "villager_female.glb")
    render_char_preview(glb, os.path.join(PREVIEW_DIR, "preview_villager_female.png"))


# =============================================================================
# 3. soldier.glb, 4. archer.glb, 5. shieldbearer.glb — Humanized Military Units
# =============================================================================
def build_soldier():
    clear_scene()
    a = new_asset("soldier")
    root = a[1]
    skin = mat("Skin", "e8b98a", 0.78)
    tunic = mat("Tunic", "b8322a", 0.80)
    pants = mat("Pants", "473b30", 0.84)
    leather = mat("Leather", "4a2f1a", 0.76)
    metal = mat_metal("Metal", "c8d2dc", metal=0.84, rough=0.28)
    gold = mat_metal("Gold", "e0b21f", metal=0.80, rough=0.30)
    hair = mat("Hair", "342115", 0.86)

    for side, sx in (("L", 0.075), ("R", -0.075)):
        part(a, "Leg" + side, (sx, 0, HIP), root, lambda sx=sx: build_human_leg(a, sx, pants, leather))

    def body():
        build_human_torso(a, tunic, leather, skin, female=False, buckle_mat=gold)
        build_human_face(a, 0.725, skin, hair, female=False, smile=False)
        # Chest plate + rounded pauldrons + spiked steel helmet
        ellipsoid(a, "plate", (0, -0.032, 0.46), (0.145, 0.095, 0.115), metal, segs=10, rings=7)
        for sx in (-0.165, 0.165):
            ellipsoid(a, f"pauldron_{sx}", (sx, 0, 0.545), (0.074, 0.078, 0.056), metal, segs=8, rings=6)
        cylinder(a, "helmet", (0, 0, 0.765), (0, 0, 0.88), 0.138, metal, 10, 0.085)
        cylinder(a, "spike", (0, 0, 0.88), (0, 0, 0.96), 0.026, metal, 6, 0.0)
        box(a, "noseguard", (0.022, 0.022, 0.075), (0, -0.125, 0.74), metal, bevel=0.004)
    part(a, "Body", (0, 0, HIP), root, body)

    def arm_l():
        build_human_arm(a, 1, ARM_X, tunic, skin)
        cylinder(a, "shield", (ARM_X + 0.04, -0.02, 0.36), (ARM_X + 0.085, -0.02, 0.36), 0.16, mat("Flag_b3262e", "b3262e"), 10)
        cylinder(a, "boss", (ARM_X + 0.085, -0.02, 0.36), (ARM_X + 0.11, -0.02, 0.36), 0.055, metal, 8)
    part(a, "ArmL", (ARM_X, 0, SHOULDER), root, arm_l)

    def arm_r():
        build_human_arm(a, -1, -ARM_X, tunic, skin)
        cylinder(a, "hilt", (-ARM_X, -0.02, HAND_Z), (-ARM_X, -0.14, HAND_Z), 0.018, leather, 6)
        box(a, "guard", (0.11, 0.028, 0.028), (-ARM_X, -0.14, HAND_Z), gold, bevel=0.005)
        box(a, "blade", (0.040, 0.38, 0.022), (-ARM_X, -0.34, HAND_Z), metal, bevel=0.005)
    part(a, "ArmR", (-ARM_X, 0, SHOULDER), root, arm_r)
    export_unit(a, "soldier.glb")


def build_archer():
    clear_scene()
    a = new_asset("archer")
    root = a[1]
    skin = mat("Skin", "e8b98a", 0.78)
    tunic = mat("Tunic", "2f6e3a", 0.82)
    pants = mat("Pants", "4a3d30", 0.84)
    leather = mat("Leather", "4a2f1a", 0.76)
    wood = mat("Timber", "7c4a24", 0.86)
    hair = mat("Hair", "342115", 0.86)
    dark = mat("Dark", "2b2622", 0.88)
    gold = mat_metal("Gold", "e0b21f", metal=0.78, rough=0.30)

    for side, sx in (("L", 0.072), ("R", -0.072)):
        part(a, "Leg" + side, (sx, 0, HIP), root, lambda sx=sx: build_human_leg(a, sx, pants, leather))

    def body():
        build_human_torso(a, tunic, leather, skin, female=False, buckle_mat=gold)
        build_human_face(a, 0.705, skin, hair, female=False, smile=True)
        # Ranger hood & quiver with feathered arrows
        ellipsoid(a, "hood", (0, 0.028, 0.775), (0.132, 0.138, 0.102), mat("Hood", "24522d"), segs=10, rings=7)
        cylinder(a, "quiver", (0.07, 0.15, 0.30), (-0.07, 0.15, 0.60), 0.052, leather, 8)
        for dx in (-0.03, 0.0, 0.03):
            cylinder(a, "shaft", (-0.07 + dx, 0.15, 0.58), (-0.12 + dx, 0.15, 0.71), 0.010, wood, 4)
            box(a, "fletch", (0.03, 0.012, 0.045), (-0.12 + dx, 0.15, 0.71), mat("Flag_b3262e", "b3262e"))
    part(a, "Body", (0, 0, HIP), root, body)

    def arm_l():
        build_human_arm(a, 1, ARM_X, tunic, skin)
        pts = [(0.15, HAND_Z + 0.27), (-0.005, HAND_Z + 0.17), (-0.05, HAND_Z), (-0.005, HAND_Z - 0.17), (0.15, HAND_Z - 0.25)]
        for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
            cylinder(a, "bow", (ARM_X, y0 - 0.03, z0), (ARM_X, y1 - 0.03, z1), 0.018, wood, 6)
        cylinder(a, "string", (ARM_X, 0.12, HAND_Z + 0.27), (ARM_X, 0.12, HAND_Z - 0.25), 0.004, dark, 3)
    part(a, "ArmL", (ARM_X, 0, SHOULDER), root, arm_l)

    part(a, "ArmR", (-ARM_X, 0, SHOULDER), root, lambda: build_human_arm(a, -1, -ARM_X, tunic, skin))
    glb = export_unit(a, "archer.glb")
    render_char_preview(glb, os.path.join(PREVIEW_DIR, "preview_archer.png"))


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
    hair = mat("Hair", "342115", 0.86)

    for side, sx in (("L", 0.075), ("R", -0.075)):
        part(a, "Leg" + side, (sx, 0, HIP), root, lambda sx=sx: build_human_leg(a, sx, dark_steel, leather))

    def body():
        build_human_torso(a, steel, leather, skin, female=False, buckle_mat=gold)
        box(a, "tabard", (0.20, 0.18, 0.19), (0, -0.03, 0.30), tunic, bevel=0.01)
        build_human_face(a, 0.725, skin, hair, female=False, smile=False)
        for sx in (-0.18, 0.18):
            ellipsoid(a, f"pauldron_{sx}", (sx, 0, 0.55), (0.082, 0.088, 0.062), steel, segs=8, rings=6)
        cylinder(a, "helm", (0, 0, 0.765), (0, 0, 0.90), 0.142, steel, 10, 0.11)
        box(a, "visor", (0.18, 0.05, 0.042), (0, -0.115, 0.77), dark_steel, bevel=0.006)
        box(a, "crest", (0.038, 0.18, 0.085), (0, 0.01, 0.93), tunic, bevel=0.008)
    part(a, "Body", (0, 0, HIP), root, body)

    def arm_l():
        build_human_arm(a, 1, ARM_X + 0.015, dark_steel, skin)
        box(a, "shield_body", (0.05, 0.34, 0.52), (ARM_X + 0.08, -0.10, HAND_Z + 0.05), tunic, bevel=0.012)
        box(a, "shield_rim", (0.06, 0.38, 0.56), (ARM_X + 0.07, -0.10, HAND_Z + 0.05), steel, bevel=0.012)
        box(a, "shield_boss", (0.04, 0.10, 0.12), (ARM_X + 0.11, -0.10, HAND_Z + 0.07), gold, bevel=0.008)
    part(a, "ArmL", (ARM_X + 0.015, 0, SHOULDER), root, arm_l)

    def arm_r():
        build_human_arm(a, -1, -(ARM_X + 0.015), dark_steel, skin)
        cylinder(a, "hilt", (-(ARM_X + 0.015), -0.02, HAND_Z), (-(ARM_X + 0.015), -0.14, HAND_Z), 0.02, leather, 5)
        box(a, "guard", (0.11, 0.03, 0.03), (-(ARM_X + 0.015), -0.14, HAND_Z), gold, bevel=0.005)
        box(a, "blade", (0.045, 0.36, 0.025), (-(ARM_X + 0.015), -0.33, HAND_Z), steel, bevel=0.005)
    part(a, "ArmR", (-(ARM_X + 0.015), 0, SHOULDER), root, arm_r)
    export_unit(a, "shieldbearer.glb")


if __name__ == "__main__":
    build_villager_male()
    build_villager_female()
    build_soldier()
    build_archer()
    build_shieldbearer()
    print("=== ALL 5 HUMAN CHARACTERS UPGRADED ===")
