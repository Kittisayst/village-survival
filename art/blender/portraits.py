"""Renders a 3D head-and-shoulders profile portrait for every villager job.

Run inside Blender:  exec(open(r".../art/blender/portraits.py", encoding="utf-8").read())
Writes public/images/portraits/<job>.png from the exported character .glb files.
"""
exec(open(r"D:\developer\game\village-survival\art\blender\common.py", encoding="utf-8").read())
from mathutils import Vector

# Matches JOBS_CONFIG colors in src/data/jobsConfig.ts
VILLAGER_JOBS = {
    "laborer": "38bdf8",
    "builder": "f59e0b",
    "lumberjack": "16a34a",
    "farmer": "84cc16",
    "miner": "a855f7",
    "forager": "22c55e",
    "hunter": "14b8a6",
    "guard": "f97316",
    "tailor": "a855f7",
    "toolsmith": "64748b",
}

SPECIAL_MODELS = ("soldier", "archer")


def setup_studio():
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 0.72
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    # Slightly angled 3/4 portrait looking at head & shoulders (Z ~ 0.66)
    target = Vector((0.0, 0.0, 0.65))
    direction = Vector((0.35, -1.0, 0.22)).normalized()
    cam.location = target + direction * 3.0
    cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam

    for name, energy, rot in (("Key", 3.4, (0.7, 0.25, 0.4)), ("Fill", 1.6, (1.0, -0.5, -0.8))):
        light = bpy.data.lights.new(name, "SUN")
        light.energy = energy
        lamp = bpy.data.objects.new(name, light)
        bpy.context.scene.collection.objects.link(lamp)
        lamp.rotation_euler = rot

    scene = bpy.context.scene
    scene.render.resolution_x = scene.render.resolution_y = 128
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"


def tint_tunic(hex_color):
    rgba = linear_rgba(hex_color)
    for m in bpy.data.materials:
        if m.name.startswith("Tunic") and m.use_nodes:
            bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf:
                bsdf.inputs["Base Color"].default_value = rgba


def render_portrait(glb, png, job=None, tunic_hex=None):
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=glb)
    bpy.context.view_layer.update()

    if job is not None:
        hat_prefix = f"Hat_{job}"
        gear_prefix = f"Gear_{job}"
        for o in bpy.context.scene.objects:
            if o.name.startswith("Hat_"):
                hide = not (o.name == hat_prefix or o.name.startswith(hat_prefix + "_"))
                o.hide_render = hide
            elif o.name.startswith("Gear_"):
                hide = not (o.name == gear_prefix or o.name.startswith(gear_prefix + "_"))
                o.hide_render = hide
            elif o.name.startswith("Tool_"):
                o.hide_render = True
    if tunic_hex:
        tint_tunic(tunic_hex)

    setup_studio()
    bpy.context.scene.render.filepath = png
    bpy.ops.render.render(write_still=True)


out = os.path.join(ROOT, "public", "images", "portraits")
os.makedirs(out, exist_ok=True)
villager_glb = os.path.join(ROOT, "public", "models", "characters", "villager.glb")

for job, hex_color in VILLAGER_JOBS.items():
    render_portrait(villager_glb, os.path.join(out, f"{job}.png"), job=job, tunic_hex=hex_color)

for kind in SPECIAL_MODELS:
    glb = os.path.join(ROOT, "public", "models", "characters", f"{kind}.glb")
    render_portrait(glb, os.path.join(out, f"{kind}.png"))

clear_scene()
print("DONE portraits:", len(os.listdir(out)))
