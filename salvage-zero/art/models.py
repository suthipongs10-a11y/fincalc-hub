"""Station props for SALVAGE ZERO, built from code and exported as GLB.

Usage: python3 art/models.py [ship crate tanks console barrel generator container]

Axes match Roblox: Y up, front is -Z, the model stands on Y = 0.
Part names carry their look, which the game reads (src/server/Models.luau):
    <Label>_<RRGGBB>[_Neon|_Metal|_Shiny]
"""
import sys

import numpy as np
import trimesh
from trimesh.geometry import align_vectors
from trimesh.visual import TextureVisuals
from trimesh.visual.material import PBRMaterial


# ---------------------------------------------------------------- helpers
def box(size, center):
    m = trimesh.creation.box(extents=size)
    m.apply_translation(center)
    return m


def rbox(size, center, chamfer=0.2):
    """Box with chamfered edges (convex hull of three shrunk boxes)."""
    sx, sy, sz = np.array(size) / 2
    c = chamfer
    pts = []
    for hx, hy, hz in ((sx, sy - c, sz - c), (sx - c, sy, sz - c), (sx - c, sy - c, sz)):
        for a in (-1, 1):
            for b in (-1, 1):
                for d in (-1, 1):
                    pts.append([a * hx, b * hy, d * hz])
    m = trimesh.convex.convex_hull(np.array(pts))
    m.apply_translation(center)
    return m


def hull(points):
    return trimesh.convex.convex_hull(np.array(points, float))


def frustum(p0, r0, p1, r1, sections=20):
    """Tapered cylinder from p0 (radius r0) to p1 (radius r1)."""
    p0, p1 = np.array(p0, float), np.array(p1, float)
    d = p1 - p0
    rot = align_vectors([0, 0, 1], d / np.linalg.norm(d))[:3, :3]
    ang = np.linspace(0, 2 * np.pi, sections, endpoint=False)
    ring = np.column_stack([np.cos(ang), np.sin(ang), np.zeros(sections)])
    return hull(np.vstack([p0 + (ring * r0) @ rot.T, p1 + (ring * r1) @ rot.T]))


def cyl(p0, p1, r, sections=20):
    return frustum(p0, r, p1, r, sections)


def blob(center, radius, scale=(1, 1, 1), sub=3):
    m = trimesh.creation.icosphere(subdivisions=sub, radius=radius)
    m.apply_scale(scale)
    m.apply_translation(center)
    return m


def loft(stations, n=24, power=2.6):
    """Skin through cross-sections along Z. Each station: (z, half_width, half_height, y_center).
    power > 2 gives a boxier (superellipse) section."""
    ang = np.linspace(0, 2 * np.pi, n, endpoint=False)
    c, s = np.cos(ang), np.sin(ang)
    px = np.sign(c) * np.abs(c) ** (2 / power)
    py = np.sign(s) * np.abs(s) ** (2 / power)
    verts, faces = [], []
    for z, hw, hh, yc in stations:
        verts += [[hw * px[i], yc + hh * py[i], z] for i in range(n)]
    for k in range(len(stations) - 1):
        for i in range(n):
            a, b = k * n + i, k * n + (i + 1) % n
            faces += [[a, b, a + n], [b, b + n, a + n]]
    for k, flip in ((0, True), (len(stations) - 1, False)):  # end caps
        z, _, _, yc = stations[k]
        verts.append([0, yc, z])
        ci = len(verts) - 1
        for i in range(n):
            a, b = k * n + i, k * n + (i + 1) % n
            faces.append([ci, b, a] if flip else [ci, a, b])
    m = trimesh.Trimesh(np.array(verts, float), np.array(faces), process=True)
    m.fix_normals()
    return m


def rot_y(mesh, degrees):
    mesh.apply_transform(trimesh.transformations.rotation_matrix(np.radians(degrees), [0, 1, 0]))
    return mesh


def rot_x(mesh, degrees, point):
    mesh.apply_transform(trimesh.transformations.rotation_matrix(np.radians(degrees), [1, 0, 0], point))
    return mesh


class Model:
    def __init__(self, name):
        self.name = name
        self.parts = {}

    def add(self, part_name, *meshes):
        self.parts.setdefault(part_name, []).extend(meshes)

    def export(self):
        scene = trimesh.Scene()
        faces = 0
        for part_name, meshes in self.parts.items():
            m = trimesh.util.concatenate(meshes)
            if "Smooth" not in part_name:
                m = trimesh.graph.smooth_shade(m, angle=np.radians(32))  # keep hard edges crisp
            rgb = [int(part_name.split("_")[1][i : i + 2], 16) for i in (0, 2, 4)]
            emissive = [c / 255 for c in rgb] if "Neon" in part_name else None
            m.visual = TextureVisuals(
                material=PBRMaterial(
                    baseColorFactor=[*rgb, 255],
                    roughnessFactor=0.35 if "Shiny" in part_name else 0.6,
                    metallicFactor=0.6 if "Metal" in part_name else 0.0,
                    emissiveFactor=emissive,
                )
            )
            faces += len(m.faces)
            scene.add_geometry(m, node_name=part_name, geom_name=part_name)
        path = f"{__file__.rsplit('/', 1)[0]}/build/{self.name}.glb"
        scene.export(path, include_normals=True)
        print(self.name, "bounds", scene.bounds.round(1).tolist(), "faces", faces)


HULL = "Hull_CDD3DC"
TRIM = "Trim_FF7A28"
DARK = "Dark_3A404E_Metal"
BLACK = "Black_20242C_Metal"
GLASS = "Glass_2C6C9C_Shiny"
CYAN = "GlowCyan_5ADCFF_Neon"
AMBER = "GlowAmber_FFB446_Neon"
FIRE = "GlowFire_FF8A32_Neon"
GREEN = "GlowGreen_5AFFA0_Neon"


# ---------------------------------------------------------------- escape ship
def ship():
    m = Model("ship")
    stations = [
        (-16.0, 0.5, 0.4, 4.7),
        (-14.5, 1.3, 1.0, 4.8),
        (-12.0, 2.1, 1.6, 4.95),
        (-8.0, 2.9, 2.2, 5.1),
        (-2.0, 3.2, 2.55, 5.2),
        (8.0, 3.1, 2.5, 5.2),
        (13.0, 2.6, 2.1, 5.25),
        (15.0, 2.0, 1.6, 5.3),
    ]
    m.add(HULL, loft(stations))

    def prof(z):
        zs = [s[0] for s in stations]
        return [np.interp(z, zs, [s[i] for s in stations]) for i in (1, 2, 3)]

    def band(z0, z1, extra=0.07):
        return loft([(z, prof(z)[0] + extra, prof(z)[1] + extra, prof(z)[2]) for z in (z0, z1)])

    m.add(TRIM, band(-4.2, -3.0), band(9.5, 10.3), frustum([0, 4.7, -16.0], 0.52, [0, 4.6, -17.3], 0.12, 16))
    m.add(BLACK, band(-2.9, -2.6, 0.08), band(10.4, 10.7, 0.08))

    # cockpit canopy and side windows
    m.add(GLASS + "_Smooth", blob([0, 6.55, -9.0], 1.0, (1.9, 1.25, 3.6)))
    for side in (-1, 1):
        for z in (-0.5, 2.0, 4.5):
            hw = prof(z)[0]
            m.add(CYAN, rbox([0.25, 0.8, 1.5], [side * (hw - 0.04), 5.9, z], 0.1))

    # swept wings with upturned tips
    for s in (-1, 1):
        m.add(
            HULL,
            hull(
                [[s * 2.8, 4.75, -2], [s * 2.8, 4.05, -2], [s * 2.8, 4.75, 10], [s * 2.8, 4.05, 10]]
                + [[s * 12.5, 4.25, 6.5], [s * 12.5, 3.95, 6.5], [s * 12.5, 4.25, 11], [s * 12.5, 3.95, 11]]
            ),
        )
        m.add(
            TRIM,
            hull(
                [[s * 12.3, 4.3, 6.4], [s * 12.75, 4.3, 6.4], [s * 12.3, 3.9, 11.1], [s * 12.75, 3.9, 11.1]]
                + [[s * 12.3, 3.9, 6.4], [s * 12.75, 3.9, 6.4]]
                + [[s * 13.0, 6.6, 9.2], [s * 13.3, 6.6, 9.2], [s * 13.0, 6.6, 11.4], [s * 13.3, 6.6, 11.4]]
            ),
        )
        # wing light strip
        m.add(CYAN, box([5.5, 0.12, 0.3], [s * 7.6, 4.62, 4.2]))
        # engine nacelle on the wing root
        ex = s * 4.9
        m.add(DARK, frustum([ex, 5.0, 4.5], 1.2, [ex, 5.0, 7.0], 1.65), cyl([ex, 5.0, 7.0], [ex, 5.0, 14.0], 1.65))
        m.add(BLACK, frustum([ex, 5.0, 14.0], 1.5, [ex, 5.0, 16.2], 1.95), frustum([ex, 5.0, 3.6], 0.5, [ex, 5.0, 4.5], 1.2))
        m.add(FIRE, cyl([ex, 5.0, 15.6], [ex, 5.0, 16.35], 1.45))
        m.add(TRIM, cyl([ex, 5.0, 8.5], [ex, 5.0, 9.3], 1.72))
        # rear landing gear
        m.add(DARK, cyl([s * 3.0, 3.4, 7.5], [s * 4.3, 0.5, 7.5], 0.32, 10), rbox([1.7, 0.45, 2.4], [s * 4.3, 0.23, 7.5], 0.12))

    # tail fin and centre thruster
    m.add(
        TRIM,
        hull(
            [[-0.28, 7.3, 6.5], [0.28, 7.3, 6.5], [-0.28, 7.3, 14.8], [0.28, 7.3, 14.8]]
            + [[-0.14, 12.2, 12.2], [0.14, 12.2, 12.2], [-0.14, 12.2, 15.8], [0.14, 12.2, 15.8]]
        ),
    )
    m.add(BLACK, frustum([0, 5.3, 15.0], 1.3, [0, 5.3, 16.4], 1.7))
    m.add(FIRE, cyl([0, 5.3, 15.9], [0, 5.3, 16.5], 1.2))
    # front gear, antenna, roof equipment
    m.add(DARK, cyl([0, 3.6, -9.5], [0, 0.5, -9.5], 0.32, 10), rbox([1.6, 0.45, 2.4], [0, 0.23, -9.5], 0.12))
    m.add(DARK, rbox([2.2, 0.5, 3.6], [0, 7.85, 2.5], 0.15), cyl([0, 7.9, 3.6], [0, 9.6, 4.2], 0.08, 6))
    m.add(AMBER, blob([0, 9.65, 4.22], 0.2, sub=1))
    m.export()


# ---------------------------------------------------------------- supply crate
def crate():
    m = Model("crate")
    m.add("Shell_48525E_Metal", rbox([3.7, 2.7, 3.7], [0, 1.65, 0], 0.22))
    for a in (-1, 1):
        for b in (-1, 1):
            m.add(BLACK, rbox([0.7, 3.0, 0.7], [a * 1.7, 1.6, b * 1.7], 0.14), rbox([0.9, 0.3, 0.9], [a * 1.6, 0.15, b * 1.6], 0.08))
    m.add("Lid_F0962A", rbox([4.1, 0.55, 4.1], [0, 3.2, 0], 0.16))
    m.add(BLACK, rbox([2.4, 0.16, 2.4], [0, 3.52, 0], 0.06))
    # handle on top
    m.add(DARK, box([0.22, 0.4, 0.22], [-0.7, 3.75, 0]), box([0.22, 0.4, 0.22], [0.7, 3.75, 0]), box([1.62, 0.2, 0.26], [0, 3.98, 0]))
    for a in (-1, 1):
        m.add(AMBER, box([2.2, 0.32, 0.12], [0, 1.75, a * 1.86]), box([0.12, 0.32, 2.2], [a * 1.86, 1.75, 0]))
        m.add("Lid_F0962A", box([1.0, 0.7, 0.1], [0, 0.95, a * 1.86]), box([0.1, 0.7, 1.0], [a * 1.86, 0.95, 0]))
    m.export()


# ---------------------------------------------------------------- oxygen tanks
def tanks():
    m = Model("tanks")
    m.add(BLACK, rbox([7.2, 0.5, 2.8], [0, 0.25, 0], 0.12))
    for x in (-2.3, 0, 2.3):
        m.add("Tank_E4EAF2_Shiny", cyl([x, 0.5, 0], [x, 5.2, 0], 1.0, 24))
        m.add("Tank_E4EAF2_Shiny_Smooth", blob([x, 5.2, 0], 1.0, (1, 0.55, 1)))
        m.add("Band_3C9CEE", cyl([x, 1.4, 0], [x, 1.9, 0], 1.04, 24), cyl([x, 3.9, 0], [x, 4.4, 0], 1.04, 24))
        m.add(DARK, cyl([x, 5.6, 0], [x, 6.3, 0], 0.22, 10), cyl([x - 0.35, 6.3, 0], [x + 0.35, 6.3, 0], 0.12, 8))
        m.add(CYAN, box([0.5, 0.5, 0.1], [x, 2.9, -1.0]))
    m.add(DARK, cyl([-2.3, 6.0, 0], [2.3, 6.0, 0], 0.14, 8))
    for x in (-3.5, 3.5):
        m.add(BLACK, box([0.25, 6.4, 0.25], [x, 3.2, 1.2]), box([0.25, 0.25, 2.4], [x, 6.3, 0.1]))
    m.add(BLACK, box([7.25, 0.25, 0.25], [0, 3.1, 1.2]))
    m.export()


# ---------------------------------------------------------------- control console
def console():
    m = Model("console")
    m.add(DARK, rbox([4.0, 2.2, 1.7], [0, 1.1, 0.2], 0.15))
    # sloped keyboard deck
    m.add(
        "Deck_596273_Metal",
        hull([[-2, 2.2, 1.05], [2, 2.2, 1.05], [-2, 2.2, -0.65], [2, 2.2, -0.65], [-2, 2.75, 1.05], [2, 2.75, 1.05], [-2, 2.35, -0.95], [2, 2.35, -0.95]]),
    )
    for i, x in enumerate(np.linspace(-1.5, 1.5, 7)):
        m.add([AMBER, CYAN, GREEN][i % 3], box([0.28, 0.1, 0.28], [x, 2.52, -0.35]))
    # screen on a tilted frame
    frame = rbox([4.2, 2.3, 0.3], [0, 4.1, 0.9], 0.1)
    screen = box([3.7, 1.8, 0.1], [0, 4.1, 0.72])
    for part in (frame, screen):
        rot_x(part, 12, [0, 3.0, 0.9])
    m.add(BLACK, frame, box([0.5, 1.0, 0.3], [0, 2.95, 0.95]))
    m.add(GREEN, screen)
    m.add(TRIM, box([4.02, 0.2, 1.72], [0, 0.5, 0.2]))
    m.export()


# ---------------------------------------------------------------- barrel
def barrel():
    m = Model("barrel")
    m.add("Drum_E0B02E", cyl([0, 0.1, 0], [0, 3.1, 0], 1.05, 20))
    for y in (0.15, 1.1, 2.1, 3.05):
        m.add(BLACK, cyl([0, y - 0.1, 0], [0, y + 0.1, 0], 1.12, 20))
    m.add(DARK, cyl([0, 3.1, 0], [0, 3.2, 0], 0.95, 20), cyl([0.45, 3.2, 0.3], [0.45, 3.35, 0.3], 0.18, 8))
    m.add(BLACK, box([1.0, 0.7, 0.06], [0, 1.6, -1.05]))
    m.export()


# ---------------------------------------------------------------- life-support generator
def generator():
    m = Model("generator")
    m.add(BLACK, frustum([0, 0, 0], 4.2, [0, 0.8, 0], 3.8, 8))
    m.add(DARK, cyl([0, 0.8, 0], [0, 2.4, 0], 2.3, 16), cyl([0, 6.0, 0], [0, 7.4, 0], 2.3, 16))
    m.add(CYAN, cyl([0, 2.4, 0], [0, 6.0, 0], 1.45, 16))
    for a in range(6):  # cage bars around the glowing core
        ang = np.radians(a * 60)
        x, z = 2.05 * np.cos(ang), 2.05 * np.sin(ang)
        m.add(BLACK, box([0.28, 3.7, 0.28], [x, 4.2, z]))
    m.add(TRIM, cyl([0, 2.25, 0], [0, 2.55, 0], 2.4, 16), cyl([0, 5.85, 0], [0, 6.15, 0], 2.4, 16))
    m.add(HULL + "_Smooth", blob([0, 7.4, 0], 2.25, (1, 0.5, 1)))
    m.add(AMBER, blob([0, 8.6, 0], 0.28, sub=1))
    for a in range(4):  # pipes from the top down to the base
        ang = np.radians(45 + a * 90)
        dx, dz = np.cos(ang), np.sin(ang)
        top, elbow, foot = [1.6 * dx, 7.0, 1.6 * dz], [3.2 * dx, 7.0, 3.2 * dz], [3.2 * dx, 0.8, 3.2 * dz]
        m.add(HULL, cyl(top, elbow, 0.3, 10), cyl(elbow, foot, 0.3, 10))
        m.add(HULL + "_Smooth", blob(elbow, 0.36, sub=2))
        m.add("Band_3C9CEE", cyl([foot[0], 2.6, foot[2]], [foot[0], 3.1, foot[2]], 0.38, 10))
    m.export()


# ---------------------------------------------------------------- cargo container
def container():
    m = Model("container")
    w, h, l = 7.0, 7.0, 16.0
    m.add("Wall_2F7088", box([w - 0.4, h - 0.6, l - 0.4], [0, h / 2, 0]))
    for z in np.arange(-l / 2 + 1.2, l / 2 - 0.9, 1.3):  # corrugation ribs
        for s in (-1, 1):
            m.add("Rib_3A86A2", box([0.25, h - 1.2, 0.6], [s * (w / 2 - 0.12), h / 2, z]))
        m.add("Rib_3A86A2", box([w - 1.0, 0.2, 0.6], [0, h - 0.25, z]))
    for a in (-1, 1):  # frame
        for b in (-1, 1):
            m.add(BLACK, box([0.5, h, 0.5], [a * (w / 2 - 0.25), h / 2, b * (l / 2 - 0.25)]))
            m.add(BLACK, box([0.5, 0.5, l], [a * (w / 2 - 0.25), 0.25 if b < 0 else h - 0.25, 0]))
        m.add(BLACK, box([w, 0.5, 0.5], [0, 0.25, a * (l / 2 - 0.25)]), box([w, 0.5, 0.5], [0, h - 0.25, a * (l / 2 - 0.25)]))
    # doors on the front (-Z) with lock bars
    for s in (-1, 1):
        m.add("Door_27617A", box([w / 2 - 0.45, h - 1.2, 0.2], [s * (w / 4 - 0.1), h / 2, -l / 2 + 0.1]))
        m.add(DARK, cyl([s * 0.9, 0.9, -l / 2 - 0.05], [s * 0.9, h - 0.9, -l / 2 - 0.05], 0.1, 8))
        m.add(DARK, box([0.8, 0.2, 0.2], [s * 0.9, h / 2, -l / 2 - 0.1]))
    m.add(TRIM, box([0.12, 1.4, l - 3], [w / 2 - 0.05, h - 1.6, 0]), box([0.12, 1.4, l - 3], [-w / 2 + 0.05, h - 1.6, 0]))
    m.add(AMBER, box([1.2, 0.35, 0.1], [0, h - 0.9, -l / 2 - 0.02]))
    m.export()


ALL = {"ship": ship, "crate": crate, "tanks": tanks, "console": console, "barrel": barrel, "generator": generator, "container": container}

if __name__ == "__main__":
    for name in sys.argv[1:] or ALL:
        ALL[name]()
