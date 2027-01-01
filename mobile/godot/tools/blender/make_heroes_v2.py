"""Detailed stylized heroes (v2) for the Godot app.

One organic, skinned body (Skin modifier + subdivision, automatic weights),
clothing and armour shells cut from that body so they bend with it, a detailed
head (eyes with iris and pupil, lids, brows, nose, lips, ears, hair) and
hand-made weapons.

    python make_heroes_v2.py hero_specs_v2.json ../../assets/heroes [hero-id ...]

Animation names stay Idle, Attack, Hit, Death so models are swappable.
"""
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_heroes import (BONES, animations, build_armature, hexcolor, material,  # noqa: E402
                         reset_scene, _materials)


# ---------------------------------------------------------------- helpers

def active():
    return bpy.context.view_layer.objects.active


def smooth(obj, subsurf=0):
    for p in obj.data.polygons:
        p.use_smooth = True
    if subsurf:
        m = obj.modifiers.new("sub", "SUBSURF")
        m.levels = subsurf
        m.render_levels = subsurf
    return obj


def mat_on(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return obj


def uv_sphere(loc, r, mat, scale=(1, 1, 1), seg=24, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(8, seg // 2), radius=r, location=loc, rotation=rot)
    o = active()
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    return smooth(mat_on(o, mat))


def cyl(a, b, r1, r2, mat, verts=16):
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=d.length, location=(a + b) / 2)
    o = active()
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    bpy.ops.object.transform_apply(rotation=True)
    return smooth(mat_on(o, mat))


def cube(loc, size, mat, rot=(0, 0, 0), bevel=0.01, segs=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = active()
    o.scale = size
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    mat_on(o, mat)
    if bevel:
        m = o.modifiers.new("bevel", "BEVEL")
        m.width = bevel
        m.segments = segs
        m.limit_method = "NONE"
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.shade_smooth()
    return o


def torus(loc, R, r, mat, rot=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot, major_segments=32,
                                     minor_segments=10)
    o = active()
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    return smooth(mat_on(o, mat))


def attach(obj, arm, bone):
    world = obj.matrix_world.copy()
    obj.parent = arm
    obj.parent_type = "BONE"
    obj.parent_bone = bone
    obj.matrix_world = world


def apply_all(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    for m in list(obj.modifiers):
        if m.type != "ARMATURE":
            bpy.ops.object.modifier_apply(modifier=m.name)


# ---------------------------------------------------------------- body

def body_graph(w, build):
    """Joint positions and skin radii (x, y). Facing -Y."""
    chest_r = (0.17 * w, 0.115 * w) if build != "slim" else (0.15 * w, 0.10 * w)
    fem = build == "feminine"
    v = [
        ("pelvis", (0, 0, 0.97), (0.15 * w * (1.08 if fem else 1.0), 0.10 * w)),
        ("waist", (0, 0, 1.12), (0.125 * w * (0.88 if fem else 1.0), 0.09 * w)),
        ("chest", (0, 0, 1.32), chest_r),
        ("upchest", (0, 0, 1.44), (chest_r[0] * 0.95, chest_r[1] * 0.92)),
        ("neck0", (0, 0.005, 1.52), (0.058, 0.055)),
        ("neck1", (0, 0.01, 1.60), (0.052, 0.05)),
    ]
    edges = [("pelvis", "waist"), ("waist", "chest"), ("chest", "upchest"), ("upchest", "neck0"), ("neck0", "neck1")]
    for s, sx in (("L", 1), ("R", -1)):
        v += [
            ("clav" + s, (0.10 * sx * w, 0, 1.47), (0.06 * w, 0.055 * w)),
            ("shoulder" + s, (0.21 * sx * w, 0, 1.45), (0.072 * w, 0.068 * w)),
            ("elbow" + s, (0.255 * sx * w, 0.01, 1.18), (0.052 * w, 0.05 * w)),
            ("wrist" + s, (0.275 * sx * w, 0, 0.95), (0.038 * w, 0.032 * w)),
            ("palm" + s, (0.28 * sx * w, -0.005, 0.88), (0.045, 0.02)),
            ("fingers" + s, (0.283 * sx * w, -0.01, 0.82), (0.038, 0.016)),
            ("thumb" + s, (0.27 * sx * w, -0.045, 0.89), (0.014, 0.014)),
            ("hip" + s, (0.095 * sx * w, 0, 0.93), (0.095 * w, 0.09 * w)),
            ("thigh" + s, (0.11 * sx * w, -0.005, 0.74), (0.082 * w, 0.08 * w)),
            ("knee" + s, (0.12 * sx * w, -0.01, 0.52), (0.06 * w, 0.06 * w)),
            ("calf" + s, (0.12 * sx * w, 0.01, 0.34), (0.06 * w, 0.062 * w)),
            ("ankle" + s, (0.12 * sx * w, 0.02, 0.10), (0.042 * w, 0.042 * w)),
            ("heel" + s, (0.12 * sx * w, 0.035, 0.045), (0.045, 0.04)),
            ("toe" + s, (0.12 * sx * w, -0.13, 0.035), (0.045, 0.03)),
        ]
        edges += [("upchest", "clav" + s), ("clav" + s, "shoulder" + s), ("shoulder" + s, "elbow" + s),
                  ("elbow" + s, "wrist" + s), ("wrist" + s, "palm" + s), ("palm" + s, "fingers" + s),
                  ("wrist" + s, "thumb" + s), ("pelvis", "hip" + s), ("hip" + s, "thigh" + s), ("thigh" + s, "knee" + s),
                  ("knee" + s, "calf" + s), ("calf" + s, "ankle" + s), ("ankle" + s, "heel" + s), ("ankle" + s, "toe" + s)]
    return v, edges


def build_body(spec, skin_mat):
    w = {"heavy": 1.22, "normal": 1.0, "slim": 0.9, "robe": 0.96, "feminine": 0.9}[spec.get("build", "normal")]
    verts, edges = body_graph(w, spec.get("build", "normal"))
    names = [n for n, _, _ in verts]
    mesh = bpy.data.meshes.new("body")
    mesh.from_pydata([p for _, p, _ in verts], [(names.index(a), names.index(b)) for a, b in edges], [])
    obj = bpy.data.objects.new("body", mesh)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    skin = obj.modifiers.new("skin", "SKIN")
    skin.use_smooth_shade = True
    skin.branch_smoothing = 0.6
    for i, (_, _, r) in enumerate(verts):
        obj.data.skin_vertices[0].data[i].radius = r
    obj.data.skin_vertices[0].data[names.index("pelvis")].use_root = True
    sub = obj.modifiers.new("sub", "SUBSURF")
    sub.levels = 2
    apply_all(obj)
    smooth(obj)
    mat_on(obj, skin_mat)
    return obj, w


def skin_to(obj, arm):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")


def shell(body, name, mat, keep, offset=0.012, thickness=0.0):
    """Clothing that follows the body: a copy of the body region pushed outwards."""
    dup = body.copy()
    dup.data = body.data.copy()
    dup.name = name
    bpy.context.scene.collection.objects.link(dup)
    bm = bmesh.new()
    bm.from_mesh(dup.data)
    gone = [v for v in bm.verts if not keep(v.co)]
    bmesh.ops.delete(bm, geom=gone, context="VERTS")
    for v in bm.verts:
        v.co += v.normal * offset
    bm.to_mesh(dup.data)
    bm.free()
    mat_on(dup, mat)
    if thickness:
        s = dup.modifiers.new("solid", "SOLIDIFY")
        s.thickness = thickness
        s.offset = 1.0
        bpy.context.view_layer.objects.active = dup
        bpy.ops.object.select_all(action="DESELECT")
        dup.select_set(True)
        bpy.ops.object.modifier_move_to_index(modifier="solid", index=0)
        bpy.ops.object.modifier_apply(modifier="solid")
    return dup


# ---------------------------------------------------------------- head

def build_head(spec, mats, parts):
    c = spec["colors"]
    skin = mats["skin"]
    hair = material("hair", hexcolor(c.get("hair", "#3a2a1c")), roughness=0.75)
    add = lambda o: parts.append((o, "head"))
    z = 1.72
    # Skull, cheeks and jaw blended as overlapping smooth volumes
    add(uv_sphere((0, 0.005, z + 0.01), 0.118, skin, scale=(0.92, 1.0, 1.08), seg=32))
    add(uv_sphere((0, -0.055, z - 0.07), 0.072, skin, scale=(1.05, 0.95, 0.75), seg=24))
    for sx in (1, -1):
        add(uv_sphere((0.055 * sx, -0.075, z - 0.025), 0.038, skin, scale=(1, 0.8, 0.9), seg=16))  # cheek
    # Nose: bridge + tip + wings
    add(cyl((0, -0.105, z + 0.015), (0, -0.125, z - 0.03), 0.012, 0.016, skin, verts=10))
    add(uv_sphere((0, -0.128, z - 0.033), 0.017, skin, seg=14))
    for sx in (1, -1):
        add(uv_sphere((0.014 * sx, -0.118, z - 0.038), 0.011, skin, seg=10))
    # Lips
    lip = material("lip", hexcolor(spec.get("lips", "#a8575a")), roughness=0.5)
    add(uv_sphere((0, -0.112, z - 0.072), 0.026, lip, scale=(1.0, 0.45, 0.32), seg=16))
    add(uv_sphere((0, -0.108, z - 0.084), 0.024, lip, scale=(0.95, 0.45, 0.35), seg=16))
    # Eyes: white, iris, pupil, highlight, upper and lower lids, brows
    white = material("eyewhite", hexcolor("#f2efe8"), roughness=0.25)
    iris_rgb = hexcolor(c.get("eyes", "#4a6fa8"))
    iris = material("iris", iris_rgb, roughness=0.2, emission=iris_rgb if spec.get("glow_eyes") else None, strength=5.0)
    pupil = material("pupil", hexcolor("#0b0b0f"), roughness=0.1)
    brow = material("brow", hexcolor(c.get("brows", c.get("hair", "#3a2a1c"))), roughness=0.8)
    for sx in (1, -1):
        ex = 0.042 * sx
        add(uv_sphere((ex, -0.094, z + 0.012), 0.022, white, scale=(1.1, 0.8, 0.85), seg=20))
        add(uv_sphere((ex, -0.111, z + 0.011), 0.0115, iris, scale=(1, 0.35, 1), seg=16))
        add(uv_sphere((ex, -0.1145, z + 0.011), 0.0055, pupil, scale=(1, 0.4, 1), seg=10))
        add(uv_sphere((ex + 0.004, -0.116, z + 0.016), 0.0022, white, seg=8))
        add(uv_sphere((ex, -0.097, z + 0.026), 0.025, skin, scale=(1.12, 0.78, 0.42), seg=16))   # upper lid
        add(uv_sphere((ex, -0.096, z - 0.004), 0.023, skin, scale=(1.1, 0.75, 0.3), seg=16))    # lower lid
        b = cube((ex + 0.002 * sx, -0.109, z + 0.045), (0.048, 0.012, 0.011), brow, bevel=0.004,
                 rot=(0, math.radians(-12 * sx), 0))
        add(b)
        # Ears: outer shell and inner fold
        elf = spec.get("elf_ears")
        ear_z = z + 0.005
        if elf:
            add(cyl((0.108 * sx, 0.01, ear_z - 0.01), (0.19 * sx, 0.04, ear_z + 0.07), 0.028, 0.004, skin, verts=12))
        add(uv_sphere((0.112 * sx, 0.012, ear_z), 0.03, skin, scale=(0.35, 0.75, 1.15), seg=16))
        add(uv_sphere((0.117 * sx, 0.008, ear_z), 0.017, material("earin", hexcolor(spec.get("skin", "#e7b48f")), roughness=0.9),
                      scale=(0.3, 0.6, 0.9), seg=12))
    # Hair
    style = spec.get("hair", "short")
    if style != "none":
        add(uv_sphere((0, 0.018, z + 0.045), 0.124, hair, scale=(0.96, 1.02, 0.92), seg=28))  # cap
        add(uv_sphere((0, -0.06, z + 0.095), 0.07, hair, scale=(1.3, 0.8, 0.45), seg=20))      # fringe
        for sx in (1, -1):
            add(uv_sphere((0.095 * sx, 0.02, z + 0.04), 0.05, hair, scale=(0.5, 1.0, 1.0), seg=16))  # sides
    if style == "long":
        for i, sx in enumerate((-0.07, -0.035, 0, 0.035, 0.07)):
            add(cyl((sx, 0.07, z + 0.06), (sx * 1.6, 0.1, z - 0.32 + abs(sx)), 0.045, 0.02, hair, verts=12))
        for sx in (1, -1):
            add(cyl((0.1 * sx, -0.01, z + 0.03), (0.13 * sx, -0.02, z - 0.22), 0.03, 0.012, hair, verts=10))
    elif style == "bun":
        add(uv_sphere((0, 0.055, z + 0.15), 0.055, hair, seg=20))
        add(torus((0, 0.05, z + 0.135), 0.03, 0.01, material("band", hexcolor("#b3262e"))))
    elif style == "wild":
        for i in range(9):
            a = math.radians(-100 + i * 25)
            add(cyl((math.sin(a) * 0.08, 0.02 + math.cos(a) * 0.05, z + 0.1), (math.sin(a) * 0.16, 0.08, z - 0.12),
                    0.03, 0.008, hair, verts=8))
    # Beard
    if spec.get("beard"):
        beard = material("beard", hexcolor(c.get("beard", c.get("hair", "#3a2a1c"))), roughness=0.8)
        add(uv_sphere((0, -0.085, z - 0.105), 0.06, beard, scale=(1.05, 0.7, 1.0), seg=20))
        for sx in (1, -1):
            add(uv_sphere((0.06 * sx, -0.065, z - 0.07), 0.038, beard, scale=(0.7, 0.8, 1.2), seg=14))
        add(uv_sphere((0, -0.115, z - 0.055), 0.03, beard, scale=(1.4, 0.5, 0.45), seg=14))  # moustache
        if spec.get("beard") == "long":
            add(cyl((0, -0.09, z - 0.14), (0, -0.085, z - 0.27), 0.045, 0.012, beard, verts=12))
    return hair


# ---------------------------------------------------------------- outfits

def build_outfit(spec, body, mats, parts, w):
    c = spec["colors"]
    main, second, trim, dark = mats["main"], mats["second"], mats["trim"], mats["dark"]
    outfit = spec.get("outfit", "tunic")
    shells = []
    # Trousers and boots for everyone
    shells.append(shell(body, "trousers", mats["cloth_dark"], lambda p: 0.30 < p.z < 1.02, 0.006))
    boot = material("boot", hexcolor(c.get("boots", "#3b2a1e")), roughness=0.55, metallic=0.1)
    shells.append(shell(body, "boots", boot, lambda p: p.z < 0.36, 0.014))
    parts.append((torus((0.12 * w, 0.0, 0.35), 0.072 * w, 0.014, trim if outfit == "plate" else boot), "shin.L"))
    parts.append((torus((-0.12 * w, 0.0, 0.35), 0.072 * w, 0.014, trim if outfit == "plate" else boot), "shin.R"))
    # Gloves
    glove = material("glove", hexcolor(c.get("gloves", c.get("dark", "#2a2420"))), roughness=0.6,
                     metallic=0.6 if outfit == "plate" else 0.0)
    if spec.get("gloves", True):
        shells.append(shell(body, "gloves", glove, lambda p: p.z < 0.99 and abs(p.x) > 0.2 * w and p.z > 0.78, 0.006))
    torso = lambda p: 0.98 < p.z < 1.53 and abs(p.x) < 0.2 * w
    if outfit == "plate":
        shells.append(shell(body, "cuirass", main, torso, 0.028))
        shells.append(shell(body, "rerebrace", main, lambda p: abs(p.x) > 0.19 * w and 1.1 < p.z < 1.5, 0.022))
        shells.append(shell(body, "vambrace", main, lambda p: abs(p.x) > 0.22 * w and 0.96 < p.z < 1.12, 0.02))
        shells.append(shell(body, "cuisses", main, lambda p: 0.55 < p.z < 0.9, 0.02))
        shells.append(shell(body, "greaves", main, lambda p: 0.14 < p.z < 0.48, 0.024))
        # Tabard front panel with emblem
        tab = material("tabard", hexcolor(c.get("tabard", c["second"])), roughness=0.8)
        parts.append((cube((0, -0.135 * w, 0.92), (0.2 * w, 0.02, 0.5), tab, bevel=0.01), "hips"))
        parts.append((cube((0, -0.147 * w, 0.92), (0.21 * w, 0.012, 0.51), trim, bevel=0.004), "hips"))
        parts.append((cube((0, -0.152 * w, 0.92), (0.18 * w, 0.012, 0.47), tab, bevel=0.004), "hips"))
        parts.append((uv_sphere((0, -0.16 * w, 1.0), 0.045, trim, scale=(1, 0.3, 1.2)), "hips"))
        # Pauldrons: layered plates
        for sx, side in ((1, "L"), (-1, "R")):
            for k in range(3):
                parts.append((uv_sphere((0.225 * sx * w, 0, 1.50 - k * 0.045), 0.11 * w - k * 0.01, main if k % 2 == 0 else trim,
                                        scale=(1.05, 1.0, 0.55), seg=24), "upper_arm." + side))
        parts.append((torus((0, 0, 1.53), 0.085, 0.022, trim), "chest"))  # gorget
        # Chest emblem
        parts.append((uv_sphere((0, -0.16 * w, 1.34), 0.05, trim, scale=(1, 0.35, 1.1)), "chest"))
    elif outfit in ("robe", "gown"):
        shells.append(shell(body, "top", main, torso, 0.016))
        shells.append(shell(body, "sleeves", second, lambda p: abs(p.x) > 0.18 * w and 0.96 < p.z < 1.5, 0.014))
        skirt = bpy.data.meshes.new("skirt")
        bm = bmesh.new()
        rings = [(1.02, 0.18 * w), (0.75, 0.25 * w), (0.45, 0.32 * w), (0.18, 0.38 * w)]
        segs = 32
        verts = []
        for zz, rr in rings:
            ring = [bm.verts.new((math.cos(a) * rr, math.sin(a) * rr * 0.85, zz)) for a in
                    [2 * math.pi * i / segs for i in range(segs)]]
            verts.append(ring)
        for r in range(len(verts) - 1):
            for i in range(segs):
                bm.faces.new((verts[r][i], verts[r][(i + 1) % segs], verts[r + 1][(i + 1) % segs], verts[r + 1][i]))
        bm.to_mesh(skirt)
        bm.free()
        so = bpy.data.objects.new("skirt", skirt)
        bpy.context.scene.collection.objects.link(so)
        mat_on(so, second)
        smooth(so, 1)
        sol = so.modifiers.new("solid", "SOLIDIFY")
        sol.thickness = 0.012
        parts.append((so, "hips"))
        parts.append((torus((0, 0, 0.19), 0.38 * w, 0.012, trim, scale=(1, 0.85, 1)), "hips"))
        parts.append((torus((0, 0, 1.03), 0.18 * w, 0.02, trim, scale=(1, 0.8, 1)), "hips"))
        if spec.get("pauldrons"):
            for sx, side in ((1, "L"), (-1, "R")):
                parts.append((uv_sphere((0.215 * sx * w, 0, 1.49), 0.095 * w, spec_mat(spec, "pauldron", main),
                                        scale=(1.1, 1.0, 0.6)), "upper_arm." + side))
                parts.append((torus((0.215 * sx * w, 0, 1.47), 0.09 * w, 0.012, trim), "upper_arm." + side))
    else:  # tunic / leather / monk
        shells.append(shell(body, "tunic", main, lambda p: 0.82 < p.z < 1.53 and abs(p.x) < 0.2 * w, 0.014))
        if outfit != "monk":
            shells.append(shell(body, "sleeves", second, lambda p: abs(p.x) > 0.18 * w and 1.08 < p.z < 1.5, 0.012))
        shells.append(shell(body, "bracers", mats["leather"], lambda p: abs(p.x) > 0.22 * w and 0.97 < p.z < 1.1, 0.016))
        if outfit == "monk":
            # Open robe over the chest and wide trousers
            shells.append(shell(body, "robe", second, lambda p: 0.82 < p.z < 1.5 and abs(p.x) > 0.045 and abs(p.x) < 0.2 * w,
                                0.022))
        if outfit == "leather":
            for k in range(4):
                parts.append((cube((0, -0.125 * w, 1.18 + k * 0.08), (0.2 * w, 0.01, 0.012), mats["leather"], bevel=0.003),
                              "chest" if k > 1 else "spine"))
    # Belt
    parts.append((torus((0, 0, 1.06), 0.145 * w, 0.02, mats["leather"], scale=(1, 0.75, 1)), "hips"))
    parts.append((cube((0, -0.115 * w, 1.06), (0.055, 0.02, 0.05), trim, bevel=0.006), "hips"))
    return shells


def spec_mat(spec, key, default):
    return default


# ---------------------------------------------------------------- weapons and props

def weapon(spec, item, mats, parts, w):
    kind = item["kind"]
    side = item.get("hand", "R")
    sx = -1 if side == "R" else 1
    hx, hz = 0.283 * sx * w, 0.86
    bone = "hand." + side
    steel = material("steel", hexcolor(item.get("metal", "#d3d8e0")), metallic=1.0, roughness=0.18)
    trim = mats["trim"]
    leather = mats["leather"]
    glow_rgb = hexcolor(item.get("glow", spec["colors"].get("glow", "#ffd166")))
    glow = material("glow_" + kind, glow_rgb, emission=glow_rgb, strength=5.0)
    add = lambda o: parts.append((o, bone))
    if kind == "sword":
        # Grip along Y (pointing forward), blade up and forward
        add(cyl((hx, 0.05, hz), (hx, -0.07, hz), 0.016, 0.016, leather, verts=12))
        add(uv_sphere((hx, 0.07, hz), 0.025, trim, seg=16))
        add(cube((hx, -0.08, hz), (0.03, 0.03, 0.2), trim, bevel=0.008))
        blade = glow if item.get("glow") else steel
        add(cube((hx, -0.45, hz), (0.012, 0.72, 0.055), blade, bevel=0.004))
        add(cube((hx, -0.45, hz), (0.014, 0.6, 0.012), material("fuller", hexcolor("#8f96a3"), metallic=1, roughness=0.3),
                 bevel=0.002))
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.04, radius2=0, depth=0.1, location=(hx, -0.86, hz),
                                        rotation=(math.radians(90), math.radians(45), 0))
        tip = active()
        tip.scale = (0.3, 1, 1)
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        mat_on(tip, blade)
        add(tip)
    elif kind == "hammer":
        add(cyl((hx, 0.0, hz - 0.12), (hx, 0.0, hz + 0.55), 0.02, 0.02, material("haft", hexcolor("#4a3322"), roughness=0.7)))
        for k in range(4):
            add(torus((hx, 0, hz - 0.05 + k * 0.04), 0.022, 0.006, leather))
        add(cube((hx, 0.0, hz + 0.58), (0.13, 0.28, 0.17), steel, bevel=0.02))
        add(cube((hx, 0.0, hz + 0.58), (0.14, 0.1, 0.18), trim, bevel=0.01))
        for sy in (1, -1):
            add(cube((hx, 0.15 * sy, hz + 0.58), (0.15, 0.02, 0.19), trim, bevel=0.006))
        add(uv_sphere((hx, 0, hz + 0.70), 0.025, trim))
    elif kind == "shield":
        mainm = mats["main"]
        sh = cube((hx + 0.07 * sx, -0.06, hz + 0.12), (0.05, 0.46, 0.6), mainm, bevel=0.06, segs=5)
        add(sh)
        field = material("shieldfield", hexcolor(item.get("field", spec["colors"].get("tabard", "#1f3a78"))), roughness=0.6)
        add(cube((hx + 0.098 * sx, -0.06, hz + 0.12), (0.02, 0.40, 0.53), field, bevel=0.04))
        add(cube((hx + 0.1 * sx, -0.06, hz + 0.12), (0.024, 0.42, 0.55), trim, bevel=0.04))
        add(cube((hx + 0.104 * sx, -0.06, hz + 0.12), (0.02, 0.38, 0.51), field, bevel=0.035))
        add(uv_sphere((hx + 0.115 * sx, -0.06, hz + 0.16), 0.08, trim, scale=(0.35, 1, 1.1)))  # boss / lion
        add(uv_sphere((hx + 0.13 * sx, -0.06, hz + 0.18), 0.035, trim, scale=(0.5, 1, 1)))
    elif kind == "dagger":
        blade = glow if item.get("glow") else steel
        add(cyl((hx, 0.04, hz), (hx, -0.05, hz), 0.013, 0.013, leather, verts=10))
        add(cube((hx, -0.055, hz), (0.02, 0.02, 0.09), trim, bevel=0.005))
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.035, radius2=0.0, depth=0.3, location=(hx, -0.21, hz),
                                        rotation=(math.radians(90), math.radians(45), 0))
        b = active()
        b.scale = (0.25, 1, 1)
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        mat_on(b, blade)
        add(b)
    elif kind == "staff":
        add(cyl((hx, 0, 0.3), (hx, 0, 1.72), 0.02, 0.024, material("haft", hexcolor(item.get("wood", "#2f2a26")), roughness=0.6)))
        for k in range(3):
            add(torus((hx, 0, 1.55 + k * 0.05), 0.028, 0.008, trim))
        for k in range(4):
            a = math.radians(k * 90)
            add(cyl((hx, 0, 1.72), (hx + math.cos(a) * 0.08, math.sin(a) * 0.08, 1.88), 0.012, 0.006, trim, verts=8))
        add(uv_sphere((hx, 0, 1.84), 0.07, glow, seg=24))
    elif kind == "spear":
        add(cyl((hx, 0, 0.3), (hx, 0, 1.86), 0.016, 0.016, trim))
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.055, radius2=0.0, depth=0.3, location=(hx, 0, 2.01))
        t = active()
        t.scale = (1, 0.3, 1)
        bpy.ops.object.transform_apply(scale=True)
        mat_on(t, glow if item.get("glow") else steel)
        add(t)
        add(torus((hx, 0, 1.86), 0.03, 0.01, trim))
    elif kind == "fist_glow":
        add(uv_sphere((hx, -0.01, hz), 0.07, glow, seg=16))
    elif kind == "bow":
        wood = material("bow", hexcolor(item.get("wood", "#6b4a23")), roughness=0.5)
        pts = []
        for i in range(13):
            t = -1 + i / 6.0
            pts.append(Vector((hx, -0.08 - 0.14 * (1 - t * t) + 0.04 * t * t, hz + 0.58 * t)))
        for a, b in zip(pts, pts[1:]):
            add(cyl(a, b, 0.017, 0.017, wood, verts=10))
        add(cyl(pts[0], pts[-1], 0.0025, 0.0025, material("string", hexcolor("#e8e0c8")), verts=6))
        add(cyl((hx, -0.2, hz - 0.03), (hx, -0.2, hz + 0.05), 0.02, 0.02, leather, verts=10))
        if item.get("glow"):
            add(cyl((hx, -0.08, hz), (hx, -0.7, hz), 0.006, 0.004, glow, verts=6))


def props(spec, mats, parts, w):
    c = spec["colors"]
    for p in spec.get("props", []):
        kind = p if isinstance(p, str) else p["kind"]
        if kind == "cape":
            cape = material("cape", hexcolor(c.get("cape", c["second"])), roughness=0.85)
            me = bpy.data.meshes.new("cape")
            bm = bmesh.new()
            cols, rows = 9, 8
            grid = []
            for r in range(rows):
                zz = 1.5 - r * 0.15
                width = 0.2 * w + r * 0.025
                row = []
                for i in range(cols):
                    t = -1 + 2 * i / (cols - 1)
                    row.append(bm.verts.new((t * width, 0.14 * w + 0.02 * r + 0.03 * (1 - t * t), zz)))
                grid.append(row)
            for r in range(rows - 1):
                for i in range(cols - 1):
                    bm.faces.new((grid[r][i], grid[r][i + 1], grid[r + 1][i + 1], grid[r + 1][i]))
            bm.to_mesh(me)
            bm.free()
            co = bpy.data.objects.new("cape", me)
            bpy.context.scene.collection.objects.link(co)
            mat_on(co, cape)
            smooth(co, 1)
            co.modifiers.new("solid", "SOLIDIFY").thickness = 0.01
            parts.append((co, "chest"))
            for sx in (1, -1):
                parts.append((uv_sphere((0.15 * sx * w, -0.02, 1.5), 0.03, mats["trim"]), "chest"))  # clasps
        elif kind == "helmet":
            steel = mats["main"]
            parts.append((uv_sphere((0, 0.005, 1.755), 0.138, steel, scale=(0.95, 1.05, 1.0), seg=32), "head"))
            parts.append((cube((0, -0.128, 1.70), (0.17, 0.03, 0.1), steel, bevel=0.02), "head"))  # faceguard sides
            parts.append((cube((0, -0.135, 1.73), (0.16, 0.02, 0.02), mats["dark"], bevel=0.005), "head"))  # slit
            parts.append((cube((0, -0.14, 1.71), (0.02, 0.02, 0.09), mats["trim"], bevel=0.004), "head"))  # nose guard
            parts.append((torus((0, 0, 1.76), 0.135, 0.01, mats["trim"], scale=(0.95, 1.05, 1)), "head"))
            parts.append((cyl((0, 0.0, 1.88), (0, 0.04, 2.02), 0.02, 0.004, mats["trim"]), "head"))
        elif kind == "hood":
            hood = material("hood", hexcolor(c.get("hood", c["second"])), roughness=0.85)
            parts.append((uv_sphere((0, 0.02, 1.74), 0.15, hood, scale=(1.0, 1.08, 1.12), seg=28), "head"))
            parts.append((cyl((0, 0.06, 1.86), (0, 0.16, 1.98), 0.08, 0.005, hood), "head"))
            parts.append((uv_sphere((0, -0.03, 1.68), 0.12, material("shadow", hexcolor("#07070a"), roughness=1), scale=(0.85, 0.7, 0.9)),
                          "head"))
            parts.append((cube((0, -0.13, 1.61), (0.17, 0.03, 0.09), material("mask", hexcolor(c.get("mask", "#1a1a22")), roughness=0.6),
                               bevel=0.02), "head"))
        elif kind == "crown":
            parts.append((torus((0, 0.005, 1.835), 0.112, 0.013, mats["trim"]), "head"))
            for i in range(7):
                a = math.radians(-90 + 30 * i)
                tip = cyl((math.sin(a) * 0.112, -math.cos(a) * 0.112 + 0.005, 1.84),
                          (math.sin(a) * 0.118, -math.cos(a) * 0.118 + 0.005, 1.90 + (0.03 if i == 3 else 0)), 0.013, 0.002,
                          mats["trim"], verts=8)
                parts.append((tip, "head"))
            gem_rgb = hexcolor(c.get("glow", "#8fd3ff"))
            parts.append((uv_sphere((0, -0.118, 1.85), 0.014, material("gem", gem_rgb, emission=gem_rgb, strength=4)), "head"))
        elif kind == "spiked_crown":
            dark = mats["dark"]
            parts.append((torus((0, 0.005, 1.84), 0.118, 0.018, dark), "head"))
            for i in range(9):
                a = math.radians(-120 + 30 * i)
                parts.append((cyl((math.sin(a) * 0.118, -math.cos(a) * 0.118, 1.85),
                                  (math.sin(a) * 0.14, -math.cos(a) * 0.14, 2.0 - abs(i - 4) * 0.02), 0.018, 0.002, dark, verts=8),
                              "head"))
        elif kind == "leaf_crown":
            leaf = material("leaf", hexcolor("#6aa443"), roughness=0.6)
            parts.append((torus((0, 0.005, 1.82), 0.124, 0.008, material("vine", hexcolor("#4b6a2c"))), "head"))
            for i in range(10):
                a = math.radians(-120 + 26 * i)
                parts.append((uv_sphere((math.sin(a) * 0.126, -math.cos(a) * 0.126 + 0.005, 1.835), 0.028, leaf,
                                        scale=(0.9, 0.35, 1.6), seg=10, rot=(0, 0, a)), "head"))
        elif kind == "beads":
            bead = material("bead", hexcolor("#5b3a1f"), roughness=0.35)
            for i in range(16):
                a = math.radians(i * 22.5)
                parts.append((uv_sphere((math.sin(a) * 0.16 * w, -math.cos(a) * 0.115 * w - 0.01, 1.46 - (1 + math.cos(a)) * 0.05),
                                        0.024, bead, seg=10), "chest"))
        elif kind == "sash":
            sash = material("sash", hexcolor(c.get("sash", "#a8242c")), roughness=0.7)
            parts.append((torus((0, 0, 1.03), 0.15 * w, 0.035, sash, scale=(1, 0.78, 0.8)), "hips"))
            parts.append((cube((0.09, -0.12 * w, 0.86), (0.07, 0.015, 0.32), sash, bevel=0.01, rot=(0, math.radians(-8), 0)), "hips"))
        elif kind == "quiver":
            q = material("quiver", hexcolor("#5b3a1f"), roughness=0.7)
            parts.append((cyl((0.09, 0.15, 1.12), (-0.08, 0.16, 1.58), 0.05, 0.045, q), "chest"))
            for i in range(4):
                parts.append((cyl((-0.06 + i * 0.02, 0.16, 1.55), (-0.11 + i * 0.02, 0.17, 1.73), 0.006, 0.006,
                                  material("arrow", hexcolor("#c8b48a")), verts=6), "chest"))
                parts.append((uv_sphere((-0.11 + i * 0.02, 0.17, 1.74), 0.014, material("fletch", hexcolor("#e8f0d8")),
                                        scale=(0.4, 1, 1.4), seg=8), "chest"))
        elif kind == "skull_face":
            pass


# ---------------------------------------------------------------- build

def build(spec):
    c = spec["colors"]
    mats = {
        "skin": material("skin", hexcolor(spec.get("skin", "#e2ae8b")), roughness=0.55),
        "main": material("main", hexcolor(c["main"]), metallic=spec.get("metal", 0.2), roughness=0.32),
        "second": material("second", hexcolor(c["second"]), roughness=0.7),
        "trim": material("trim", hexcolor(c.get("trim", "#d9b24a")), metallic=0.95, roughness=0.25),
        "dark": material("dark", hexcolor(c.get("dark", "#1b1c24")), metallic=0.3, roughness=0.45),
        "leather": material("leather", hexcolor(c.get("leather", "#5a3d27")), roughness=0.65),
        "cloth_dark": material("clothdark", hexcolor(c.get("trousers", c.get("dark", "#2a2a33"))), roughness=0.8),
    }
    arm = build_armature(spec["id"])
    body, w = build_body(spec, mats["skin"])
    skin_to(body, arm)
    parts = []
    build_head(spec, mats, parts)
    shells = build_outfit(spec, body, mats, parts, w)
    for s in shells:
        s.parent = arm
        s.matrix_parent_inverse = body.matrix_parent_inverse.copy()
    props(spec, mats, parts, w)
    for item in spec.get("weapons", []):
        weapon(spec, item, mats, parts, w)
    for obj, bone in parts:
        apply_all(obj)
        attach(obj, arm, bone)
    return arm


def export(arm, path):
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    for child in arm.children_recursive:
        child.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True,
                              export_animations=True, export_animation_mode="NLA_TRACKS", export_force_sampling=True,
                              export_yup=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    specs_path, out_dir, *only = argv
    specs = json.load(open(specs_path, encoding="utf-8"))
    os.makedirs(out_dir, exist_ok=True)
    for spec in specs["heroes"]:
        if only and spec["id"] not in only:
            continue
        reset_scene()
        _materials.clear()
        arm = build(spec)
        animations(arm, spec.get("attack", "swing"))
        path = os.path.join(out_dir, spec["id"].replace(":", "_") + ".glb")
        export(arm, path)
        print("built", spec["id"], os.path.getsize(path), "bytes")


if __name__ == "__main__":
    main()
