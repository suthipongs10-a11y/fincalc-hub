"""Builds the night creature ("crawler") as a GLB with named parts.

Axes match Roblox: Y up, front is -Z, feet on Y = 0. The game colors parts by
name (Body, Legs, Eyes, Glow, Bone) unless the part arrives with a texture.
Preview: node preview/shot.js build/crawler.glb out.png
"""
import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFilter
from trimesh.geometry import align_vectors
from trimesh.visual.material import PBRMaterial
from trimesh.visual import TextureVisuals

rng = np.random.default_rng(3)


def blob(center, radius, scale=(1, 1, 1), sub=3):
    m = trimesh.creation.icosphere(subdivisions=sub, radius=radius)
    m.apply_scale(scale)
    m.apply_translation(center)
    return m


def limb(p0, p1, radius):
    return trimesh.creation.cylinder(radius=radius, segment=[p0, p1], sections=10)


def cone(base, tip, radius, sections=10):
    base, tip = np.array(base, float), np.array(tip, float)
    d = tip - base
    m = trimesh.creation.cone(radius=radius, height=np.linalg.norm(d), sections=sections)
    m.apply_transform(align_vectors([0, 0, 1], d / np.linalg.norm(d)))
    m.apply_translation(base)
    return m


def flat(mesh, rgb, rough=0.6):
    mesh.visual = TextureVisuals(material=PBRMaterial(baseColorFactor=[*rgb, 255], roughnessFactor=rough, metallicFactor=0.0))
    return mesh


def skin_texture(size=512):
    """Top-down skin: dark purple with a lighter ridge down the back, stripes and spots."""
    img = Image.new("RGB", (size, size), (86, 38, 128))
    d = ImageDraw.Draw(img)
    for i in range(14):  # stripes across the back (image Y = body length)
        y = int(size * (0.06 + i * 0.068))
        d.ellipse([size * 0.08, y - 9, size * 0.92, y + 9], fill=(52, 22, 84))
    d.rectangle([size * 0.44, 0, size * 0.56, size], fill=(150, 70, 190))  # ridge
    for _ in range(110):
        x, y, r = rng.uniform(0, size), rng.uniform(0, size), rng.uniform(4, 11)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(196, 96, 226))
    return img.filter(ImageFilter.GaussianBlur(2.2))


# ---------------------------------------------------------------- body
abdomen_c, abdomen_s = np.array([0, 2.0, 1.5]), np.array([1.45, 1.15, 1.9])
body = trimesh.util.concatenate([
    blob(abdomen_c, 1.0, abdomen_s),
    blob([0, 1.75, -0.6], 0.95, (1.1, 0.9, 1.1)),
    blob([0, 1.6, -1.9], 0.8, (1.0, 0.85, 1.0)),
])
# planar UVs from above: u across the body, v along it
lo, hi = body.bounds
uv = np.column_stack([(body.vertices[:, 0] - lo[0]) / (hi[0] - lo[0]), (body.vertices[:, 2] - lo[2]) / (hi[2] - lo[2])])
body.visual = TextureVisuals(uv=uv, material=PBRMaterial(baseColorTexture=skin_texture(), roughnessFactor=0.55, metallicFactor=0.0))

# ---------------------------------------------------------------- legs
legs = []
for side in (-1, 1):
    for z, knee_dz, foot_dz in ((-1.1, -0.9, -1.7), (-0.6, 0.0, 0.1), (-0.1, 0.9, 1.9)):
        hip = [side * 0.85, 1.7, z]
        knee = [side * 2.3, 3.1, z + knee_dz]
        foot = [side * 3.3, 0.0, z + foot_dz]
        legs += [limb(hip, knee, 0.2), blob(knee, 0.28, sub=2), cone(knee, foot, 0.2)]
legs = trimesh.util.concatenate(legs)

# ---------------------------------------------------------------- eyes, glow sacs, bone
eyes = trimesh.util.concatenate(
    [blob([s * 0.42, 1.95, -2.45], 0.27, sub=2) for s in (-1, 1)]
    + [blob([s * 0.72, 1.72, -2.2], 0.15, sub=2) for s in (-1, 1)]
)
glow = trimesh.util.concatenate(
    [blob([s * 1.3, 2.15, 0.9], 0.36, sub=2) for s in (-1, 1)]
    + [blob([s * 1.25, 2.2, 2.0], 0.4, sub=2) for s in (-1, 1)]
    + [blob([s * 0.85, 2.1, 3.0], 0.3, sub=2) for s in (-1, 1)]
)
bone = []
for z, h in ((0.4, 0.9), (1.1, 1.25), (1.9, 1.1), (2.7, 0.75)):
    t = (z - abdomen_c[2]) / abdomen_s[2]
    top = abdomen_c[1] + abdomen_s[1] * np.sqrt(max(0.0, 1 - t * t)) - 0.12
    bone.append(cone([0, top, z], [0, top + h, z + h * 0.35], 0.3, sections=8))
for s in (-1, 1):  # mandibles
    bone.append(cone([s * 0.38, 1.35, -2.5], [s * 0.12, 0.85, -3.35], 0.2, sections=8))
bone = trimesh.util.concatenate(bone)

scene = trimesh.Scene()
scene.add_geometry(body, node_name="Body", geom_name="Body")
scene.add_geometry(flat(legs, (48, 26, 74), 0.4), node_name="Legs", geom_name="Legs")
scene.add_geometry(flat(eyes, (130, 255, 130), 0.2), node_name="Eyes", geom_name="Eyes")
scene.add_geometry(flat(glow, (240, 110, 255), 0.2), node_name="Glow", geom_name="Glow")
scene.add_geometry(flat(bone, (232, 222, 200), 0.5), node_name="Bone", geom_name="Bone")
scene.export("build/crawler.glb", include_normals=True)
print("bounds", scene.bounds.round(2).tolist(), "faces", sum(len(g.faces) for g in scene.geometry.values()))
