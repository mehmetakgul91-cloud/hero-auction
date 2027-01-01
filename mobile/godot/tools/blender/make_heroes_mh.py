"""Hero models on the MakeHuman (MPFB, CC0) human body.

Real anatomy (face, ears, fingers, eyes with iris and lashes) comes from the
MakeHuman base mesh and its game-engine skeleton; clothing and armour are cut
from the body so they bend with it; weapons and props are modelled here.

Needs Blender (or the bpy module) with the MPFB extension enabled:
    python make_heroes_mh.py hero_specs_mh.json ../../assets/heroes [hero-id ...]
Animation names: Idle, Attack, Hit, Death (same as other hero files).
"""
import json
import math
import os
import sys

import bpy  # noqa: I001  (bpy first: it makes addon_utils importable)
import addon_utils
import bmesh
from mathutils import Matrix, Quaternion, Vector

MPFB = "bl_ext.user_default.mpfb"


def enable_mpfb():
    addon_utils.enable(MPFB, default_set=True)
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService
    return HumanService, TargetService


# ---------------------------------------------------------------- materials

_mats = {}


def lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def mat(name, hexv, metallic=0.0, rough=0.6, emit=None, strength=3.0):
    key = (name, hexv, metallic, rough, emit)
    if key in _mats:
        return _mats[key]
    h = hexv.lstrip("#")
    rgb = [lin(int(h[i:i + 2], 16)) for i in (0, 2, 4)]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    if emit:
        e = emit.lstrip("#")
        b.inputs["Emission Color"].default_value = (*[lin(int(e[i:i + 2], 16)) for i in (0, 2, 4)], 1)
        b.inputs["Emission Strength"].default_value = strength
    _mats[key] = m
    return m


def slot(obj, m):
    names = [s.material.name if s.material else "" for s in obj.material_slots]
    if m.name in names:
        return names.index(m.name)
    obj.data.materials.append(m)
    return len(obj.data.materials) - 1


# ---------------------------------------------------------------- primitives

def active():
    return bpy.context.view_layer.objects.active


def finish(o, m, smooth=True):
    o.data.materials.clear()
    o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def sphere(loc, r, m, scale=(1, 1, 1), seg=24, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(8, seg // 2), radius=r, location=loc, rotation=rot)
    o = active()
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    return finish(o, m)


def cyl(a, b, r1, r2, m, verts=16):
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=d.length, location=(a + b) / 2)
    o = active()
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    bpy.ops.object.transform_apply(rotation=True)
    return finish(o, m)


def box(loc, size, m, rot=(0, 0, 0), bevel=0.008, segs=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = active()
    o.scale = size
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    finish(o, m)
    if bevel:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = segs
    return o


def torus(loc, R, r, m, rot=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot, major_segments=36,
                                     minor_segments=10)
    o = active()
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    return finish(o, m)


def blade(loc, length, width, thick, m, direction=(0, 0, 1)):
    """Double-edged blade with a point, built along +Z then aimed."""
    me = bpy.data.meshes.new("blade")
    bm = bmesh.new()
    pts = [(0, -width / 2, 0), (0, width / 2, 0), (0, width / 2, length * 0.85), (0, 0, length), (0, -width / 2, length * 0.85)]
    front = [bm.verts.new((thick / 2, y, z)) for _, y, z in pts]
    back = [bm.verts.new((-thick / 2, y, z)) for _, y, z in pts]
    ridge_f = bm.verts.new((thick, 0, 0))
    ridge_t = bm.verts.new((thick, 0, length * 0.85))
    ridge_fb = bm.verts.new((-thick, 0, 0))
    ridge_tb = bm.verts.new((-thick, 0, length * 0.85))
    bm.faces.new([front[0], ridge_f, ridge_t, front[4]])
    bm.faces.new([ridge_f, front[1], front[2], ridge_t])
    bm.faces.new([front[4], ridge_t, front[3]])
    bm.faces.new([ridge_t, front[2], front[3]])
    bm.faces.new([back[4], ridge_tb, ridge_fb, back[0]])
    bm.faces.new([ridge_tb, back[2], back[1], ridge_fb])
    bm.faces.new([back[3], ridge_tb, back[4]])
    bm.faces.new([back[3], back[2], ridge_tb])
    bm.faces.new([front[1], back[1], back[2], front[2]])
    bm.faces.new([front[2], back[2], back[3], front[3]])
    bm.faces.new([front[0], front[4], back[4], back[0]])
    bm.faces.new([front[4], front[3], back[3], back[4]])
    bm.faces.new([front[0], back[0], ridge_fb, ridge_f])
    bm.faces.new([ridge_f, ridge_fb, back[1], front[1]])
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("blade", me)
    bpy.context.scene.collection.objects.link(o)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(direction).normalized())
    o.location = loc
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True)
    o.data.materials.append(m)
    return o


def apply_mods(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    for mod in list(o.modifiers):
        if mod.type != "ARMATURE":
            bpy.ops.object.modifier_apply(modifier=mod.name)


def attach(o, rig, bone):
    apply_mods(o)
    world = o.matrix_world.copy()
    o.parent = rig
    o.parent_type = "BONE"
    o.parent_bone = bone
    o.matrix_world = world


# ---------------------------------------------------------------- body

DROP_GROUPS = ["JointCubes", "helper-genital", "helper-skirt", "helper-tights", "helper-tongue", "helper-upper-teeth",
               "helper-lower-teeth"]


def group_verts(obj, name, min_w=0.5):
    if name not in obj.vertex_groups:
        return set()
    gi = obj.vertex_groups[name].index
    return {v.index for v in obj.data.vertices if any(g.group == gi and g.weight >= min_w for g in v.groups)}


def build_human(spec, HumanService, TargetService):
    macro = TargetService.get_default_macro_info_dict()
    for k in ("gender", "age", "muscle", "weight", "proportions", "height", "cupsize", "firmness"):
        if k in spec.get("body", {}):
            macro[k] = spec["body"][k]
    macro["race"] = spec.get("race", {"asian": 0.2, "caucasian": 0.6, "african": 0.2})
    human = HumanService.create_human(mask_helpers=False, detailed_helpers=True, extra_vertex_groups=True,
                                      feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
    rig = HumanService.add_builtin_rig(human, "game_engine", import_weights=True)
    bpy.ops.object.select_all(action="DESELECT")
    human.select_set(True)
    bpy.context.view_layer.objects.active = human
    if human.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    for mod in list(human.modifiers):
        if mod.type == "MASK":
            human.modifiers.remove(mod)
    keep_hair = spec.get("hair_cap", False)
    drop = set()
    for g in DROP_GROUPS + ([] if keep_hair else ["helper-hair"]):
        drop |= group_verts(human, g, 0.01)
    bm = bmesh.new()
    bm.from_mesh(human.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in drop], context="VERTS")
    bm.to_mesh(human.data)
    bm.free()
    return human, rig


def paint_body(human, spec):
    c = spec["colors"]
    skin = mat("skin", spec.get("skin", "#e0ab88"), rough=0.5)
    lips = mat("lips", spec.get("lips", "#b0676a"), rough=0.4)
    nails = mat("nails", "#e9c6b8", rough=0.3)
    white = mat("eyewhite", "#f3f0ea", rough=0.15)
    iris = mat("iris", c.get("eyes", "#4a6fa8"), rough=0.15, emit=c.get("eyes") if spec.get("glow_eyes") else None, strength=4)
    pupil = mat("pupil", "#0a0a0d", rough=0.1)
    lash = mat("lash", "#141012", rough=0.8)
    hair = mat("hair", c.get("hair", "#3a2a1c"), rough=0.7)
    human.data.materials.clear()
    idx = {n: slot(human, m) for n, m in
           (("skin", skin), ("lips", lips), ("nails", nails), ("white", white), ("iris", iris), ("pupil", pupil),
            ("lash", lash), ("hair", hair))}
    groups = {g: group_verts(human, g) for g in ["lips", "fingernails", "toenails", "helper-l-eye", "helper-r-eye",
                                                 "helper-l-eyelashes-1", "helper-l-eyelashes-2", "helper-r-eyelashes-1",
                                                 "helper-r-eyelashes-2", "helper-hair"]}
    eye_center = {}
    for side in ("l", "r"):
        vs = [human.data.vertices[i].co for i in groups["helper-%s-eye" % side]]
        eye_center[side] = sum(vs, Vector()) / max(1, len(vs))
    for p in human.data.polygons:
        vset = set(p.vertices)
        p.use_smooth = True
        p.material_index = idx["skin"]
        if vset <= groups["lips"]:
            p.material_index = idx["lips"]
        elif vset <= groups["fingernails"] or vset <= groups["toenails"]:
            p.material_index = idx["nails"]
        elif any(vset <= groups["helper-%s-eyelashes-%d" % (s, n)] for s in "lr" for n in (1, 2)):
            p.material_index = idx["lash"]
        elif vset <= groups["helper-hair"]:
            p.material_index = idx["hair"]
        else:
            for side in ("l", "r"):
                if vset <= groups["helper-%s-eye" % side]:
                    d = (p.center - eye_center[side]).normalized()
                    angle = math.degrees(d.angle(Vector((0, -1, 0))))
                    p.material_index = idx["pupil"] if angle < 13 else (idx["iris"] if angle < 30 else idx["white"])
    if spec.get("hair_cap", False) and groups["helper-hair"]:
        # Lift the hair cap a little so it reads as hair volume, not paint.
        for i in groups["helper-hair"]:
            v = human.data.vertices[i]
            v.co += v.normal * 0.004
    return eye_center


def decimate(obj, ratio):
    if ratio >= 0.999:
        return
    mod = obj.modifiers.new("dec", "DECIMATE")
    mod.ratio = ratio
    mod.use_collapse_triangulate = False
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_move_to_index(modifier="dec", index=0)
    bpy.ops.object.modifier_apply(modifier="dec")


COVER = []


def shell(human, body_verts, name, m, keep, offset=0.01, cover=True):
    """Clothing cut from the body region so it deforms with the same weights."""
    if cover:
        COVER.append(keep)
    dup = human.copy()
    dup.data = human.data.copy()
    dup.name = name
    bpy.context.scene.collection.objects.link(dup)
    bm = bmesh.new()
    bm.from_mesh(dup.data)
    bm.verts.ensure_lookup_table()
    gone = [v for v in bm.verts if v.index not in body_verts or not keep(v.co)]
    bmesh.ops.delete(bm, geom=gone, context="VERTS")
    # Drop one-face slivers and even out the cut edge so it reads as a hem, not a saw blade.
    loose = [f for f in bm.faces if sum(1 for e in f.edges if e.is_boundary) >= 2]
    bmesh.ops.delete(bm, geom=loose, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    for _ in range(6 if len(bm.verts) > 200 else 0):
        edge_verts = [v for v in bm.verts if v.is_boundary]
        bmesh.ops.smooth_vert(bm, verts=edge_verts, factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * offset
    bm.to_mesh(dup.data)
    bm.free()
    dup.data.materials.clear()
    dup.data.materials.append(m)
    for p in dup.data.polygons:
        p.material_index = 0
        p.use_smooth = True
    sol = dup.modifiers.new("solid", "SOLIDIFY")
    sol.thickness = 0.006
    sol.offset = -1
    print("shell", name, len(dup.data.vertices))
    return dup


def B(rig, name):
    return rig.data.bones[name]


def head_of(rig, name):
    return Vector(B(rig, name).head_local)


def tail_of(rig, name):
    return Vector(B(rig, name).tail_local)


# ---------------------------------------------------------------- outfit

def outfit(spec, human, rig, body_verts):
    c = spec["colors"]
    kind = spec.get("outfit", "tunic")
    main = mat("main", c["main"], metallic=spec.get("metal", 0.2), rough=0.3)
    second = mat("second", c["second"], rough=0.75)
    trim = mat("trim", c.get("trim", "#d9b24a"), metallic=0.95, rough=0.22)
    dark = mat("dark", c.get("dark", "#22232b"), metallic=0.2, rough=0.5)
    leather = mat("leather", c.get("leather", "#5a3d27"), rough=0.6)
    trousers = mat("trousers", c.get("trousers", c.get("dark", "#2a2a33")), rough=0.8)
    boots = mat("boots", c.get("boots", "#3a2a1e"), rough=0.5, metallic=0.1)
    gloves = mat("gloves", c.get("gloves", c.get("dark", "#2a2420")), rough=0.55, metallic=0.5 if kind == "plate" else 0)

    neck_z = head_of(rig, "neck_01").z
    pelvis_z = head_of(rig, "pelvis").z
    knee_z = head_of(rig, "calf_l").z
    ankle_z = head_of(rig, "foot_l").z
    shoulder_x = head_of(rig, "upperarm_l").x
    elbow = head_of(rig, "lowerarm_l")
    wrist = head_of(rig, "hand_l")
    chest_top = neck_z - 0.02
    shells = []
    parts = []

    def arm_t(p):  # 0 at shoulder .. 1 at wrist along the arm (A pose)
        x = abs(p.x)
        return (x - shoulder_x) / max(0.01, (abs(wrist.x) - shoulder_x))

    is_arm = lambda p: abs(p.x) > shoulder_x - 0.02 and p.z > wrist.z - 0.12 and p.z < chest_top
    is_torso = lambda p: abs(p.x) < shoulder_x + 0.01 and pelvis_z - 0.1 < p.z < chest_top
    is_hand = lambda p: is_arm(p) and (arm_t(p) > 1.0 or p.z < wrist.z + 0.01)
    shells.append(shell(human, body_verts, "trousers", trousers, lambda p: ankle_z + 0.08 < p.z < pelvis_z + 0.06 and not is_arm(p), 0.006))
    shells.append(shell(human, body_verts, "boots", boots, lambda p: p.z < knee_z - 0.1 and not is_arm(p), 0.02))
    for side in ("l", "r"):
        f = head_of(rig, "foot_" + side)
        toe = head_of(rig, "ball_" + side)
        parts.append((box((f.x + (toe.x - f.x) * 0.5, (f.y + toe.y) / 2 - 0.02, 0.012), (0.11, 0.3, 0.025), mat("sole", "#1e1612", rough=0.8), bevel=0.01), "foot_" + side))
        parts.append((sphere((toe.x, toe.y - 0.035, 0.045), 0.055, boots, scale=(0.95, 1.35, 0.7)), "ball_" + side))
        parts.append((torus((f.x - (toe.x - f.x) * 0.2, f.y + 0.01, knee_z - 0.12), 0.068, 0.016, boots if kind != "plate" else trim), "calf_" + side))
    if spec.get("gloves", True):
        shells.append(shell(human, body_verts, "gloves", gloves, lambda p: is_arm(p) and arm_t(p) > 0.82, 0.005))
    hair_style = spec.get("hair", "short")
    if hair_style != "none":
        scalp = group_verts(human, "scalp", 0.3)
        hair_m = mat("hair", c.get("hair", "#3a2a1c"), rough=0.7)
        shells.append(hair_shell(human, scalp, hair_m))
    eyes = {}
    for side in ("l", "r"):
        vs = [human.data.vertices[i].co for i in group_verts(human, "helper-%s-eye" % side)]
        eyes[side] = sum(vs, Vector()) / max(1, len(vs))
    brow_m = mat("brow", c.get("brows", c.get("hair", "#3a2a1c")), rough=0.8)

    def is_brow(p, eyes=eyes):
        for e in eyes.values():
            dx = p.x - e.x
            lift = 0.016 + 0.006 * (1 - min(1, abs(dx) / 0.03))
            if abs(p.x) > 0.013 and abs(dx) < 0.032 and e.z + lift - 0.008 < p.z < e.z + lift + 0.009 and p.y < e.y + 0.012:
                return True
        return False
    shells.append(shell(human, body_verts, "brows", brow_m, is_brow, 0.004, cover=False))
    if spec.get("beard"):
        lip = [human.data.vertices[i].co for i in group_verts(human, "lips")]
        lc = sum(lip, Vector()) / max(1, len(lip))
        beard_m = mat("beard", c.get("beard", c.get("hair", "#3a2a1c")), rough=0.8)
        depth = 0.13 if spec.get("beard") == "long" else 0.085

        def is_beard(p, lc=lc, depth=depth):
            mouth = abs(p.x) < 0.027 and lc.z - 0.011 < p.z < lc.z + 0.009
            front = p.y < lc.y + 0.085
            return front and lc.z - depth < p.z < lc.z + 0.024 and abs(p.x) < 0.078 and not mouth
        beard_shell = shell(human, body_verts, "beard", beard_m, is_beard, 0.009, cover=False)
        shells.append(beard_shell)
    if kind == "plate":
        shells.append(shell(human, body_verts, "gambeson", second, is_torso, 0.01))
        shells.append(shell(human, body_verts, "cuirass", main, lambda p: is_torso(p) and p.z > pelvis_z + 0.12, 0.03))
        shells.append(shell(human, body_verts, "faulds", main, lambda p: is_torso(p) and pelvis_z - 0.05 < p.z < pelvis_z + 0.1, 0.034))
        shells.append(shell(human, body_verts, "arming", second, lambda p: is_arm(p) and arm_t(p) < 0.9, 0.009))
        shells.append(shell(human, body_verts, "rerebrace", main, lambda p: is_arm(p) and arm_t(p) < 0.52, 0.022))
        shells.append(shell(human, body_verts, "vambrace", main, lambda p: is_arm(p) and 0.58 < arm_t(p) < 0.86, 0.02))
        shells.append(shell(human, body_verts, "cuisses", main, lambda p: knee_z + 0.05 < p.z < pelvis_z - 0.06 and not is_arm(p), 0.018))
        shells.append(shell(human, body_verts, "greaves", main, lambda p: ankle_z + 0.06 < p.z < knee_z - 0.03 and not is_arm(p), 0.022))
        tab = mat("tabard", c.get("tabard", c["second"]), rough=0.8)
        front_y = -0.13
        parts.append((box((0, front_y, pelvis_z - 0.14), (0.24, 0.018, 0.42), tab, bevel=0.01), "pelvis"))
        parts.append((box((0, front_y - 0.006, pelvis_z - 0.14), (0.25, 0.012, 0.43), trim, bevel=0.004), "pelvis"))
        parts.append((box((0, front_y - 0.012, pelvis_z - 0.14), (0.22, 0.012, 0.4), tab, bevel=0.004), "pelvis"))
        for sx, side in ((1, "l"), (-1, "r")):
            ua = head_of(rig, "upperarm_" + side)
            for k in range(3):
                parts.append((sphere((ua.x + 0.02 * sx, ua.y, ua.z + 0.03 - k * 0.045), 0.12 - k * 0.012,
                                     main if k % 2 == 0 else trim, scale=(1.05, 1.0, 0.55), seg=28), "upperarm_" + side))
        parts.append((torus((0, head_of(rig, "neck_01").y, neck_z + 0.01), 0.085, 0.024, trim), "spine_03"))
        parts.append((sphere((0, -0.145, neck_z - 0.2), 0.055, trim, scale=(1, 0.35, 1.15)), "spine_03"))
    elif kind in ("robe", "gown"):
        shells.append(shell(human, body_verts, "top", main, is_torso, 0.014))
        shells.append(shell(human, body_verts, "sleeves", second, lambda p: is_arm(p) and arm_t(p) < 0.85, 0.013))
        parts.append((skirt(pelvis_z + 0.03, ankle_z + 0.02, second, spec.get("skirt_width", 0.36)), "pelvis"))
        parts.append((torus((0, 0, ankle_z + 0.05), spec.get("skirt_width", 0.36) + 0.005, 0.012, trim, scale=(1, 0.85, 1)), "pelvis"))
        parts.append((torus((0, 0.005, pelvis_z + 0.03), 0.15, 0.02, trim, scale=(1.05, 0.8, 1)), "pelvis"))
        if spec.get("pauldrons"):
            pm = mat("pauldron", c.get("pauldron", c["main"]), metallic=0.8, rough=0.3)
            for sx, side in ((1, "l"), (-1, "r")):
                ua = head_of(rig, "upperarm_" + side)
                parts.append((sphere((ua.x + 0.02 * sx, ua.y, ua.z + 0.02), 0.1, pm, scale=(1.1, 1.0, 0.6)), "upperarm_" + side))
                parts.append((torus((ua.x + 0.02 * sx, ua.y, ua.z), 0.095, 0.012, trim), "upperarm_" + side))
    else:  # tunic / leather / monk
        shells.append(shell(human, body_verts, "tunic", main, lambda p: is_torso(p) or (abs(p.x) < 0.2 and pelvis_z - 0.18 < p.z < pelvis_z), 0.012))
        if kind != "monk":
            shells.append(shell(human, body_verts, "sleeves", second, lambda p: is_arm(p) and arm_t(p) < 0.55, 0.011))
        else:
            shells.append(shell(human, body_verts, "robe", second,
                                lambda p: (is_torso(p) and abs(p.x) > 0.05) or (is_arm(p) and arm_t(p) < 0.4), 0.02))
        shells.append(shell(human, body_verts, "bracers", leather, lambda p: is_arm(p) and 0.62 < arm_t(p) < 0.85, 0.014))
        if kind == "leather":
            for k in range(4):
                parts.append((box((0, -0.12, pelvis_z + 0.1 + k * 0.08), (0.24, 0.01, 0.014), leather, bevel=0.003),
                              "spine_02" if k > 1 else "spine_01"))
    # Belt and buckle
    parts.append((torus((0, 0.005, pelvis_z + 0.04), 0.16, 0.02, leather, scale=(1.0, 0.78, 1)), "pelvis"))
    parts.append((box((0, -0.125, pelvis_z + 0.04), (0.06, 0.02, 0.05), trim, bevel=0.006), "pelvis"))
    return shells, parts


def hair_shell(human, scalp, m):
    dup = human.copy()
    dup.data = human.data.copy()
    dup.name = "hair"
    bpy.context.scene.collection.objects.link(dup)
    bm = bmesh.new()
    bm.from_mesh(dup.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index not in scalp], context="VERTS")
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * 0.014
    bm.to_mesh(dup.data)
    bm.free()
    dup.data.materials.clear()
    dup.data.materials.append(m)
    for p in dup.data.polygons:
        p.material_index = 0
        p.use_smooth = True
    sol = dup.modifiers.new("solid", "SOLIDIFY")
    sol.thickness = 0.01
    return dup


def hide_covered_skin(human, body_verts):
    """Remove skin fully inside clothing (with a one-vertex margin) to stop poke-through."""
    bm = bmesh.new()
    bm.from_mesh(human.data)
    bm.verts.ensure_lookup_table()
    inside = {v.index for v in bm.verts if v.index in body_verts and any(k(v.co) for k in COVER)}
    inner = {v.index for v in bm.verts if v.index in inside and all(n.index in inside for e in v.link_edges for n in e.verts)}
    gone = [v for v in bm.verts if v.index in inner and all(n.index in inner for e in v.link_edges for n in e.verts)]
    bmesh.ops.delete(bm, geom=gone, context="VERTS")
    bm.to_mesh(human.data)
    bm.free()


def skirt(top_z, bottom_z, m, width):
    me = bpy.data.meshes.new("skirt")
    bm = bmesh.new()
    segs = 36
    rows = []
    for t in (0.0, 0.33, 0.66, 1.0):
        z = top_z + (bottom_z - top_z) * t
        r = 0.17 + (width - 0.17) * (t ** 0.8)
        rows.append([bm.verts.new((math.cos(a) * r, math.sin(a) * r * 0.82 + 0.01, z))
                     for a in [2 * math.pi * i / segs for i in range(segs)]])
    for r in range(len(rows) - 1):
        for i in range(segs):
            bm.faces.new((rows[r][i], rows[r][(i + 1) % segs], rows[r + 1][(i + 1) % segs], rows[r + 1][i]))
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("skirt", me)
    bpy.context.scene.collection.objects.link(o)
    finish(o, m)
    sub = o.modifiers.new("sub", "SUBSURF")
    sub.levels = 1
    o.modifiers.new("solid", "SOLIDIFY").thickness = 0.01
    return o


# ---------------------------------------------------------------- head props

def head_props(spec, rig, eye_center):
    c = spec["colors"]
    parts = []
    hz = head_of(rig, "head")
    top = tail_of(rig, "head")
    el, er = eye_center["l"], eye_center["r"]
    hair = mat("hair", c.get("hair", "#3a2a1c"), rough=0.7)
    style = spec.get("hair", "short")
    center = Vector((0, (el.y + 0.1), (el.z + top.z) / 2))
    if style in ("long", "bun", "wild"):
        parts.append((sphere((0, center.y + 0.01, center.z + 0.03), 0.105, hair, scale=(0.95, 1.05, 0.95), seg=28), "head"))
    if style == "long":
        for sx in (-0.07, -0.035, 0, 0.035, 0.07):
            parts.append((cyl((sx, center.y + 0.06, center.z + 0.02), (sx * 1.7, center.y + 0.09, center.z - 0.38 + abs(sx)),
                              0.04, 0.016, hair, verts=12), "head"))
        for sx in (1, -1):
            parts.append((cyl((0.085 * sx, center.y - 0.02, center.z), (0.11 * sx, center.y - 0.03, center.z - 0.26),
                              0.028, 0.01, hair, verts=10), "head"))
    elif style == "bun":
        parts.append((sphere((0, center.y + 0.05, top.z + 0.01), 0.05, hair), "head"))
        parts.append((torus((0, center.y + 0.045, top.z - 0.01), 0.028, 0.009, mat("band", "#b3262e")), "head"))
    for item in spec.get("head", []):
        k = item if isinstance(item, str) else item["kind"]
        trim = mat("trim", c.get("trim", "#d9b24a"), metallic=0.95, rough=0.22)
        if k == "helmet":
            steel = mat("main", c["main"], metallic=spec.get("metal", 0.2), rough=0.3)
            parts.append((sphere((0, center.y + 0.005, center.z + 0.025), 0.118, steel, scale=(0.95, 1.08, 1.02), seg=32), "head"))
            parts.append((box((0, el.y - 0.025, el.z - 0.03), (0.15, 0.03, 0.09), steel, bevel=0.02), "head"))
            parts.append((box((0, el.y - 0.03, el.z + 0.002), (0.13, 0.025, 0.016), mat("dark", c.get("dark", "#22232b")), bevel=0.004), "head"))
            parts.append((torus((0, center.y, center.z + 0.02), 0.116, 0.009, trim, scale=(0.95, 1.08, 1)), "head"))
            parts.append((cyl((0, center.y, top.z + 0.02), (0, center.y + 0.05, top.z + 0.15), 0.018, 0.003, trim), "head"))
        elif k == "crown":
            parts.append((torus((0, center.y, top.z - 0.025), 0.095, 0.011, trim), "head"))
            for i in range(7):
                a = math.radians(-90 + 30 * i)
                parts.append((cyl((math.sin(a) * 0.095, center.y - math.cos(a) * 0.095, top.z - 0.02),
                                  (math.sin(a) * 0.1, center.y - math.cos(a) * 0.1, top.z + 0.03 + (0.02 if i == 3 else 0)),
                                  0.011, 0.002, trim, verts=8), "head"))
            g = c.get("glow", "#8fd3ff")
            parts.append((sphere((0, center.y - 0.1, top.z - 0.02), 0.012, mat("gem", g, emit=g, strength=4)), "head"))
        elif k == "spiked_crown":
            d = mat("dark", c.get("dark", "#22232b"), metallic=0.2, rough=0.5)
            parts.append((torus((0, center.y, top.z - 0.02), 0.1, 0.016, d), "head"))
            for i in range(9):
                a = math.radians(-120 + 30 * i)
                parts.append((cyl((math.sin(a) * 0.1, center.y - math.cos(a) * 0.1, top.z - 0.015),
                                  (math.sin(a) * 0.125, center.y - math.cos(a) * 0.125, top.z + 0.13 - abs(i - 4) * 0.02),
                                  0.016, 0.002, d, verts=8), "head"))
        elif k == "hood":
            hood = mat("hood", c.get("hood", c["second"]), rough=0.85)
            parts.append((sphere((0, center.y + 0.015, center.z + 0.01), 0.128, hood, scale=(1.0, 1.1, 1.15), seg=28), "head"))
            parts.append((cyl((0, center.y + 0.06, top.z + 0.0), (0, center.y + 0.15, top.z + 0.1), 0.07, 0.004, hood), "head"))
            parts.append((box((0, el.y - 0.02, el.z - 0.065), (0.15, 0.04, 0.08), mat("mask", c.get("mask", "#1a1a22"), rough=0.6),
                              bevel=0.02), "head"))
        elif k == "leaf_crown":
            leaf = mat("leaf", "#6aa443", rough=0.6)
            parts.append((torus((0, center.y, top.z - 0.035), 0.1, 0.007, mat("vine", "#4b6a2c")), "head"))
            for i in range(10):
                a = math.radians(-120 + 26 * i)
                parts.append((sphere((math.sin(a) * 0.102, center.y - math.cos(a) * 0.102, top.z - 0.03), 0.024, leaf,
                                     scale=(0.9, 0.35, 1.6), seg=10, rot=(0, 0, a)), "head"))
        elif k == "elf_ears":
            skin = mat("skin", spec.get("skin", "#e0ab88"), rough=0.5)
            for sx in (1, -1):
                parts.append((cyl((0.072 * sx, el.y + 0.09, el.z + 0.0), (0.13 * sx, el.y + 0.12, el.z + 0.07), 0.018, 0.003,
                                  skin, verts=10), "head"))
    return parts


# ---------------------------------------------------------------- body props and weapons

def body_props(spec, rig):
    c = spec["colors"]
    parts = []
    trim = mat("trim", c.get("trim", "#d9b24a"), metallic=0.95, rough=0.22)
    neck = head_of(rig, "neck_01")
    pelvis = head_of(rig, "pelvis")
    for item in spec.get("props", []):
        k = item if isinstance(item, str) else item["kind"]
        if k == "cape":
            cape = mat("cape", c.get("cape", c["second"]), rough=0.85)
            me = bpy.data.meshes.new("cape")
            bm = bmesh.new()
            cols, rows = 11, 10
            grid = []
            for r in range(rows):
                t = r / (rows - 1)
                z = neck.z - 0.02 - t * (neck.z - 0.18)
                width = 0.19 + t * 0.14
                row = []
                for i in range(cols):
                    u = -1 + 2 * i / (cols - 1)
                    row.append(bm.verts.new((u * width, 0.13 + 0.06 * t + 0.03 * (1 - u * u) + 0.015 * math.sin(u * 7), z)))
                grid.append(row)
            for r in range(rows - 1):
                for i in range(cols - 1):
                    bm.faces.new((grid[r][i], grid[r][i + 1], grid[r + 1][i + 1], grid[r + 1][i]))
            bm.to_mesh(me)
            bm.free()
            o = bpy.data.objects.new("cape", me)
            bpy.context.scene.collection.objects.link(o)
            finish(o, cape)
            o.modifiers.new("sub", "SUBSURF").levels = 1
            o.modifiers.new("solid", "SOLIDIFY").thickness = 0.01
            parts.append((o, "spine_03"))
            for sx in (1, -1):
                parts.append((sphere((0.15 * sx, 0.02, neck.z - 0.03), 0.026, trim), "spine_03"))
        elif k == "beads":
            bead = mat("bead", "#5b3a1f", rough=0.35)
            for i in range(18):
                a = math.radians(i * 20)
                parts.append((sphere((math.sin(a) * 0.15, -math.cos(a) * 0.12 - 0.005, neck.z - 0.04 - (1 + math.cos(a)) * 0.07),
                                     0.02, bead, seg=10), "spine_03"))
        elif k == "sash":
            sash = mat("sash", c.get("sash", "#a8242c"), rough=0.7)
            parts.append((torus((0, 0.005, pelvis.z + 0.02), 0.165, 0.035, sash, scale=(1, 0.8, 0.8)), "pelvis"))
            parts.append((box((0.09, -0.13, pelvis.z - 0.15), (0.07, 0.015, 0.3), sash, bevel=0.01, rot=(0, math.radians(-8), 0)), "pelvis"))
        elif k == "quiver":
            q = mat("quiver", "#5b3a1f", rough=0.7)
            parts.append((cyl((0.1, 0.15, pelvis.z + 0.15), (-0.08, 0.17, neck.z + 0.05), 0.045, 0.04, q), "spine_03"))
            for i in range(4):
                parts.append((cyl((-0.06 + i * 0.02, 0.17, neck.z), (-0.1 + i * 0.02, 0.18, neck.z + 0.17), 0.005, 0.005,
                                  mat("arrow", "#c8b48a"), verts=6), "spine_03"))
                parts.append((sphere((-0.1 + i * 0.02, 0.18, neck.z + 0.18), 0.013, mat("fletch", "#e8f0d8"), scale=(0.4, 1, 1.4), seg=8),
                              "spine_03"))
    return parts


def weapons(spec, rig):
    c = spec["colors"]
    parts = []
    trim = mat("trim", c.get("trim", "#d9b24a"), metallic=0.95, rough=0.22)
    leather = mat("leather", c.get("leather", "#5a3d27"), rough=0.6)
    for item in spec.get("weapons", []):
        k = item["kind"]
        side = "r" if item.get("hand", "R") == "R" else "l"
        sx = -1 if side == "r" else 1
        bone = "hand_" + side
        h = tail_of(rig, "middle_01_" + side)  # palm centre
        steel = mat("steel", item.get("metal", "#d3d8e0"), metallic=1.0, rough=0.16)
        g = item.get("glow", c.get("glow", "#ffd166"))
        glow = mat("glow_" + k, g, emit=g, strength=5)
        if k == "sword":
            base = h + Vector((0, -0.01, 0))
            parts.append((cyl(base + Vector((0, 0, -0.08)), base + Vector((0, 0, 0.06)), 0.015, 0.015, leather, verts=12), bone))
            parts.append((sphere(base + Vector((0, 0, -0.1)), 0.024, trim), bone))
            parts.append((box(base + Vector((0, 0, 0.075)), (0.2, 0.03, 0.028), trim, bevel=0.008), bone))
            parts.append((blade(base + Vector((0, 0, 0.09)), 0.78, 0.055, 0.008, glow if item.get("glow") else steel), bone))
        elif k == "hammer":
            parts.append((cyl(h + Vector((0, 0, -0.14)), h + Vector((0, 0, 0.55)), 0.019, 0.019, mat("haft", "#4a3322", rough=0.7)), bone))
            for j in range(4):
                parts.append((torus(h + Vector((0, 0, -0.06 + j * 0.035)), 0.021, 0.006, leather), bone))
            hd = h + Vector((0, 0, 0.58))
            parts.append((box(hd, (0.13, 0.28, 0.17), steel, bevel=0.02), bone))
            parts.append((box(hd, (0.14, 0.1, 0.18), trim, bevel=0.01), bone))
            for sy in (1, -1):
                parts.append((box(hd + Vector((0, 0.15 * sy, 0)), (0.15, 0.02, 0.19), trim, bevel=0.006), bone))
        elif k == "shield":
            mainm = mat("main", c["main"], metallic=spec.get("metal", 0.2), rough=0.3)
            field = mat("field", item.get("field", c.get("tabard", "#1f3a78")), rough=0.6)
            ctr = h + Vector((0.07 * sx, -0.05, 0.1))
            parts.append((box(ctr, (0.05, 0.46, 0.6), mainm, bevel=0.06, segs=5), bone))
            parts.append((box(ctr + Vector((0.028 * sx, 0, 0)), (0.02, 0.42, 0.55), trim, bevel=0.04), bone))
            parts.append((box(ctr + Vector((0.034 * sx, 0, 0)), (0.02, 0.38, 0.51), field, bevel=0.035), bone))
            parts.append((sphere(ctr + Vector((0.05 * sx, 0, 0.04)), 0.08, trim, scale=(0.35, 1, 1.1)), bone))
        elif k == "dagger":
            parts.append((cyl(h + Vector((0, 0.02, 0)), h + Vector((0, -0.07, 0)), 0.012, 0.012, leather, verts=10), bone))
            parts.append((box(h + Vector((0, -0.075, 0)), (0.02, 0.02, 0.09), trim, bevel=0.005), bone))
            parts.append((blade(h + Vector((0, -0.08, 0)), 0.3, 0.045, 0.006, glow if item.get("glow") else steel,
                                direction=(0, -1, 0)), bone))
        elif k == "staff":
            wood = mat("haft", item.get("wood", "#2f2a26"), rough=0.6)
            parts.append((cyl(Vector((h.x, h.y, 0.25)), Vector((h.x, h.y, 1.75)), 0.02, 0.024, wood), bone))
            for j in range(3):
                parts.append((torus(Vector((h.x, h.y, 1.58 + j * 0.05)), 0.028, 0.008, trim), bone))
            for j in range(4):
                a = math.radians(j * 90)
                parts.append((cyl(Vector((h.x, h.y, 1.75)), Vector((h.x + math.cos(a) * 0.08, h.y + math.sin(a) * 0.08, 1.9)), 0.012, 0.005,
                                  trim, verts=8), bone))
            parts.append((sphere(Vector((h.x, h.y, 1.86)), 0.07, glow, seg=28), bone))
        elif k == "spear":
            parts.append((cyl(Vector((h.x, h.y, 0.25)), Vector((h.x, h.y, 1.9)), 0.016, 0.016, trim), bone))
            parts.append((blade(Vector((h.x, h.y, 1.9)), 0.32, 0.08, 0.01, glow if item.get("glow") else steel), bone))
            parts.append((torus(Vector((h.x, h.y, 1.9)), 0.03, 0.01, trim), bone))
        elif k == "fist_glow":
            parts.append((sphere(h, 0.075, glow, seg=20), bone))
        elif k == "bow":
            wood = mat("bow", item.get("wood", "#6b4a23"), rough=0.5)
            pts = []
            for i in range(15):
                t = -1 + i / 7.0
                pts.append(h + Vector((0, -0.05 - 0.15 * (1 - t * t) + 0.05 * t * t, 0.6 * t)))
            for a, b in zip(pts, pts[1:]):
                parts.append((cyl(a, b, 0.016, 0.016, wood, verts=10), bone))
            parts.append((cyl(pts[0], pts[-1], 0.0025, 0.0025, mat("string", "#e8e0c8"), verts=6), bone))
            if item.get("glow"):
                parts.append((cyl(h + Vector((0, -0.05, 0)), h + Vector((0, -0.7, 0)), 0.006, 0.004, glow, verts=6), bone))
    return parts


# ---------------------------------------------------------------- animation (game-engine skeleton)

def rot_world(pb, axis, degrees):
    """Local quaternion that turns the bone about an armature-space axis."""
    rest = pb.bone.matrix_local.to_3x3()
    q = Quaternion(Vector(axis), math.radians(degrees))
    return (rest.inverted() @ q.to_matrix() @ rest).to_quaternion()


def key(rig, frame, pose):
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
        q = Quaternion()
        for axis, deg in pose.get(pb.name, []):
            q = rot_world(pb, axis, deg) @ q
        pb.rotation_quaternion = q
        pb.keyframe_insert("rotation_quaternion", frame=frame)
    root = rig.pose.bones["pelvis"]
    loc = Vector(pose.get("_loc", (0, 0, 0)))
    root.location = root.bone.matrix_local.to_3x3().inverted() @ loc
    root.keyframe_insert("location", frame=frame)


def action(rig, name, frames):
    rig.animation_data_create()
    act = bpy.data.actions.new(name)
    rig.animation_data.action = act
    for f, pose in frames:
        key(rig, f, pose)
    tr = rig.animation_data.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, int(frames[0][0]), act)
    rig.animation_data.action = None


X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def P(**kw):
    """Pose: arms lowered from the A pose to hang by the sides."""
    base = {"upperarm_l": [(Y, 30)], "upperarm_r": [(Y, -30)], "lowerarm_l": [(X, 25)], "lowerarm_r": [(X, 25)]}
    for k, v in kw.items():
        base[k] = base.get(k, []) + v if not k.startswith("_") else v
    return base


def animate(rig, style):
    action(rig, "Idle", [(1, P()), (30, P(spine_03=[(X, 3)], upperarm_l=[(Y, 3)], upperarm_r=[(Y, -3)])), (60, P())])
    if style == "swing":
        atk = [(1, P()), (8, P(spine_02=[(Z, -20)], upperarm_r=[(X, 130)], lowerarm_r=[(X, 20)])),
               (14, P(spine_02=[(Z, 22), (X, -12)], upperarm_r=[(X, 45)], _loc=(0, -0.08, 0))), (24, P())]
    elif style == "punch":
        atk = [(1, P()), (6, P(spine_02=[(Z, -25)], upperarm_r=[(X, 30)], lowerarm_r=[(X, -100)])),
               (11, P(spine_02=[(Z, 25)], upperarm_r=[(X, 85)], lowerarm_r=[(X, 20)], _loc=(0, -0.1, 0))),
               (16, P(spine_02=[(Z, -25)], upperarm_l=[(X, 85)], lowerarm_l=[(X, 20)], _loc=(0, -0.1, 0))), (24, P())]
    elif style == "stab":
        atk = [(1, P()), (5, P(spine_02=[(X, 10)], upperarm_r=[(X, 30)], upperarm_l=[(X, 30)], _loc=(0, 0.04, -0.06))),
               (10, P(spine_02=[(X, -25)], upperarm_r=[(X, 90)], upperarm_l=[(X, 90)], _loc=(0, -0.25, -0.08))), (20, P())]
    elif style == "cast":
        atk = [(1, P()), (10, P(spine_03=[(X, 10)], upperarm_r=[(X, 160)], upperarm_l=[(X, 60)], head=[(X, 12)])),
               (16, P(spine_03=[(X, -10)], upperarm_r=[(X, 90)], upperarm_l=[(X, 90)], _loc=(0, -0.05, 0))), (28, P())]
    elif style == "shoot":
        atk = [(1, P()), (8, P(spine_02=[(Z, -55)], upperarm_l=[(X, 90)], upperarm_r=[(X, 90)], lowerarm_r=[(X, -120)])),
               (14, P(spine_02=[(Z, -55)], upperarm_l=[(X, 90)], upperarm_r=[(X, 80)], lowerarm_r=[(X, -40)])), (24, P())]
    else:
        atk = [(1, P()), (10, P(upperarm_r=[(X, 90)])), (20, P())]
    action(rig, "Attack", atk)
    action(rig, "Hit", [(1, P()), (4, P(spine_02=[(X, 18)], head=[(X, 15)], _loc=(0, 0.08, 0))), (14, P())])
    action(rig, "Death", [(1, P()), (8, P(spine_02=[(X, 20)], thigh_l=[(X, 20)], thigh_r=[(X, 20)], calf_l=[(X, -60)],
                                          calf_r=[(X, -60)], _loc=(0, 0.05, -0.2))),
                          (20, P(spine_02=[(X, 40)], head=[(X, 20)], thigh_l=[(X, 90)], thigh_r=[(X, 90)], calf_l=[(X, -90)],
                                 calf_r=[(X, -90)], _loc=(0, 0.35, -0.75)))])


# ---------------------------------------------------------------- main

def build(spec, HumanService, TargetService):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    enable_mpfb()
    _mats.clear()
    human, rig = build_human(spec, HumanService, TargetService)
    eye_center = paint_body(human, spec)
    ratio = spec.get("decimate", 0.55)
    hi = human.copy()
    hi.data = human.data.copy()
    hi_verts = group_verts(hi, "body", 0.01)
    COVER.clear()
    shells, parts = outfit(spec, hi, rig, hi_verts)
    bpy.data.objects.remove(hi, do_unlink=True)
    decimate(human, ratio)
    body_verts = group_verts(human, "body", 0.01)
    hide_covered_skin(human, body_verts)
    for sh in shells:
        decimate(sh, min(1.0, ratio + 0.1))
    # Hide skin under full-cover clothing to keep the file small and avoid poke-through.
    parts += head_props(spec, rig, eye_center)
    parts += body_props(spec, rig)
    parts += weapons(spec, rig)
    for s in shells:
        apply_mods(s)
        s.parent = rig
        for mod in s.modifiers:
            if mod.type == "ARMATURE":
                mod.object = rig
    for o, bone in parts:
        attach(o, rig, bone)
    animate(rig, spec.get("attack", "swing"))
    return rig


def export(rig, path):
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    for ch in rig.children_recursive:
        ch.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True,
                              export_animations=True, export_animation_mode="NLA_TRACKS", export_force_sampling=True,
                              export_yup=True, export_morph=False)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    specs_path, out_dir, *only = argv
    specs = json.load(open(specs_path, encoding="utf-8"))
    os.makedirs(out_dir, exist_ok=True)
    HumanService, TargetService = enable_mpfb()
    for spec in specs["heroes"]:
        if only and spec["id"] not in only:
            continue
        rig = build(spec, HumanService, TargetService)
        path = os.path.join(out_dir, spec["id"].replace(":", "_") + ".glb")
        export(rig, path)
        print("built", spec["id"], os.path.getsize(path), "bytes")


if __name__ == "__main__":
    main()
