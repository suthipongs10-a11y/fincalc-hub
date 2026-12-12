"""Builds the night creature ("crawler") as a low-poly GLB with named parts.
Part names are used by the game to color them (Body, Legs, Eyes, Spikes)."""
import numpy as np
import trimesh
from trimesh.transformations import rotation_matrix, translation_matrix

def colored(mesh, rgb):
    mesh.visual = trimesh.visual.TextureVisuals(
        material=trimesh.visual.material.PBRMaterial(baseColorFactor=[*rgb, 255], roughnessFactor=0.6, metallicFactor=0.1))
    return mesh

body = trimesh.creation.icosphere(subdivisions=2, radius=1.0)
body.apply_scale([1.5, 1.0, 2.0])
head = trimesh.creation.icosphere(subdivisions=2, radius=0.8)
head.apply_translation([0, 0.25, -2.1])
body = trimesh.util.concatenate([body, head])

legs = []
for side in (-1, 1):
    for i, z in enumerate((-1.1, 0.0, 1.1)):
        upper = trimesh.creation.cylinder(radius=0.16, height=1.9, sections=6)
        upper.apply_transform(rotation_matrix(np.radians(side * 60), [0, 0, 1]))
        upper.apply_translation([side * 1.9, 0.35, z])
        lower = trimesh.creation.cone(radius=0.18, height=1.9, sections=6)
        lower.apply_transform(rotation_matrix(np.pi, [1, 0, 0]))  # point down
        lower.apply_transform(rotation_matrix(np.radians(side * -12), [0, 0, 1]))
        lower.apply_translation([side * 2.75, 0.85, z])
        legs += [upper, lower]
legs = trimesh.util.concatenate(legs)

eyes = []
for side in (-1, 1):
    eye = trimesh.creation.icosphere(subdivisions=1, radius=0.24)
    eye.apply_translation([side * 0.38, 0.5, -2.75])
    eyes.append(eye)
eyes = trimesh.util.concatenate(eyes)

spikes = []
for z, h in ((-1.2, 0.9), (-0.4, 1.3), (0.5, 1.1), (1.3, 0.8)):
    spike = trimesh.creation.cone(radius=0.3, height=h, sections=5)
    spike.apply_transform(rotation_matrix(np.radians(-90), [1, 0, 0]))  # cone +Z -> +Y
    spike.apply_transform(rotation_matrix(np.radians(-15), [1, 0, 0]))
    spike.apply_translation([0, 0.85, z])
    spikes.append(spike)
spikes = trimesh.util.concatenate(spikes)

scene = trimesh.Scene()
scene.add_geometry(colored(body, (120, 50, 170)), node_name="Body", geom_name="Body")
scene.add_geometry(colored(legs, (60, 30, 90)), node_name="Legs", geom_name="Legs")
scene.add_geometry(colored(eyes, (120, 255, 120)), node_name="Eyes", geom_name="Eyes")
scene.add_geometry(colored(spikes, (230, 90, 255)), node_name="Spikes", geom_name="Spikes")
scene.export("build/crawler.glb")
print("bounds", scene.bounds.round(2).tolist(), "faces", sum(len(g.faces) for g in scene.geometry.values()))
