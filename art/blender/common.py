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


def mat(name, color, rough=0.88, metal=0.0):
    """Get or make a stylized PBR material. `color` is a PALETTE key or a hex string."""
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    rgba = linear_rgba(PALETTE.get(color, color))
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = rough
    if "Metallic" in bsdf.inputs:
        bsdf.inputs["Metallic"].default_value = metal
    m.diffuse_color = rgba
    return m


def mat_metal(name, color, metal=0.78, rough=0.32):
    """Metallic material for weapons, armor, iron/steel, and ore veins."""
    return mat(name, color, rough=rough, metal=metal)


def mat_emissive(name, color, strength=1.4, rough=0.4):
    """Warm glowing material for windows, lanterns, forges, and torches."""
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    m = mat(name, color, rough=rough)
    rgba = linear_rgba(PALETTE.get(color, color))
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = rgba
        bsdf.inputs["Emission Strength"].default_value = strength
    return m


def bevel_bm(bm, width=0.016, segments=1):
    """Apply subtle stylized micro-bevel to catch directional sunlight rim highlights."""
    if not bm.edges:
        return
    try:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=width,
            segments=segments,
            affect="EDGES",
            clamp_overlap=True,
        )
    except Exception:
        pass


def warp_bm(bm, strength=0.02, seed=0):
    """Subtle organic vertex jitter to break rigid primitive silhouettes."""
    rng = random.Random(seed)
    for v in bm.verts:
        if v.co.z > 0.02:
            v.co.x += rng.uniform(-strength, strength)
            v.co.y += rng.uniform(-strength, strength)
            v.co.z += rng.uniform(-strength * 0.6, strength * 0.6)


def paint_ao_gradient(me, dark_bottom=0.76, bright_top=1.10, noise=0.025):
    """Bake stylized height-contact AO + directional sky-bounce into vertex colors."""
    if not me.vertices:
        return
    zs = [v.co.z for v in me.vertices]
    zmin, zmax = min(zs), max(zs)
    span = max(0.35, zmax - zmin)
    attr = me.color_attributes.get("Col") or me.color_attributes.new(
        name="Col", type="BYTE_COLOR", domain="CORNER"
    )
    rng = random.Random(len(me.vertices) * 31)
    for poly in me.polygons:
        nz = poly.normal.z
        sky = 1.0 + 0.08 * nz if nz > 0.25 else (0.84 if nz < -0.25 else 1.0)
        jitter = rng.uniform(-noise, noise)
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index]
            t = max(0.0, min(1.0, (v.co.z - zmin) / span))
            g = dark_bottom + (bright_top - dark_bottom) * (t ** 0.75)
            val = max(0.55, min(1.0, g * sky + jitter))
            attr.data[li].color = (val, val, val, 1.0)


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


def box(asset, name, size, loc, material, rot=(0, 0, 0), bevel=0.012):
    """Box with `size` (x, y, z) centred on `loc` and subtle stylized micro-bevel."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    min_dim = min(abs(size[0]), abs(size[1]), abs(size[2]))
    if bevel > 0 and min_dim >= 0.06:
        bevel_bm(bm, width=min(bevel, min_dim * 0.18), segments=1)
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
    paint_ao_gradient(joined.data)
    for o in [joined, root] + separate:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True,
                              export_yup=True, export_animations=False, export_attributes=True)

    mesh = joined.data
    bpy.data.objects.remove(joined, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    for m in [m for m in bpy.data.meshes if m.users == 0]:
        bpy.data.meshes.remove(m)
    root.location = home
    return os.path.getsize(path)


# ---------- building kit ----------

def gable_roof(a, name, w, d, z, rise, material, over=0.14, thick=0.07, at=(0, 0), rows=4):
    """Two roof slabs with shingle rows; the ridge runs along X."""
    ax, ay = at
    hw, hd = w / 2 + over, d / 2 + over
    drop = rise * over / (d / 2)
    for side, s in (("F", -1), ("B", 1)):
        pts = [(-hw, s * hd, z - drop), (hw, s * hd, z - drop), (hw, 0, z + rise), (-hw, 0, z + rise)]
        pts += [(x, y, zz + thick) for x, y, zz in pts]
        solid(a, f"{name}{side}", pts, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5),
                                        (2, 3, 7, 6), (3, 0, 4, 7)], material, (ax, ay, 0))
        for k in range(1, rows):
            t = k / rows
            box(a, f"{name}Row{side}{k}", (2 * hw + 0.02, 0.05, 0.035),
                (ax, ay + s * hd * (1 - t), (z - drop) + (rise + drop) * t + thick), material)
    cylinder(a, name + "Ridge", (ax - hw - 0.02, ay, z + rise + thick),
             (ax + hw + 0.02, ay, z + rise + thick), 0.055, mat("Timber", "timber"), 6)


def gable_ends(a, w, d, z, rise, material, at=(0, 0)):
    ax, ay = at
    for i, x in enumerate((-w / 2, w / 2)):
        t = 0.04 if x < 0 else -0.04
        pts = [(x, -d / 2, z), (x, d / 2, z), (x, 0, z + rise),
               (x + t, -d / 2, z), (x + t, d / 2, z), (x + t, 0, z + rise)]
        solid(a, f"Gable{i}", pts, [(0, 1, 2), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)],
              material, (ax, ay, 0))


def hip_roof(a, name, w, d, z, rise, material, at=(0, 0)):
    """Four-sided pointed roof."""
    ax, ay = at
    pts = [(-w / 2, -d / 2, z), (w / 2, -d / 2, z), (w / 2, d / 2, z), (-w / 2, d / 2, z), (0, 0, z + rise)]
    solid(a, name, pts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (0, 3, 2, 1)], material, (ax, ay, 0))


def door(a, x, y, h=0.62, w=0.36, z=0.1):
    """Door on a front wall located at `y`."""
    box(a, "DoorFrame", (w + 0.1, 0.06, h + 0.05), (x, y - 0.01, (h + 0.05) / 2 + z), mat("Timber", "timber"))
    box(a, "Door", (w, 0.05, h), (x, y - 0.035, h / 2 + z), mat("Wood", "wood"))
    box(a, "Handle", (0.04, 0.03, 0.04), (x + w * 0.3, y - 0.07, h * 0.5 + z), mat("Dark", "dark"))
    box(a, "Step", (w + 0.16, 0.18, 0.07), (x, y - 0.1, 0.035), mat("StoneDark", "stone_dark"))


def window(a, name, loc, axis="y", sign=-1, s=0.26):
    x, y, z = loc

    def put(n, sx, sz, depth, material, dz=0.0):
        if axis == "y":
            box(a, name + n, (sx, depth, sz), (x, y + sign * depth / 2, z + dz), material)
        else:
            box(a, name + n, (depth, sx, sz), (x + sign * depth / 2, y, z + dz), material)

    put("Frame", s + 0.08, s + 0.08, 0.035, mat("Timber", "timber"))
    put("Sill", s + 0.14, 0.05, 0.08, mat("Timber", "timber"), dz=-(s / 2 + 0.04))
    put("Glass", s, s, 0.05, mat_emissive("Glass", "glass", strength=0.95, rough=0.35))
    put("BarV", 0.025, s, 0.062, mat("Timber", "timber"))
    put("BarH", s, 0.025, 0.062, mat("Timber", "timber"))


def chimney(a, x, y, z0, z1):
    box(a, "Chimney", (0.22, 0.22, z1 - z0), (x, y, (z0 + z1) / 2), mat("Stone", "stone"))
    box(a, "ChimneyCap", (0.28, 0.28, 0.06), (x, y, z1), mat("StoneDark", "stone_dark"))


def slab(a, w, d, h=0.1):
    box(a, "Floor", (w, d, h), (0, 0, h / 2), mat("StoneDark", "stone_dark"))


def posts(a, w, d, z0, z1, r=0.06, at=(0, 0)):
    for i, x in enumerate((-w / 2, w / 2)):
        for j, y in enumerate((-d / 2, d / 2)):
            box(a, f"Post{i}{j}", (r * 2, r * 2, z1 - z0), (at[0] + x, at[1] + y, (z0 + z1) / 2),
                mat("Timber", "timber"))


def log_stack(a, x, y, z=0.1, length=0.5, r=0.065, rows=3, along="x"):
    """A small pyramid of logs."""
    for row in range(rows):
        count = rows - row
        for i in range(count):
            off = (i - (count - 1) / 2) * r * 2.05
            h = z + r + row * r * 1.75
            if along == "x":
                p0, p1 = (x - length / 2, y + off, h), (x + length / 2, y + off, h)
            else:
                p0, p1 = (x + off, y - length / 2, h), (x + off, y + length / 2, h)
            cylinder(a, "StackLog", p0, p1, r, mat("Bark", "bark"), 6)


def flag(a, x, y, z0, z1, color="b3262e"):
    cylinder(a, "Pole", (x, y, z0), (x, y, z1), 0.028, mat("Timber", "timber"), 5)
    solid(a, "Flag", [(0, 0, 0), (0.42, 0, -0.11), (0, 0, -0.24), (0, 0.015, 0), (0.42, 0.015, -0.11),
                      (0, 0.015, -0.24)], [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)],
          mat("Flag_" + color, color), (x + 0.02, y, z1))


def finish(name, assets):
    """Save the .blend, export every (asset, relative_path), and report triangle counts."""
    sun = bpy.data.lights.new("Sun", "SUN")
    sun.energy = 3
    so = bpy.data.objects.new("Sun", sun)
    bpy.context.scene.collection.objects.link(so)
    so.rotation_euler = (0.7, 0.4, 0.3)
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "art", "blender", name + ".blend"))
    for a, path in assets:
        print("DONE", path, "tris", triangle_count(a), "bytes", export_glb(a, path))
    bpy.ops.wm.save_mainfile()
