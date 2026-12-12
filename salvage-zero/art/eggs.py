"""Alien eggs and the pets that hatch from them, as GLB models.

Usage: python3 art/eggs.py            (builds all egg_<id>.glb and pet_<id>.glb)
Same conventions as art/models.py: Y up, front -Z, stands on Y = 0, part names
carry color and material.
"""
import numpy as np
import trimesh

from models import AMBER, BLACK, CYAN, Model, blob, box, cyl, frustum, hull

H = 2.5  # egg height


def egg_radius(t):
    """Radius of the egg at height fraction t (0 bottom, 1 top): fat low, narrow top."""
    return 1.02 * np.sin(np.pi * t**0.82) ** 0.78


def egg_shell(n=28, rings=18, facet=False):
    ts = np.linspace(0.02, 0.985, rings)
    ang = np.linspace(0, 2 * np.pi, n, endpoint=False)
    verts, faces = [], []
    for t in ts:
        r = egg_radius(t)
        verts += [[r * np.cos(a), t * H, r * np.sin(a)] for a in ang]
    for k in range(rings - 1):
        for i in range(n):
            a, b = k * n + i, k * n + (i + 1) % n
            faces += [[a, a + n, b], [b, a + n, b + n]]
    verts += [[0, 0.0, 0], [0, H, 0]]
    lo, hi = len(verts) - 2, len(verts) - 1
    for i in range(n):
        faces.append([lo, i, (i + 1) % n])
        a = (rings - 1) * n
        faces.append([hi, a + (i + 1) % n, a + i])
    m = trimesh.Trimesh(np.array(verts, float), np.array(faces), process=True)
    m.fix_normals()
    return m


def on_egg(t, angle_deg, out=0.0):
    """Point on the egg surface at height fraction t and angle, pushed out along the radius."""
    a = np.radians(angle_deg)
    r = egg_radius(t) + out
    return np.array([r * np.cos(a), t * H, r * np.sin(a)])


def spike(t, angle_deg, length, radius, sections=6, lift=0.35):
    base = on_egg(t, angle_deg, -0.08)
    a = np.radians(angle_deg)
    direction = np.array([np.cos(a), lift, np.sin(a)])
    direction /= np.linalg.norm(direction)
    return frustum(base, radius, base + direction * length, 0.02, sections)


def ring(y, radius, thickness, tilt_deg=0.0, axis=(1, 0, 0)):
    m = trimesh.creation.torus(major_radius=radius, minor_radius=thickness, major_sections=40, minor_sections=10)
    m.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, [1, 0, 0]))  # lie flat (axis = Y)
    if tilt_deg:
        m.apply_transform(trimesh.transformations.rotation_matrix(np.radians(tilt_deg), axis))
    m.apply_translation([0, y, 0])
    return m


def spots(model, name, count, radius, seed, t_range=(0.15, 0.85)):
    rng = np.random.default_rng(seed)
    for _ in range(count):
        p = on_egg(rng.uniform(*t_range), rng.uniform(0, 360), -radius * 0.55)
        model.add(name + "_Smooth", blob(p, radius * rng.uniform(0.7, 1.2), sub=1))


def stand(model):
    """Small nest so the egg does not balance on a point."""
    model.add(BLACK, frustum([0, 0, 0], 0.95, [0, 0.22, 0], 0.8, 12))


def egg_moss():
    m = Model("egg_moss")
    stand(m)
    m.add("Shell_8A9A5B_Smooth", egg_shell())
    spots(m, "Moss_3F7A3A", 16, 0.3, 1)
    for a in (20, 140, 260):  # leaf sprouts on top
        tip = on_egg(0.9, a, 0.75) + [0, 0.55, 0]
        m.add("Leaf_58B04C", hull([on_egg(0.93, a - 25), on_egg(0.93, a + 25), tip, on_egg(0.97, a) + [0, 0.12, 0]]))
    m.add("Bud_F2D14B_Smooth", blob([0, H + 0.1, 0], 0.2, sub=1))
    m.export()


def egg_ember():
    m = Model("egg_ember")
    stand(m)
    m.add("Shell_3B2B2A_Smooth", egg_shell())
    rng = np.random.default_rng(2)
    for a0 in range(0, 360, 60):  # glowing zig-zag cracks running up the shell
        t, a = 0.12, a0 + rng.uniform(-10, 10)
        for _ in range(5):
            t2, a2 = t + rng.uniform(0.1, 0.16), a + rng.uniform(-22, 22)
            m.add("GlowFire_FF7A1E_Neon", cyl(on_egg(t, a, -0.03), on_egg(min(t2, 0.9), a2, -0.03), 0.07, 5))
            t, a = t2, a2
            if t > 0.88:
                break
    for a in range(0, 360, 72):
        m.add("GlowFlame_FFC23A_Neon", spike(0.93, a, 0.55, 0.16, lift=2.2))
    m.add("GlowFlame_FFC23A_Neon", frustum([0, H - 0.1, 0], 0.2, [0, H + 0.75, 0], 0.02, 6))
    m.export()


def egg_frost():
    m = Model("egg_frost")
    stand(m)
    m.add("Shell_BFE4F7_Shiny_Smooth", egg_shell())
    for i, a in enumerate(range(0, 360, 40)):
        m.add("Ice_EAF8FF_Shiny", spike(0.62 + 0.1 * (i % 2), a, 0.55 + 0.2 * (i % 3), 0.2, 5, lift=0.7))
    for a in range(20, 360, 60):
        m.add("Ice_EAF8FF_Shiny", spike(0.3, a, 0.4, 0.16, 5, lift=-0.2))
    m.add(CYAN, ring(H * 0.45, egg_radius(0.45) + 0.02, 0.06))
    spots(m, "Frost_7FC8F0", 10, 0.2, 3)
    m.export()


def egg_void():
    m = Model("egg_void")
    stand(m)
    m.add("Shell_2A1848_Shiny_Smooth", egg_shell())
    spots(m, "GlowVoid_C45CFF_Neon", 14, 0.16, 4)
    m.add("GlowVoid_C45CFF_Neon", ring(H * 0.5, 1.45, 0.05, 24), ring(H * 0.5, 1.6, 0.04, -30, (0, 0, 1)))
    for a, y, r in ((30, 1.9, 0.16), (160, 0.9, 0.12), (250, 1.5, 0.14), (310, 2.3, 0.1)):
        rad = np.radians(a)
        m.add("Orb_7A3CE0_Smooth", blob([1.55 * np.cos(rad), y, 1.55 * np.sin(rad)], r, sub=1))
    m.add("Eye_FFFFFF_Neon_Smooth", blob(on_egg(0.55, 270, -0.12), 0.3, (1, 1.25, 0.6), sub=2))
    m.add("Pupil_14081F_Smooth", blob(on_egg(0.55, 270, 0.05), 0.13, (0.6, 1.5, 0.5), sub=1))
    m.export()


def shard(base, direction, length, radius):
    base, direction = np.array(base, float), np.array(direction, float)
    direction /= np.linalg.norm(direction)
    mid = base + direction * length * 0.45
    return trimesh.util.concatenate([frustum(base, radius * 0.5, mid, radius, 6), frustum(mid, radius, base + direction * length, 0.02, 6)])


def egg_crystal():
    m = Model("egg_crystal")
    stand(m)
    m.add("Shell_F29AC8_Shiny", egg_shell(n=10, rings=7))  # faceted on purpose
    rng = np.random.default_rng(5)
    for a in range(0, 360, 45):
        t = rng.uniform(0.3, 0.85)
        p = on_egg(t, a, -0.15)
        rad = np.radians(a)
        m.add("GlowGem_FF6FD0_Neon", shard(p, [np.cos(rad), rng.uniform(0.3, 1.2), np.sin(rad)], rng.uniform(0.6, 1.0), 0.2))
    m.add("Gem_9EF0FF_Shiny", shard([0, H - 0.2, 0], [0.1, 1, 0], 1.0, 0.26))
    m.export()


def star_points(y, radius, inner, thickness, name, m, yaw=0):
    pts = []
    for i in range(10):
        r = radius if i % 2 == 0 else inner
        a = np.radians(yaw + i * 36)
        pts.append([r * np.cos(a), r * np.sin(a)])
    for i in range(0, 10, 2):  # one diamond per star point, plus the centre
        a, b, c = pts[i], pts[(i + 1) % 10], pts[(i - 1) % 10]
        m.add(name, hull([[p[0], y + s, p[1]] for p in (a, b, c, [0, 0]) for s in (-thickness, thickness)]))


def egg_star():
    m = Model("egg_star")
    stand(m)
    m.add("Shell_F4C542_Shiny_Smooth", egg_shell())
    for a in range(0, 360, 72):
        m.add("Point_FFF1A8_Shiny", spike(0.42, a, 0.7, 0.3, 4, lift=0.15))
    m.add("GlowStar_FFF06A_Neon", ring(H + 0.45, 0.6, 0.06))
    star_points(H + 0.45, 0.42, 0.18, 0.05, "GlowStar_FFF06A_Neon", m)
    spots(m, "GlowStar_FFF06A_Neon", 9, 0.1, 6)
    m.export()


# ---------------------------------------------------------------- pets
def pet_base(m, body, belly, floating=False):
    """Round body, big eyes facing -Z, small feet."""
    y0 = 0.5 if floating else 0.0
    m.add(f"Body_{body}_Smooth", blob([0, y0 + 1.05, 0], 1.0, (1.0, 0.95, 0.95)))
    m.add(f"Belly_{belly}_Smooth", blob([0, y0 + 0.85, -0.42], 0.62, (1.0, 0.9, 0.6), sub=2))
    for s in (-1, 1):
        m.add("EyeWhite_FFFFFF_Smooth", blob([s * 0.4, y0 + 1.3, -0.78], 0.27, (1, 1.1, 0.6), sub=2))
        m.add("Pupil_15101C_Smooth", blob([s * 0.4, y0 + 1.28, -0.93], 0.15, (1, 1.15, 0.5), sub=2))
        m.add("Shine_FFFFFF_Neon_Smooth", blob([s * 0.4 + 0.07, y0 + 1.37, -1.0], 0.05, sub=1))
        if not floating:
            m.add(f"Foot_{belly}_Smooth", blob([s * 0.45, 0.16, -0.15], 0.3, (1, 0.55, 1.25), sub=2))
    return y0


def pet_moss():
    m = Model("pet_moss")
    y = pet_base(m, "6FA84E", "CFE6A0")
    m.add("Stem_3F7A3A", cyl([0, y + 1.95, 0], [0, y + 2.45, 0.05], 0.06, 6))
    for s in (-1, 1):
        m.add("Leaf_58B04C", hull([[0, y + 2.4, 0.05], [s * 0.75, y + 2.75, 0.2], [s * 0.45, y + 2.45, -0.25], [s * 0.4, y + 2.6, 0.45]]))
        m.add("Moss_3F7A3A_Smooth", blob([s * 0.85, y + 1.0, 0.25], 0.3, sub=1), blob([s * 0.55, y + 1.75, 0.4], 0.26, sub=1))
    m.export()


def pet_ember():
    m = Model("pet_ember")
    y = pet_base(m, "E2552B", "FFC08A")
    for s in (-1, 1):  # pointed ears
        m.add("Ear_B63A1C", frustum([s * 0.62, y + 1.75, 0.05], 0.3, [s * 0.95, y + 2.5, 0.1], 0.02, 6))
    for dx, h in ((0, 0.85), (-0.22, 0.55), (0.22, 0.6)):  # flame tuft
        m.add("GlowFlame_FFC23A_Neon", frustum([dx, y + 1.95, 0.1], 0.2, [dx * 1.4, y + 1.95 + h, 0.2], 0.02, 6))
    m.add("GlowFire_FF7A1E_Neon", frustum([0, y + 0.7, 0.9], 0.26, [0, y + 1.5, 1.55], 0.02, 6))
    m.export()


def pet_frost():
    m = Model("pet_frost")
    y = pet_base(m, "8FD0F2", "F2FBFF")
    for s in (-1, 1):  # ice horns
        m.add("Ice_EAF8FF_Shiny", frustum([s * 0.5, y + 1.85, 0], 0.2, [s * 0.9, y + 2.65, -0.1], 0.02, 5))
    m.add("Scarf_3C7ED6", cyl([0, y + 0.42, 0], [0, y + 0.62, 0], 0.93, 16), box([0.3, 0.7, 0.14], [0.45, y + 0.2, -0.82]))
    for a in (200, 270, 340):
        rad = np.radians(a)
        m.add("Ice_EAF8FF_Shiny", frustum([0.9 * np.cos(rad), y + 1.0, -0.9 * np.sin(rad)], 0.14, [1.35 * np.cos(rad), y + 1.3, -1.35 * np.sin(rad)], 0.02, 5))
    m.export()


def pet_void():
    m = Model("pet_void")
    y = 0.5
    m.add("Body_3A2266_Smooth", blob([0, y + 1.05, 0], 1.0, (1.0, 0.95, 0.95)))
    m.add("EyeWhite_F4E8FF_Neon_Smooth", blob([0, y + 1.15, -0.78], 0.48, (1, 1, 0.55), sub=2))
    m.add("Pupil_14081F_Smooth", blob([0, y + 1.15, -1.0], 0.2, (0.6, 1.5, 0.5), sub=2))
    for a in range(0, 360, 60):  # tentacles
        rad = np.radians(a)
        top = [0.55 * np.cos(rad), y + 0.35, 0.55 * np.sin(rad)]
        m.add("Tentacle_5A34A0", frustum(top, 0.17, [0.85 * np.cos(rad), 0.05, 0.85 * np.sin(rad)], 0.05, 6))
    m.add("GlowVoid_C45CFF_Neon", ring(y + 1.1, 1.35, 0.05, 20))
    for a in (40, 200):
        rad = np.radians(a)
        m.add("GlowVoid_C45CFF_Neon_Smooth", blob([1.35 * np.cos(rad), y + 1.1 + 0.45 * np.sin(rad), 1.3 * np.sin(rad)], 0.13, sub=1))
    m.export()


def pet_crystal():
    m = Model("pet_crystal")
    y = pet_base(m, "E88BBE", "FFE0F0")
    for z, h, dx in ((-0.25, 0.7, 0), (0.25, 1.0, -0.15), (0.7, 0.8, 0.15), (0.35, 0.6, 0.45), (0.3, 0.6, -0.5)):
        m.add("GlowGem_FF6FD0_Neon", shard([dx, y + 1.75 - abs(z) * 0.35, z], [dx * 0.6, 1, z * 0.5], h, 0.2))
    m.add("Gem_9EF0FF_Shiny", shard([0, y + 0.9, 0.85], [0, 0.5, 1], 0.7, 0.17))
    m.export()


def pet_star():
    m = Model("pet_star")
    y = pet_base(m, "F4C542", "FFF4C2", floating=True)
    for a in range(18, 360, 72):  # five star points around the body
        rad = np.radians(a)
        m.add("Point_FFE27A_Shiny", frustum([0.75 * np.cos(rad), y + 1.05 + 0.75 * np.sin(rad), 0.1], 0.38, [1.5 * np.cos(rad), y + 1.05 + 1.5 * np.sin(rad), 0.1], 0.03, 4))
    m.add("GlowStar_FFF06A_Neon", ring(y + 2.45, 0.55, 0.06))
    m.add("GlowStar_FFF06A_Neon_Smooth", blob([0, 0.25, 0.3], 0.16, sub=1), blob([0.3, 0.05, 0.6], 0.1, sub=1))
    m.export()


ALL = [egg_moss, egg_ember, egg_frost, egg_void, egg_crystal, egg_star, pet_moss, pet_ember, pet_frost, pet_void, pet_crystal, pet_star]

if __name__ == "__main__":
    for build in ALL:
        build()
