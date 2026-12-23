#!/usr/bin/env python3
"""Render CC0 prototype close-ups/full-body in headless Blender (Eevee).

Usage (Blender 4.2 tarball, no account/spend):
  blender -b --python scripts/blender_render_prototypes.py -- \
      assets/cc0-prototypes docs/character-quality/blender

Imports each *-base.glb, frames head close-up + full body with a simple
3-point rig, writes <name>-blender-closeup.png / -fullbody.png. Evidence
renders only: prototypes remain crude rig/proportion bases, not premium.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
src_dir, out_dir = argv[0], argv[1]
os.makedirs(out_dir, exist_ok=True)
NAMES = argv[2].split(",") if len(argv) > 2 else ["david", "goliath", "deborah", "esther"]


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.armatures, bpy.data.cameras,
                  bpy.data.lights, bpy.data.materials):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def look_at(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_light(name, loc, energy, size=2.0):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.shape = "DISK"
    data.size = size
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    look_at(obj, (0, 0, 1.2))
    return obj


def render_one(name):
    clear_scene()
    path = os.path.join(src_dir, f"{name}-base.glb")
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        for node in mat.node_tree.nodes:
            if node.type != "BSDF_PRINCIPLED":
                continue
            if mat.name.startswith("skin"):
                node.inputs["Subsurface Weight"].default_value = 0.45
                node.inputs["Subsurface Radius"].default_value = (0.55, 0.22, 0.12)
                node.inputs["Subsurface Scale"].default_value = 0.012
    height = max((o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"  # headless VM has no libEGL for Eevee
    scene.cycles.samples = 24
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 720
    scene.render.resolution_y = 900
    scene.render.film_transparent = False
    world = bpy.data.worlds["World"]
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.08, 0.09, 0.12, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    add_light("key", (1.6, -2.2, height * 1.05), 320)
    add_light("fill", (-1.8, -1.6, height * 0.8), 120)
    add_light("rim", (0.4, 1.8, height * 1.1), 260)
    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    # glTF import: character faces -Y in Blender, height along +Z.
    shots = {
        "closeup": ((0, -0.85, height * 0.93), (0, 0, height * 0.905), 55),
        "fullbody": ((0, -height * 2.1, height * 0.55), (0, 0, height * 0.5), 42),
    }
    for shot, (loc, target, lens) in shots.items():
        cam.location = loc
        cam_data.lens = lens
        look_at(cam, target)
        scene.render.filepath = os.path.join(out_dir, f"{name}-blender-{shot}.png")
        bpy.ops.render.render(write_still=True)
        print(f"rendered {name} {shot} height={height:.2f}")


for n in NAMES:
    render_one(n)
print("BLENDER_RENDERS_DONE")
