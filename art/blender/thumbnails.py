"""Renders a picture of every building level for the build and building panels.

Run inside Blender:  exec(open(r".../art/blender/thumbnails.py", encoding="utf-8").read())
Writes public/images/buildings/<type>_<level>.png from the exported .glb files.
"""
exec(open(r"D:\developer\game\village-survival\art\blender\common.py", encoding="utf-8").read())
from mathutils import Vector

LEVELS = {"campfire": 1, "town_hall": 3, "house": 3, "farm": 2, "woodcutter": 2,
          "barracks": 2, "watchtower": 2, "wall": 2, "forager_hut": 2, "hunting_lodge": 2, "workshop": 2, "quarry": 2, "gear_store": 2, "tailor": 1, "toolsmith": 2}


def render_one(glb, png):
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=glb)
    bpy.context.view_layer.update()
    points = [o.matrix_world @ Vector(c) for o in bpy.context.scene.objects
              if o.type == "MESH" for c in o.bound_box]
    centre = Vector([(min(p[i] for p in points) + max(p[i] for p in points)) / 2 for i in range(3)])

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.type = "ORTHO"
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    direction = Vector((0.75, -1.0, 0.72)).normalized()
    cam.location = centre + direction * 12
    cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    inverse = cam.matrix_world.inverted()
    local = [inverse @ p for p in points]
    cam_data.ortho_scale = 1.08 * max(max(p[i] for p in local) - min(p[i] for p in local) for i in (0, 1))
    bpy.context.scene.camera = cam

    for name, energy, rot in (("Key", 3.2, (0.8, 0.3, 0.5)), ("Fill", 1.4, (1.1, -0.6, -0.9))):
        light = bpy.data.lights.new(name, "SUN")
        light.energy = energy
        lamp = bpy.data.objects.new(name, light)
        bpy.context.scene.collection.objects.link(lamp)
        lamp.rotation_euler = rot

    scene = bpy.context.scene
    scene.render.resolution_x = scene.render.resolution_y = 192
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = png
    bpy.ops.render.render(write_still=True)


out = os.path.join(ROOT, "public", "images", "buildings")
os.makedirs(out, exist_ok=True)
for kind, levels in LEVELS.items():
    for level in range(1, levels + 1):
        name = "campfire.glb" if kind == "campfire" else f"{kind}_lv{level}.glb"
        render_one(os.path.join(ROOT, "public", "models", "buildings", name),
                   os.path.join(out, f"{kind}_{level}.png"))
clear_scene()
print("rendered", len(os.listdir(out)))
