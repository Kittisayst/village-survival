"""Shared palette and helpers for the game's low-poly models.

Run inside Blender:  exec(open(r".../art/blender/common.py", encoding="utf-8").read())
Units: 1 Blender unit = 1 grid cell. Origin = footprint centre, on the ground.
The front of a building faces -Y (which is +Z in the game).
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Vector

ROOT = r"D:\developer\game\village-survival"

PALETTE = {
    "earth": "57432b",
    "stone": "8a837c",
    "stone_dark": "68625d",
    "bark": "6b3a17",
    "wood": "c08a4e",
    "wood_wall": "9a6534",
    "timber": "5a3418",
    "plaster": "d9c7a0",
    "thatch": "b08a45",
    "tile_red": "93402a",
    "tile_blue": "2d55b8",
    "glass": "f6c667",
    "dark": "2b2622",
}


def linear_rgba(hexc):
    c = [int(hexc[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]


def mat(name, color, rough=0.9):
    """Get or make a flat material. `color` is a PALETTE key or a hex string."""
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    rgba = linear_rgba(PALETTE.get(color, color))
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = rough
    m.diffuse_color = rgba
    return m


def clear_scene():
    """Empty the current file without reloading it (a reload would drop the MCP server)."""
    for datablocks in (bpy.data.objects, bpy.data.meshes, bpy.data.materials,
                       bpy.data.collections, bpy.data.lights, bpy.data.cameras):
        for item in list(datablocks):
            datablocks.remove(item)


def new_asset(name, location=(0, 0, 0)):
    """A collection with a root empty; every part of the asset is parented to the root."""
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    root = bpy.data.objects.new(name, None)
    col.objects.link(root)
    root.location = location
    return col, root


def add_mesh(asset, name, bm, material, loc=(0, 0, 0), rot=(0, 0, 0)):
    col, root = asset
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material)
    for p in me.polygons:
        p.use_smooth = False
    o = bpy.data.objects.new(name, me)
    col.objects.link(o)
    o.parent = root
    o.location = loc
    o.rotation_euler = rot
    return o


def box(asset, name, size, loc, material, rot=(0, 0, 0)):
    """Box with `size` (x, y, z) centred on `loc`."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    return add_mesh(asset, name, bm, material, loc, rot)


def solid(asset, name, points, faces, material, loc=(0, 0, 0)):
    bm = bmesh.new()
    verts = [bm.verts.new(p) for p in points]
    for f in faces:
        bm.faces.new([verts[i] for i in f])
    return add_mesh(asset, name, bm, material, loc)


def cylinder(asset, name, p0, p1, radius, material, segments=7, top_radius=None):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius,
                          radius2=radius if top_radius is None else top_radius, depth=d.length)
    o = add_mesh(asset, name, bm, material, (p0 + p1) / 2)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    return o


def rock(asset, name, loc, size, material):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)
    for v in bm.verts:
        v.co *= random.uniform(0.85, 1.12)
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    return add_mesh(asset, name, bm, material, loc, (0, 0, random.uniform(0, math.tau)))


def triangle_count(asset):
    return sum(len(p.vertices) - 2 for o in asset[0].objects if o.type == "MESH"
               for p in o.data.polygons)


def export_glb(asset, relative_path, keep_separate=("Flame_",)):
    """Export one asset at the origin, with its static parts joined into one mesh."""
    col, root = asset
    path = os.path.join(ROOT, "public", "models", relative_path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    home = root.location.copy()
    root.location = (0, 0, 0)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action="DESELECT")
    copies, separate = [], []
    for o in list(col.objects):
        if o.type != "MESH":
            continue
        if o.name.startswith(tuple(keep_separate)):
            separate.append(o)
            continue
        c = o.copy()
        c.data = o.data.copy()
        col.objects.link(c)
        c.select_set(True)
        copies.append(c)
    bpy.context.view_layer.objects.active = copies[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = col.name + "_Base"
    for o in [joined, root] + separate:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True,
                              export_yup=True, export_animations=False)

    mesh = joined.data
    bpy.data.objects.remove(joined, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    for m in [m for m in bpy.data.meshes if m.users == 0]:
        bpy.data.meshes.remove(m)
    root.location = home
    return os.path.getsize(path)
