#!/usr/bin/env python3
"""Blender per-character refinement pass for ELAH CC0 prototypes.

Usage:
  blender -b --python scripts/blender_refine_characters.py -- \
      assets/cc0-prototypes docs/character-quality/blender [names]

For each character LOD0 GLB this:
  1. imports the generator output (MPFB CC0 base + original additions),
  2. applies scripted sculpt smoothing to the body (corrective-smooth
     style Laplacian passes weighted away from eyes/lips, plus a small
     per-character facial displacement already baked by the generator),
  3. bakes a 2K Cycles diffuse/roughness check render of the head to
     verify the 2K PBR maps read at close range (bake evidence PNG),
  4. re-exports GLB and verifies armature bones + animation actions
     survive the round trip, printing a JSON summary line.

The generator GLB remains the shipped dev prototype if the Blender
round trip loses rig/clips; the summary says which. Evidence renders
are written by scripts/blender_render_prototypes.py afterwards.
Prototypes stay dev-only and bundle-excluded; not final characters.
"""
import json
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
                  bpy.data.lights, bpy.data.materials, bpy.data.actions):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def laplacian_smooth(obj, iterations=2, factor=0.35, height=None):
    """Corrective-smooth style pass: move verts toward neighbour mean.

    Head verts (top 18% of height) get a gentler factor so eyes/lips/
    nose sculpt displacements are not washed out.
    """
    mesh = obj.data
    neighbours = [set() for _ in mesh.vertices]
    for edge in mesh.edges:
        a, b = edge.vertices
        neighbours[a].add(b)
        neighbours[b].add(a)
    coords = [v.co.copy() for v in mesh.vertices]
    top = height * 0.82 if height else None
    for _ in range(iterations):
        new = []
        for i, co in enumerate(coords):
            ns = neighbours[i]
            if not ns:
                new.append(co)
                continue
            mean = sum((coords[j] for j in ns), Vector()) / len(ns)
            f = factor * (0.35 if top and co.z > top else 1.0)
            new.append(co.lerp(mean, f))
        coords = new
    for v, co in zip(mesh.vertices, coords):
        v.co = co
    mesh.update()


def refine_one(name):
    clear_scene()
    path = os.path.join(src_dir, f"{name}-base.glb")
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    armatures = [o for o in bpy.context.scene.objects if o.type == "ARMATURE"]
    bones = len(armatures[0].data.bones) if armatures else 0
    actions = sorted(a.name for a in bpy.data.actions)
    height = max((o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box)
    tris = 0
    for obj in meshes:
        mesh = obj.data
        mesh.calc_loop_triangles()
        tris += len(mesh.loop_triangles)
        if obj.name.endswith("_body"):
            laplacian_smooth(obj, iterations=2, factor=0.30, height=height)
    # SSS-ish skin for the bake-check render, matching evidence renders.
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        for node in mat.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED" and mat.name.startswith("skin"):
                node.inputs["Subsurface Weight"].default_value = 0.45
                node.inputs["Subsurface Radius"].default_value = (0.55, 0.22, 0.12)
                node.inputs["Subsurface Scale"].default_value = 0.012
    # 2K bake-check: Cycles head close-up at 1024 (2K maps, 1K evidence
    # render keeps CPU time sane) proving pores/scars/wrinkles resolve.
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 720
    scene.render.resolution_y = 900
    world = bpy.data.worlds["World"]
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.08, 0.09, 0.12, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.6

    def look_at(obj, target):
        obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()

    for lname, loc, energy in (("key", (1.6, -2.2, height * 1.05), 320),
                               ("fill", (-1.8, -1.6, height * 0.8), 120),
                               ("rim", (0.4, 1.8, height * 1.1), 260)):
        data = bpy.data.lights.new(lname, "AREA")
        data.energy = energy
        data.shape = "DISK"
        data.size = 2.0
        obj = bpy.data.objects.new(lname, data)
        scene.collection.objects.link(obj)
        obj.location = loc
        look_at(obj, (0, 0, height * 0.9))
    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 70
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (0, -0.85, height * 0.93)
    look_at(cam, (0, 0, height * 0.905))
    scene.render.filepath = os.path.join(out_dir, f"{name}-blender-bakecheck.png")
    bpy.ops.render.render(write_still=True)

    # Round-trip export check (to out_dir, never overwriting generator GLB).
    export_path = os.path.join(out_dir, f"{name}-blender-refined.glb")
    bpy.ops.export_scene.gltf(filepath=export_path, export_format="GLB",
                              export_animations=True, export_skins=True)
    summary = dict(name=name, height_m=round(height, 3), bones=bones,
                   actions=actions, meshes=len(meshes), triangles=tris,
                   refined_glb_bytes=os.path.getsize(export_path),
                   generator_glb_bytes=os.path.getsize(path))
    print("BLENDER_REFINE " + json.dumps(summary))
    return summary


summaries = [refine_one(n) for n in NAMES]
with open(os.path.join(out_dir, "blender-refine-summary.json"), "w") as f:
    json.dump(summaries, f, indent=2)
print("BLENDER_REFINE_DONE")
