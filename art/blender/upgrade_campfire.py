"""Add a rustic 3-legged wooden cooking tripod + hanging stew pot to campfire.glb,
preserving the original campfire stones, benches, logs, and Flame_* animated meshes.
Run with:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python art/blender/upgrade_campfire.py
"""
import math
import os
import bpy

ROOT = r"D:\developer\game\village-survival"
exec(open(os.path.join(ROOT, "art", "blender", "common.py"), encoding="utf-8").read())

CAMPFIRE_GLB = os.path.join(ROOT, "public", "models", "buildings", "campfire.glb")

clear_scene()
bpy.ops.import_scene.gltf(filepath=CAMPFIRE_GLB)
imported = list(bpy.context.scene.objects)

col = bpy.data.collections.new("CampfireCook")
bpy.context.scene.collection.children.link(col)
root = bpy.data.objects.new("CampfireCookRoot", None)
col.objects.link(root)
a = (col, root)

timber = mat("TripodWood", "5a3418", 0.90)
iron = mat_metal("PotIron", "2d333b", metal=0.78, rough=0.36)
stew = mat_emissive("StewSoup", "d97706", strength=0.65, rough=0.45)

# 3 rustic tripod legs meeting at apex (0, 0, 1.18)
for i in range(3):
    ang = (i / 3) * math.tau + 0.35
    p0 = (math.cos(ang) * 0.68, math.sin(ang) * 0.68, 0.0)
    p1 = (math.cos(ang) * 0.04, math.sin(ang) * 0.04, 1.18)
    cylinder(a, f"TripodLeg{i}", p0, p1, 0.036, timber, 6, 0.024)

# Hanging iron chain + simmering stew pot above the fire
cylinder(a, "PotChain", (0, 0, 1.14), (0, 0, 0.72), 0.012, iron, 5)
cylinder(a, "PotBody", (0, 0, 0.44), (0, 0, 0.68), 0.22, iron, 10, 0.19)
cylinder(a, "PotRim", (0, 0, 0.67), (0, 0, 0.71), 0.21, iron, 10, 0.21)
cylinder(a, "PotSoup", (0, 0, 0.66), (0, 0, 0.69), 0.175, stew, 10)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=CAMPFIRE_GLB,
    export_format="GLB",
    use_selection=True,
    export_yup=True,
    export_animations=False,
)
print("OK buildings/campfire.glb (with cooking tripod & stew pot):", os.path.getsize(CAMPFIRE_GLB) // 1024, "KB")
