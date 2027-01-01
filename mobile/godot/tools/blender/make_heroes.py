"""Builds stylized, rigged and animated hero models for the Godot app.

Run with the Blender Python module (bpy) or Blender itself:
    python make_heroes.py hero_specs.json ../../assets/heroes [hero-id ...]

Every hero shares one skeleton and four animations (Idle, Attack, Hit, Death),
so a later model (for example a Meshy export with the same animation names)
can replace a file without code changes.
"""
import json
import math
import os
import sys

import bpy
from mathutils import Euler, Matrix, Vector

# ---------------------------------------------------------------- scene


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    return scene


_materials = {}


def material(name, color, metallic=0.0, roughness=0.6, emission=None, strength=2.0):
    key = (name, tuple(color), metallic, roughness, tuple(emission) if emission else None)
    if key in _materials:
        return _materials[key]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*srgb_to_linear(color), 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        bsdf.inputs["Emission Color"].default_value = (*srgb_to_linear(emission), 1.0)
        bsdf.inputs["Emission Strength"].default_value = strength
    _materials[key] = mat
    return mat


def srgb_to_linear(rgb):
    out = []
    for c in rgb:
        c = c / 255.0 if c > 1.0 else c
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return out


def hexcolor(value):
    value = value.lstrip("#")
    return [int(value[i:i + 2], 16) for i in (0, 2, 4)]


# ---------------------------------------------------------------- skeleton

BONES = {
    # name: (head, tail, parent)
    "hips": ((0, 0, 0.95), (0, 0, 1.08), None),
    "spine": ((0, 0, 1.08), (0, 0, 1.28), "hips"),
    "chest": ((0, 0, 1.28), (0, 0, 1.50), "spine"),
    "neck": ((0, 0, 1.50), (0, 0, 1.58), "chest"),
    "head": ((0, 0, 1.58), (0, 0, 1.85), "neck"),
    "upper_arm.L": ((0.22, 0, 1.46), (0.26, 0, 1.18), "chest"),
    "forearm.L": ((0.26, 0, 1.18), (0.28, 0, 0.93), "upper_arm.L"),
    "hand.L": ((0.28, 0, 0.93), (0.28, 0, 0.84), "forearm.L"),
    "upper_arm.R": ((-0.22, 0, 1.46), (-0.26, 0, 1.18), "chest"),
    "forearm.R": ((-0.26, 0, 1.18), (-0.28, 0, 0.93), "upper_arm.R"),
    "hand.R": ((-0.28, 0, 0.93), (-0.28, 0, 0.84), "forearm.R"),
    "thigh.L": ((0.11, 0, 0.95), (0.12, 0, 0.52), "hips"),
    "shin.L": ((0.12, 0, 0.52), (0.12, 0.02, 0.10), "thigh.L"),
    "foot.L": ((0.12, 0.02, 0.10), (0.12, -0.14, 0.03), "shin.L"),
    "thigh.R": ((-0.11, 0, 0.95), (-0.12, 0, 0.52), "hips"),
    "shin.R": ((-0.12, 0, 0.52), (-0.12, 0.02, 0.10), "thigh.R"),
    "foot.R": ((-0.12, 0.02, 0.10), (-0.12, -0.14, 0.03), "shin.R"),
}


def build_armature(name):
    data = bpy.data.armatures.new(name + "_rig")
    arm = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for bone_name, (head, tail, parent) in BONES.items():
        b = data.edit_bones.new(bone_name)
        b.head = head
        b.tail = tail
        b.roll = 0.0
        if parent:
            b.parent = data.edit_bones[parent]
            b.use_connect = False
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"
    return arm


# ---------------------------------------------------------------- mesh parts

def _finish(obj, mat, smooth=True, bevel=0.0):
    if mat:
        obj.data.materials.append(mat)
    if smooth:
        for poly in obj.data.polygons:
            poly.use_smooth = True
    if bevel > 0:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
    return obj


def box(loc, size, mat, rot=(0, 0, 0), bevel=0.015):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return _finish(obj, mat, smooth=False, bevel=bevel)


def sphere(loc, radius, mat, scale=(1, 1, 1), segments=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=segments // 2, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    return _finish(obj, mat)


def limb(start, end, r1, r2, mat, verts=12):
    """Tapered cylinder between two points."""
    start, end = Vector(start), Vector(end)
    d = end - start
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=d.length, location=(start + end) / 2)
    obj = bpy.context.active_object
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    bpy.ops.object.transform_apply(rotation=True)
    return _finish(obj, mat)


def cone(loc, r1, r2, depth, mat, rot=(0, 0, 0), verts=16, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    return _finish(obj, mat)


def torus(loc, major, minor, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, location=loc, rotation=rot,
                                     major_segments=24, minor_segments=8)
    obj = bpy.context.active_object
    bpy.ops.object.transform_apply(rotation=True)
    return _finish(obj, mat)


def attach(obj, arm, bone):
    world = obj.matrix_world.copy()
    obj.parent = arm
    obj.parent_type = "BONE"
    obj.parent_bone = bone
    obj.matrix_world = world


# ---------------------------------------------------------------- hero body

def build_hero(spec):
    name = spec["id"]
    build = spec.get("build", "normal")  # heavy / normal / slim / robe
    c = spec["colors"]
    skin = material("skin", hexcolor(spec.get("skin", "#e7b48f")), roughness=0.7)
    main = material("main", hexcolor(c["main"]), metallic=spec.get("metal", 0.2), roughness=0.45)
    second = material("second", hexcolor(c["second"]), roughness=0.7)
    trim = material("trim", hexcolor(c.get("trim", "#d9b24a")), metallic=0.9, roughness=0.3)
    glow_rgb = hexcolor(c.get("glow", c.get("trim", "#ffd166")))
    glow = material("glow", glow_rgb, emission=glow_rgb, strength=4.0)
    dark = material("dark", hexcolor(c.get("dark", "#1b1c24")), metallic=0.3, roughness=0.5)

    arm = build_armature(name)
    w = {"heavy": 1.25, "normal": 1.0, "slim": 0.88, "robe": 0.95}[build]
    parts = []

    def add(obj, bone):
        parts.append((obj, bone))

    # Torso: tapered, rounded chest over a narrower waist
    add(cone((0, 0, 1.36), 0.17 * w, 0.23 * w, 0.32, main, verts=16, scale=(1.0, 0.68, 1.0)), "chest")
    add(sphere((0, -0.02, 1.40), 0.19 * w, main, scale=(1.15, 0.72, 0.85)), "chest")
    add(cone((0, 0, 1.15), 0.15 * w, 0.17 * w, 0.20, second, verts=16, scale=(1.0, 0.7, 1.0)), "spine")
    add(cone((0, 0, 1.01), 0.17 * w, 0.15 * w, 0.14, dark, verts=16, scale=(1.0, 0.72, 1.0)), "hips")
    add(torus((0, 0, 1.07), 0.16 * w, 0.02, trim), "hips")  # belt
    add(box((0, -0.12 * w, 1.07), (0.07, 0.03, 0.06), trim, bevel=0.01), "hips")  # buckle
    # Neck and head (slightly large head for a readable, stylized look)
    add(limb((0, 0, 1.50), (0, 0, 1.60), 0.06, 0.055, skin), "neck")
    add(sphere((0, -0.01, 1.72), 0.145, skin, scale=(0.9, 0.95, 1.05), segments=24), "head")
    add(sphere((0, -0.10, 1.64), 0.07, skin, scale=(1.1, 0.8, 0.7), segments=16), "head")  # jaw
    add(sphere((0, -0.145, 1.71), 0.02, skin, segments=10), "head")  # nose
    eye = material("eye", hexcolor(c.get("eyes", "#20242e")), emission=hexcolor(c["eyes"]) if spec.get("glow_eyes") else None,
                   strength=6.0)
    white = material("eyewhite", hexcolor("#f4f1ea"), roughness=0.4)
    for x in (0.05, -0.05):
        add(sphere((x, -0.118, 1.745), 0.024, white, scale=(1, 0.5, 0.8), segments=12), "head")
        add(sphere((x, -0.128, 1.745), 0.013, eye, segments=10), "head")
        add(box((x, -0.125, 1.785), (0.05, 0.012, 0.012), material("brow", hexcolor(c.get("hair", "#3a2a1c"))), bevel=0.004), "head")

    # Arms with shoulder and elbow joints
    for side, sx in (("L", 1), ("R", -1)):
        add(sphere((0.22 * sx * w, 0, 1.46), 0.085 * w, main if build == "heavy" else second), "upper_arm." + side)
        add(limb((0.22 * sx * w, 0, 1.46), (0.26 * sx * w, 0, 1.18), 0.078 * w, 0.065 * w, main if build == "heavy" else second),
            "upper_arm." + side)
        add(sphere((0.26 * sx * w, 0, 1.18), 0.066 * w, second), "forearm." + side)
        add(limb((0.26 * sx * w, 0, 1.18), (0.28 * sx * w, 0, 0.95), 0.066 * w, 0.055 * w, second if build == "heavy" else skin),
            "forearm." + side)
        add(sphere((0.28 * sx * w, -0.005, 0.90), 0.058, dark if spec.get("gloves", True) else skin, scale=(0.8, 1.0, 1.1)),
            "hand." + side)
        add(limb((0.265 * sx * w, 0, 1.09), (0.28 * sx * w, 0, 0.96), 0.07 * w, 0.062 * w, trim), "forearm." + side)

    # Legs with boots
    for side, sx in (("L", 1), ("R", -1)):
        add(limb((0.11 * sx, 0, 0.97), (0.12 * sx, 0, 0.52), 0.105 * w, 0.078 * w, dark), "thigh." + side)
        add(limb((0.12 * sx, 0, 0.52), (0.12 * sx, 0.01, 0.14), 0.078 * w, 0.06 * w, main if build == "heavy" else dark),
            "shin." + side)
        add(limb((0.12 * sx, 0.005, 0.34), (0.12 * sx, 0.01, 0.10), 0.082 * w, 0.072 * w,
                 material("boot", hexcolor(c.get("boots", "#3b2a1e")), roughness=0.6)), "shin." + side)
        add(sphere((0.12 * sx, -0.05, 0.06), 0.07, material("boot", hexcolor(c.get("boots", "#3b2a1e")), roughness=0.6),
                   scale=(0.9, 1.6, 0.7)), "foot." + side)
        add(sphere((0.12 * sx, -0.02, 0.52), 0.07 * w, trim, scale=(1, 0.8, 1), segments=12), "shin." + side)  # knee

    # Role kit
    for feature in spec.get("features", []):
        build_feature(feature, spec, add, locals())

    # Weapons
    for weapon in spec.get("weapons", []):
        build_weapon(weapon, spec, add, locals())

    for obj, bone in parts:
        attach(obj, arm, bone)
    return arm


def build_feature(feature, spec, add, mats):
    main, second, trim, glow, dark, skin = (mats[k] for k in ("main", "second", "trim", "glow", "dark", "skin"))
    w = mats["w"]
    c = spec["colors"]
    hair = material("hair", hexcolor(c.get("hair", "#3a2a1c")), roughness=0.8)
    kind = feature if isinstance(feature, str) else feature["kind"]
    if kind == "pauldrons":
        for sx in (1, -1):
            add(sphere((0.27 * sx * w, 0, 1.49), 0.12 * w, main, scale=(1.1, 1.0, 0.75)), "chest")
            add(torus((0.27 * sx * w, 0, 1.47), 0.11 * w, 0.018, trim, rot=(0, math.radians(90 * sx) * 0.2, 0)), "chest")
    elif kind == "helmet":
        add(sphere((0, -0.005, 1.735), 0.163, main, scale=(1.0, 1.02, 1.0)), "head")
        add(box((0, -0.158, 1.73), (0.19, 0.03, 0.04), dark, bevel=0.005), "head")  # visor slit
        add(cone((0, 0, 1.92), 0.035, 0.0, 0.12, trim), "head")
    elif kind == "beard":
        add(cone((0, -0.11, 1.60), 0.1, 0.02, 0.18, hair, rot=(math.radians(180 + 15), 0, 0)), "head")
    elif kind == "hair_long":
        add(sphere((0, 0.015, 1.755), 0.157, hair, scale=(1.0, 1.0, 0.97)), "head")
        add(box((0, 0.08, 1.52), (0.22, 0.06, 0.42), hair, bevel=0.03), "chest")
    elif kind == "hair_bun":
        add(sphere((0, 0.015, 1.755), 0.153, hair, scale=(1.0, 1.0, 0.95)), "head")
        add(sphere((0, 0.05, 1.92), 0.07, hair), "head")
        add(box((0, 0.09, 1.45), (0.10, 0.04, 0.38), hair, bevel=0.02), "chest")
    elif kind == "hood":
        add(cone((0, 0.015, 1.77), 0.2, 0.02, 0.44, second, verts=18, scale=(1.0, 1.08, 1.0)), "head")
        add(box((0, -0.15, 1.71), (0.2, 0.04, 0.17), dark, bevel=0.04), "head")  # shadowed face
    elif kind == "crown":
        add(torus((0, 0, 1.86), 0.125, 0.016, trim), "head")
        for i in range(5):
            a = math.radians(-60 + 30 * i)
            add(cone((math.sin(a) * 0.125, -math.cos(a) * 0.125, 1.90), 0.02, 0.0, 0.08, glow if i == 2 else trim), "head")
    elif kind == "spiked_crown":
        for i in range(7):
            a = math.radians(-90 + 30 * i)
            add(cone((math.sin(a) * 0.135, -math.cos(a) * 0.135, 1.94), 0.022, 0.0, 0.2, dark), "head")
        add(torus((0, 0, 1.86), 0.14, 0.022, dark), "head")
    elif kind == "skull_face":
        add(sphere((0, -0.012, 1.72), 0.148, material("bone", hexcolor("#d8d2c0"), roughness=0.9), scale=(0.9, 0.95, 1.05)), "head")
        add(box((0, -0.135, 1.62), (0.11, 0.03, 0.03), dark, bevel=0.005), "head")  # teeth gap
    elif kind == "leaf_crown":
        leaf = material("leaf", hexcolor("#5f9a3a"), roughness=0.7)
        add(torus((0, 0, 1.83), 0.15, 0.013, leaf), "head")
        for i in range(6):
            a = math.radians(-100 + 40 * i)
            add(sphere((math.sin(a) * 0.15, -math.cos(a) * 0.15, 1.84), 0.034, leaf, scale=(1, 0.4, 1.6), segments=8), "head")
    elif kind == "elf_ears":
        for sx in (1, -1):
            add(cone((0.15 * sx, 0.0, 1.75), 0.028, 0.0, 0.12, skin, rot=(0, math.radians(-70 * sx), 0)), "head")
    elif kind == "cape":
        cape = material("cape", hexcolor(c.get("cape", c["second"])), roughness=0.8)
        add(box((0, 0.15 * w, 1.0), (0.44 * w, 0.03, 0.95), cape, rot=(math.radians(-6), 0, 0), bevel=0.01), "chest")
    elif kind == "robe":
        add(cone((0, 0, 0.62), 0.36 * w, 0.19 * w, 0.78, second, verts=20), "hips")
        add(cone((0, 0, 0.27), 0.38 * w, 0.36 * w, 0.06, trim, verts=20), "hips")
    elif kind == "sash":
        sash = material("sash", hexcolor(c.get("sash", "#b3262e")), roughness=0.7)
        add(box((0, -0.002, 1.05), (0.39 * w, 0.235 * w, 0.07), sash, bevel=0.01), "hips")
        add(box((0.12, -0.12, 0.88), (0.08, 0.02, 0.30), sash, bevel=0.01), "hips")
    elif kind == "beads":
        bead = material("bead", hexcolor("#4a2d18"), roughness=0.4)
        for i in range(12):
            a = math.radians(i * 30)
            add(sphere((math.sin(a) * 0.19, -math.cos(a) * 0.14, 1.44 - abs(math.cos(a)) * 0.08), 0.03, bead, segments=8), "chest")
    elif kind == "chest_emblem":
        add(sphere((0, -0.13 * w, 1.38), 0.05, glow if feature.get("glow") else trim, scale=(1, 0.4, 1)), "chest")
    elif kind == "quiver":
        leather = material("leather", hexcolor("#5b3a1f"), roughness=0.8)
        add(limb((0.08, 0.16, 1.15), (-0.10, 0.17, 1.60), 0.055, 0.05, leather), "chest")
        for i in range(3):
            add(limb((-0.08 + i * 0.03, 0.17, 1.55), (-0.14 + i * 0.03, 0.18, 1.72), 0.008, 0.008, trim), "chest")
    elif kind == "wings_light":
        for sx in (1, -1):
            add(box((0.28 * sx, 0.20, 1.45), (0.36, 0.02, 0.5), glow, rot=(0, math.radians(-25 * sx), math.radians(20 * sx)),
                    bevel=0.02), "chest")


def build_weapon(weapon, spec, add, mats):
    main, second, trim, glow, dark = (mats[k] for k in ("main", "second", "trim", "glow", "dark"))
    w = mats["w"]
    kind = weapon["kind"]
    hand = weapon.get("hand", "R")
    sx = -1 if hand == "R" else 1
    hx = 0.28 * sx * w
    bone = "hand." + hand
    steel = material("steel", hexcolor(weapon.get("metal", "#c9ced8")), metallic=1.0, roughness=0.25)
    wood = material("wood", hexcolor(weapon.get("wood", "#5b3a1f")), roughness=0.8)
    if kind == "hammer":
        add(limb((hx, 0, 0.78), (hx, 0, 1.30), 0.02, 0.02, wood), bone)
        add(box((hx, 0, 1.30), (0.12, 0.26, 0.15), steel, bevel=0.02), bone)
        add(box((hx, 0, 1.30), (0.125, 0.10, 0.155), trim, bevel=0.01), bone)
    elif kind == "shield":
        shield = box((hx + 0.07 * sx, -0.05, 1.0), (0.05, 0.42, 0.55), main, bevel=0.04)
        add(shield, bone)
        add(box((hx + 0.096 * sx, -0.05, 1.0), (0.02, 0.36, 0.48), second, bevel=0.02), bone)
        add(sphere((hx + 0.11 * sx, -0.05, 1.03), 0.07, trim, scale=(0.4, 1, 1)), bone)
    elif kind == "dagger":
        blade = glow if weapon.get("glow") else steel
        add(box((hx, -0.02, 0.88), (0.03, 0.05, 0.08), dark), bone)
        add(cone((hx, -0.12, 0.88), 0.03, 0.0, 0.28, blade, rot=(math.radians(90), 0, 0), verts=4, scale=(0.4, 1, 1)), bone)
    elif kind == "staff":
        add(limb((hx, 0, 0.35), (hx, 0, 1.75), 0.022, 0.022, wood if not weapon.get("dark") else dark), bone)
        add(sphere((hx, 0, 1.82), 0.08, glow), bone)
        add(torus((hx, 0, 1.82), 0.10, 0.012, trim, rot=(math.radians(90), 0, 0)), bone)
    elif kind == "spear":
        add(limb((hx, 0, 0.30), (hx, 0, 1.85), 0.018, 0.018, trim), bone)
        add(cone((hx, 0, 1.98), 0.05, 0.0, 0.26, glow, verts=4, scale=(1, 0.35, 1)), bone)
    elif kind == "fist_glow":
        add(sphere((hx, 0, 0.90), 0.075, glow, segments=12), bone)
    elif kind == "bow":
        bow_mat = material("bow", hexcolor(weapon.get("wood", "#6b4a23")), roughness=0.6)
        for i in range(8):
            t0, t1 = -1 + i / 4.0, -1 + (i + 1) / 4.0
            p0 = (hx, -0.15 - 0.12 * (1 - t0 * t0), 0.90 + 0.55 * t0)
            p1 = (hx, -0.15 - 0.12 * (1 - t1 * t1), 0.90 + 0.55 * t1)
            add(limb(p0, p1, 0.016, 0.016, bow_mat, verts=8), bone)
        add(limb((hx, -0.15, 0.35), (hx, -0.15, 1.45), 0.003, 0.003, trim, verts=6), bone)
        if weapon.get("glow"):
            add(limb((hx, -0.15, 0.9), (hx, -0.75, 0.9), 0.008, 0.004, glow, verts=6), bone)


# ---------------------------------------------------------------- animation

def key_pose(arm, frame, pose):
    for pb in arm.pose.bones:
        rot = pose.get(pb.name, (0, 0, 0))
        pb.rotation_euler = Euler([math.radians(a) for a in rot], "XYZ")
        pb.keyframe_insert("rotation_euler", frame=frame)
    root = arm.pose.bones["hips"]
    root.location = Vector(pose.get("_loc", (0, 0, 0)))
    root.keyframe_insert("location", frame=frame)


def make_action(arm, name, keys, loop=False):
    arm.animation_data_create()
    action = bpy.data.actions.new(name)
    arm.animation_data.action = action
    for frame, pose in keys:
        key_pose(arm, frame, pose)
    if loop:
        action.use_cyclic = True
    track = arm.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, int(keys[0][0]), action)
    arm.animation_data.action = None
    return action


# Angles are degrees on each bone's local axes (bones point along +Y of the bone).
REST = {"upper_arm.L": (0, 0, -8), "upper_arm.R": (0, 0, 8), "forearm.L": (12, 0, 0), "forearm.R": (12, 0, 0)}


def pose(**changes):
    p = dict(REST)
    for k, v in changes.items():
        p[k.replace("__", ".")] = v
    return p


def animations(arm, style):
    breathe = pose(chest=(3, 0, 0), upper_arm__L=(0, 0, -10), upper_arm__R=(0, 0, 10))
    make_action(arm, "Idle", [(1, pose()), (30, breathe), (60, pose())], loop=True)

    if style == "swing":  # hammer / sword, right arm overhead then down
        attack = [(1, pose()),
                  (8, pose(chest=(0, 25, 0), upper_arm__R=(-150, 0, 20), forearm__R=(30, 0, 0), spine=(-8, 0, 0))),
                  (14, pose(chest=(12, -25, 0), upper_arm__R=(-40, 0, 5), forearm__R=(5, 0, 0), spine=(15, 0, 0),
                            _loc=(0, -0.08, 0))),
                  (24, pose())]
    elif style == "punch":
        attack = [(1, pose()),
                  (6, pose(chest=(0, 30, 0), upper_arm__R=(-20, 0, 40), forearm__R=(110, 0, 0))),
                  (11, pose(chest=(8, -30, 0), upper_arm__R=(-90, 0, 0), forearm__R=(0, 0, 0), _loc=(0, -0.12, 0))),
                  (16, pose(chest=(8, 30, 0), upper_arm__L=(-90, 0, 0), forearm__L=(0, 0, 0), _loc=(0, -0.12, 0))),
                  (24, pose())]
    elif style == "stab":
        attack = [(1, pose()),
                  (5, pose(spine=(-10, 0, 0), upper_arm__R=(-30, 0, 30), upper_arm__L=(-30, 0, -30), forearm__R=(90, 0, 0),
                           forearm__L=(90, 0, 0), _loc=(0, 0.05, -0.08))),
                  (10, pose(spine=(25, 0, 0), upper_arm__R=(-95, 0, 10), upper_arm__L=(-95, 0, -10), _loc=(0, -0.25, -0.1))),
                  (20, pose())]
    elif style == "cast":
        attack = [(1, pose()),
                  (10, pose(chest=(-10, 0, 0), upper_arm__R=(-165, 0, 0), upper_arm__L=(-60, 0, -40), head=(-15, 0, 0))),
                  (16, pose(chest=(10, 0, 0), upper_arm__R=(-95, 0, 0), upper_arm__L=(-95, 0, 0), _loc=(0, -0.05, 0))),
                  (28, pose())]
    elif style == "shoot":
        attack = [(1, pose()),
                  (8, pose(chest=(0, 60, 0), upper_arm__L=(-90, 0, 0), forearm__L=(0, 0, 0), upper_arm__R=(-90, 0, 60),
                           forearm__R=(140, 0, 0))),
                  (14, pose(chest=(0, 60, 0), upper_arm__L=(-90, 0, 0), forearm__L=(0, 0, 0), upper_arm__R=(-80, 0, 20),
                            forearm__R=(20, 0, 0))),
                  (24, pose())]
    else:
        attack = [(1, pose()), (10, pose(upper_arm__R=(-90, 0, 0))), (20, pose())]
    make_action(arm, "Attack", attack)

    make_action(arm, "Hit", [(1, pose()),
                             (4, pose(spine=(-18, 0, 0), chest=(-10, 8, 0), head=(-15, 0, 0), upper_arm__L=(-30, 0, -40),
                                      upper_arm__R=(-30, 0, 40), _loc=(0, 0.08, 0))),
                             (14, pose())])
    make_action(arm, "Death", [(1, pose()),
                               (8, pose(spine=(-20, 0, 0), head=(-20, 0, 0), thigh__L=(-20, 0, 0), thigh__R=(-20, 0, 0),
                                        shin__L=(60, 0, 0), shin__R=(60, 0, 0), _loc=(0, 0.05, -0.2))),
                               (20, pose(spine=(-35, 0, 0), chest=(-20, 0, 0), head=(-20, 0, 0), upper_arm__L=(0, 0, -70),
                                         upper_arm__R=(0, 0, 70), thigh__L=(-90, 0, 0), thigh__R=(-90, 0, 0), shin__L=(90, 0, 0),
                                         shin__R=(90, 0, 0), _loc=(0, 0.35, -0.75)))])


def export(arm, path):
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    for child in arm.children_recursive:
        child.select_set(True)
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
        arm = build_hero(spec)
        animations(arm, spec.get("attack", "swing"))
        path = os.path.join(out_dir, spec["id"].replace(":", "_") + ".glb")
        export(arm, path)
        print("built", spec["id"], os.path.getsize(path), "bytes")


if __name__ == "__main__":
    main()
