"""Home Hangar set, modelled on art/concept/01-Home-Hangar.jpg: chunky chamfered
blocks in orange / warm grey / white with cyan glow.

Usage: python3 art/hangar.py [names...]
Anything that moves is its own model (case_lid, crane_load, trader_bot).
"""
import sys

import numpy as np
import trimesh

from models import Model, blob, box, cyl, frustum, hull, rbox, rot_x, rot_y

WHITE = "White_E9E4DA"
ORANGE = "Orange_F07A22"
GREY = "Grey_8E949C_Metal"
DARK = "Dark_3A3F4B_Metal"
BLACK = "Black_22252D_Metal"
YELLOW = "Yellow_F2B21E"
GLASS = "Glass_1B2030_Shiny"
CYAN = "GlowCyan_5ADCFF_Neon"
AMBER = "GlowAmber_FFC060_Neon"
GREEN = "GlowGreen_5CFF8A_Neon"
PURPLE = "Purple_7A3F9E"


def octa(p0, p1, r):
    """Chunky eight-sided cylinder, flats facing up/down/sideways."""
    m = frustum(p0, r, p1, r, 8)
    axis = np.array(p1, float) - np.array(p0, float)
    m.apply_transform(trimesh.transformations.rotation_matrix(np.radians(22.5), axis, p0))
    return m


def figure(m, x, z, suit, y0=0.0, visor=GLASS, s=1.0):
    """Blocky astronaut / robot standing at (x, y0, z), facing -Z."""
    def b(size, c, ch=0.12):
        return rbox([v * s for v in size], [x + c[0] * s, y0 + c[1] * s, z + c[2] * s], ch * s)

    m.add(suit, b([1.5, 1.6, 0.9], [0, 2.3, 0]), b([1.3, 1.2, 1.2], [0, 3.75, 0], 0.2))
    m.add(visor, b([0.95, 0.6, 0.2], [0, 3.8, -0.58], 0.06))
    for a in (-1, 1):
        m.add(suit, b([0.5, 1.4, 0.6], [a * 1.02, 2.35, 0]))
        m.add(DARK, b([0.6, 1.5, 0.7], [a * 0.4, 0.75, 0]), b([0.55, 0.4, 0.65], [a * 1.02, 1.5, 0], 0.08))
    m.add(DARK, b([1.1, 0.9, 0.5], [0, 2.4, 0.6]))
    m.add(CYAN, box([0.3 * s, 0.6 * s, 0.06 * s], [x, y0 + 2.4 * s, z - 0.47 * s]))


# ---------------------------------------------------------------- escape ship (static parts)
def ship():
    m = Model("ship2")
    m.add(WHITE, rbox([9, 5.2, 20], [0, 5.4, 1], 1.1))
    # tapered nose
    back = [[a * 4.5, 5.4 + b * 2.6, -9] for a in (-1, 1) for b in (-1, 1)]
    front = [[a * 3.0, 4.3 + b * 1.2, -15] for a in (-1, 1) for b in (-1, 1)]
    m.add(WHITE, hull(back + front))
    # dark windshield lying on the nose slope
    m.add(GLASS, hull([[a * 3.5, 8.05 + t, -8.8] for a in (-1, 1) for t in (0, 0.3)] + [[a * 2.5, 5.55 + t, -14.6] for a in (-1, 1) for t in (0, 0.3)]))
    for a in (-1, 1):
        m.add(GLASS, hull([[a * 4.45, 7.3, -8.9], [a * 4.65, 7.3, -8.9], [a * 4.45, 5.6, -8.9], [a * 4.65, 5.6, -8.9], [a * 3.3, 5.3, -13.5], [a * 3.5, 5.3, -13.5], [a * 4.45, 5.6, -5.5], [a * 4.65, 5.6, -5.5], [a * 4.45, 7.3, -5.5], [a * 4.65, 7.3, -5.5]]))
    # orange panels and roof gear
    m.add(ORANGE, rbox([9.3, 1.5, 7], [0, 4.3, 3.5], 0.3), rbox([9.3, 1.5, 2.2], [0, 4.3, -7.2], 0.3), rbox([3.2, 0.9, 5], [0, 8.3, 4], 0.25))
    m.add(GREY, rbox([5.6, 0.7, 9], [0, 8.05, 3], 0.2), rbox([7.6, 1.0, 19], [0, 2.6, 1], 0.3))
    m.add(DARK, rbox([2.0, 0.5, 2.0], [0, 8.9, 6], 0.12), cyl([0, 9.1, 6], [0, 10.6, 6.5], 0.1, 6))
    m.add(AMBER, blob([0, 10.7, 6.52], 0.22, sub=1))
    # side door with a cyan-lit frame
    m.add(DARK, rbox([0.3, 3.4, 3.2], [4.45, 5.0, -2.2], 0.1))
    m.add(CYAN, box([0.12, 0.25, 3.0], [4.62, 6.85, -2.2]), box([0.12, 3.2, 0.2], [4.62, 5.0, -0.55]))
    # engine pods: orange rings with glowing cores, on short pylons
    for a in (-1, 1):
        x = a * 8.3
        m.add(GREY, rbox([3.2, 1.6, 4.2], [a * 5.5, 5.6, 3.5], 0.3))
        m.add(ORANGE, octa([x, 5.6, 0], [x, 5.6, 7], 3.5))
        m.add(DARK, octa([x, 5.6, -0.5], [x, 5.6, 0], 2.9), octa([x, 5.6, 7], [x, 5.6, 8.2], 2.7))
        m.add(BLACK, octa([x, 5.6, -0.75], [x, 5.6, -0.5], 2.2))
        m.add(CYAN, octa([x, 5.6, -0.95], [x, 5.6, -0.75], 1.5), octa([x, 5.6, 8.2], [x, 5.6, 8.45], 1.9))
        m.add(WHITE, rbox([1.2, 0.5, 5], [x, 9.2, 3.5], 0.15))
        # headlights and landing gear
        m.add(AMBER, box([1.3, 0.5, 0.2], [a * 1.9, 3.7, -15.05]))
        for z in (-6.5, 8):
            m.add(DARK, rbox([1.0, 2.2, 1.0], [a * 2.9, 1.3, z], 0.15), rbox([2.0, 0.45, 2.6], [a * 2.9, 0.23, z], 0.12))
        m.add(BLACK, rbox([2.6, 2.4, 1.2], [a * 2.2, 5.0, 11.2], 0.25))
        m.add(CYAN, box([1.8, 1.6, 0.15], [a * 2.2, 5.0, 11.85]))
    m.export()


def pad():
    """Glowing landing ring with four markers."""
    m = Model("pad")
    ring = trimesh.creation.torus(major_radius=17, minor_radius=0.35, major_sections=48, minor_sections=6)
    ring.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, [1, 0, 0]))
    ring.apply_scale([1, 0.35, 1])
    ring.apply_translation([0, 0.12, 0])
    m.add(GREEN + "_Smooth", ring)
    for k in range(4):
        m.add(YELLOW, rot_y(box([3.2, 0.1, 1.0], [0, 0.06, -14.4]), 45 + 90 * k))
    m.export()


def scaffold():
    m = Model("scaffold")
    for a in (-1, 1):
        for b in (-1, 1):
            m.add(YELLOW, rbox([0.4, 5.6, 0.4], [a * 2.8, 2.8, b * 1.8], 0.06))
        m.add(YELLOW, box([0.25, 0.25, 3.6], [a * 2.8, 5.5, 0]), box([5.6, 0.25, 0.25], [0, 5.5, a * 1.8]), box([5.6, 0.25, 0.25], [0, 2.2, a * 1.8]))
    m.add(GREY, rbox([6.2, 0.35, 4.2], [0, 4.3, 0], 0.08))
    m.add(ORANGE, rbox([1.6, 1.0, 1.2], [1.4, 5.0, 0.4], 0.12))
    # ladder leaning on the front
    for a in (-1, 1):
        m.add(GREY, cyl([a * 0.6 - 1.4, 0, -3.4], [a * 0.6 - 1.4, 4.4, -2.0], 0.1, 6))
    for i in range(6):
        t = (i + 0.7) / 6.6
        m.add(GREY, cyl([-2.0, 4.4 * t, -3.4 + 1.4 * t], [-0.8, 4.4 * t, -3.4 + 1.4 * t], 0.07, 6))
    m.export()


# ---------------------------------------------------------------- supply case (lid is separate)
def case_parts(m, lid):
    if not lid:
        m.add(ORANGE, rbox([4.2, 1.9, 3.0], [0, 1.15, 0], 0.3))
        m.add(BLACK, rbox([3.6, 0.2, 2.4], [0, 2.02, 0], 0.05), rbox([3.9, 0.3, 2.7], [0, 0.15, 0], 0.08))
        m.add(CYAN, box([3.1, 0.1, 1.9], [0, 2.14, 0]))
        for x in (-1.25, 1.25):
            m.add(DARK, box([0.55, 1.95, 3.08], [x, 1.15, 0]))
    else:
        m.add(ORANGE, rbox([4.2, 1.0, 3.0], [0, 0.5, 0], 0.3))
        for x in (-1.25, 1.25):
            m.add(DARK, box([0.55, 1.05, 3.08], [x, 0.5, 0]))
        m.add(GREY, rbox([0.9, 0.7, 0.3], [0, 0.25, -1.55], 0.08))
        m.add(DARK, box([0.2, 0.35, 0.2], [-0.6, 1.15, 0]), box([0.2, 0.35, 0.2], [0.6, 1.15, 0]), box([1.4, 0.2, 0.25], [0, 1.4, 0]))


def case():
    m = Model("case")
    case_parts(m, False)
    m.export()


def case_lid():
    m = Model("case_lid")
    case_parts(m, True)
    m.export()


def canister():
    m = Model("canister")
    s = 1.1
    m.add(CYAN, box([1.7, 1.7, 1.7], [0, s, 0]))
    for a in (-1, 1):
        for b in (-1, 1):
            m.add(GREY, rbox([0.42, 2.2, 0.42], [a * 0.9, s, b * 0.9], 0.08), rbox([0.42, 0.42, 2.2], [a * 0.9, s + b * 0.9, 0], 0.08), rbox([2.2, 0.42, 0.42], [0, s + a * 0.9, b * 0.9], 0.08))
    m.add(DARK, box([0.18, 0.4, 0.18], [-0.45, 2.4, 0]), box([0.18, 0.4, 0.18], [0.45, 2.4, 0]), box([1.1, 0.18, 0.22], [0, 2.65, 0]))
    m.export()


# ---------------------------------------------------------------- hangar furniture
def railing():
    m = Model("railing")
    for x in (-2.75, 2.75):
        m.add(YELLOW, rbox([0.55, 2.5, 0.55], [x, 1.35, 0], 0.08))
        m.add(DARK, rbox([0.8, 0.3, 0.8], [x, 0.15, 0], 0.06), rbox([0.7, 0.25, 0.7], [x, 2.7, 0], 0.06))
    m.add(YELLOW, box([5.0, 0.36, 0.3], [0, 2.25, 0]), box([5.0, 0.36, 0.3], [0, 1.2, 0]))
    m.export()


def lamp():
    m = Model("lamp")
    m.add(DARK, rbox([1.0, 2.2, 1.0], [0, 1.1, 0], 0.14), rbox([1.05, 0.28, 1.05], [0, 3.34, 0], 0.08))
    m.add(AMBER, rbox([0.8, 1.0, 0.8], [0, 2.7, 0], 0.1))
    m.export()


def kiosk():
    m = Model("kiosk")
    m.add(GREY, rbox([3.4, 2.4, 2.6], [0, 1.2, 0], 0.25))
    for a in (-1, 1):
        m.add(ORANGE, rbox([0.5, 2.9, 2.8], [a * 1.75, 1.45, 0], 0.15))
    m.add(GREY, hull([[a * 1.5, y, z] for a in (-1, 1) for y, z in ((2.4, 1.2), (2.4, -1.2), (3.9, 1.2), (2.9, -1.2))]))
    m.add(BLACK, hull([[a * 1.25, y, z] for a in (-1, 1) for y, z in ((3.92, 1.0), (3.02, -1.1), (3.82, 1.05), (2.92, -1.05))]))
    screen = hull([[a * 1.0, y, z] for a in (-1, 1) for y, z in ((3.86, 0.8), (3.12, -0.9), (3.8, 0.82), (3.06, -0.88))])
    screen.apply_translation([0, 0.08, -0.05])
    m.add(CYAN, screen, box([0.5, 1.2, 0.1], [0, 1.2, -1.32]))
    m.export()


def lockers():
    m = Model("lockers")
    m.add(GREY, rbox([17, 8.4, 1.0], [0, 4.2, 1.6], 0.2), rbox([17, 0.6, 3.6], [0, 0.3, 0.2], 0.1))
    m.add(ORANGE, rbox([17.4, 1.3, 3.8], [0, 8.2, 0.3], 0.3))
    m.add(WHITE, rbox([17.2, 0.8, 3.7], [0, 7.2, 0.3], 0.2))
    for x in (-8.3, -5.0, -1.7, 1.6, 8.3):
        m.add(DARK, rbox([0.5, 7.0, 3.2], [x, 3.6, 0.3], 0.1))
    for x, suit in ((-6.65, ORANGE), (-3.35, WHITE), (-0.05, "Navy_2C3E6E")):
        m.add(DARK, rbox([2.4, 0.5, 2.2], [x, 0.85, 0.3], 0.1))
        figure(m, x, 0.3, suit, 1.1, s=1.05)
        m.add(CYAN, box([2.2, 0.2, 0.5], [x, 6.7, -0.6]))
    for x in (3.3, 5.0, 6.7):  # shield holograms
        m.add(DARK, rbox([1.3, 1.2, 1.3], [x, 1.2, -0.3], 0.15))
        m.add(GREEN, rbox([1.1, 3.0, 0.12], [x, 3.6, -0.3], 0.3))
        m.add(WHITE, hull([[x + a * 0.3, 4.0, -0.4] for a in (-1, 1)] + [[x + a * 0.3, 3.5, -0.4] for a in (-1, 1)] + [[x, 3.1, -0.4], [x, 3.1, -0.45]] + [[x + a * 0.3, 4.0, -0.45] for a in (-1, 1)]))
    m.export()


def stall():
    m = Model("stall")
    m.add(PURPLE, rbox([10, 7.5, 2.6], [0, 3.75, 2.2], 0.4), rbox([6, 1.6, 2.2], [0, 8.2, 2.2], 0.4))
    m.add("PurpleDark_56307A", rbox([10.4, 1.0, 3.0], [0, 0.5, 2.2], 0.15), rbox([2.2, 1.0, 1.2], [2.4, 8.3, 1.2], 0.2))
    m.add(CYAN, box([1.6, 0.5, 0.1], [2.4, 8.3, 0.58]))
    # counter with orange / white hazard paint
    m.add(GREY, rbox([9.6, 0.4, 2.4], [0, 2.6, -1.4], 0.08), rbox([9.2, 0.5, 2.0], [0, 0.25, -1.4], 0.08))
    for i in range(8):
        m.add(ORANGE if i % 2 == 0 else WHITE, box([1.15, 1.9, 1.9], [-4.03 + i * 1.15, 1.45, -1.4]))
    # striped awning on two posts
    for a in (-1, 1):
        m.add(DARK, rbox([0.35, 6.2, 0.35], [a * 4.9, 3.1, -2.6], 0.05))
    for i in range(9):
        slat = box([1.12, 0.22, 4.2], [-4.48 + i * 1.12, 6.9, -0.9])
        m.add(ORANGE if i % 2 == 0 else WHITE, rot_x(slat, -16, [0, 6.9, 1.0]))
    for a in (-1, 1):
        m.add(DARK, cyl([a * 3.6, 6.0, -2.3], [a * 3.6, 5.3, -2.3], 0.05, 6))
        m.add(AMBER, rbox([0.6, 0.8, 0.6], [a * 3.6, 4.9, -2.3], 0.1))
    # goods on the counter
    for x in (-3.4, -2.2):
        m.add("Medkit_3FA85A", rbox([1.0, 0.8, 0.8], [x, 3.2, -1.5], 0.1))
        m.add(WHITE, box([0.5, 0.16, 0.05], [x, 3.25, -1.92]), box([0.16, 0.5, 0.05], [x, 3.25, -1.92]))
    for x in (2.2, 2.9, 3.6):
        m.add(ORANGE, cyl([x, 2.8, -1.6], [x, 3.3, -1.6], 0.3, 10))
        m.add(GREY, cyl([x, 3.3, -1.6], [x, 3.36, -1.6], 0.31, 10))
    m.export()


def trader_bot():
    m = Model("trader_bot")
    teal = "Teal_4FB7A8"
    m.add(teal, rbox([1.9, 1.7, 1.2], [0, 1.6, 0], 0.2), rbox([2.0, 1.5, 1.4], [0, 3.35, 0], 0.25))
    m.add(BLACK, rbox([1.6, 1.0, 0.2], [0, 3.4, -0.68], 0.1), rbox([1.4, 0.5, 1.0], [0, 0.5, 0], 0.1))
    for a in (-1, 1):
        m.add(CYAN, box([0.32, 0.36, 0.06], [a * 0.38, 3.5, -0.8]))
        m.add(YELLOW, cyl([a * 1.05, 3.4, 0], [a * 1.25, 3.4, 0], 0.32, 8))
        m.add(teal, rbox([0.45, 1.3, 0.5], [a * 1.25, 1.9, 0], 0.1))
    m.add(CYAN, box([0.7, 0.1, 0.06], [0, 3.12, -0.8]))
    m.add(DARK, cyl([0, 4.1, 0], [0, 4.7, 0], 0.07, 6))
    m.add(AMBER, blob([0, 4.8, 0], 0.18, sub=1))
    m.export()


def crane():
    """Overhead beam with a trolley and cable. The load is a separate model."""
    m = Model("crane")
    m.add(YELLOW, rbox([1.3, 1.3, 18], [0, 6.35, 0], 0.15))
    m.add(DARK, rbox([2.0, 1.2, 2.4], [0, 5.3, 0], 0.15), cyl([0, 4.7, 0], [0, 0.9, 0], 0.09, 6))
    m.add(YELLOW, rbox([1.2, 0.9, 1.2], [0, 0.45, 0], 0.15))
    for z in (-8.6, 8.6):
        m.add(DARK, rbox([1.8, 1.8, 0.8], [0, 6.35, z], 0.15))
    m.export()


def crane_load():
    m = Model("crane_load")
    m.add(GREY, rbox([3.4, 2.4, 3.4], [0, 1.2, 0], 0.25))
    for x in (-1.0, 1.0):
        m.add(DARK, box([0.45, 2.46, 3.46], [x, 1.2, 0]))
    m.add(ORANGE, box([1.2, 0.6, 0.08], [0, 1.2, -1.72]))
    for a in (-1, 1):
        m.add(DARK, cyl([a * 1.2, 2.4, a * 1.2], [0, 3.6, 0], 0.06, 5), cyl([a * 1.2, 2.4, -a * 1.2], [0, 3.6, 0], 0.06, 5))
    m.export()


def toolbox():
    m = Model("toolbox")
    red = "Red_C8352E"
    m.add(red, rbox([3.6, 2.2, 1.9], [0, 1.4, 0], 0.15))
    m.add(DARK, rbox([3.3, 0.3, 1.6], [0, 0.15, 0], 0.06))
    for y in (0.8, 1.35, 1.9):
        m.add(GREY, box([3.0, 0.38, 0.08], [0, y, -0.96]), box([0.9, 0.1, 0.14], [0, y, -1.02]))
    lid = rbox([3.6, 0.3, 1.9], [0, 2.65, 0], 0.08)
    m.add(red, rot_x(lid, -65, [0, 2.5, 0.95]))
    for x in (-1.0, -0.3, 0.4, 1.1):
        m.add(GREY, box([0.16, 0.9, 0.1], [x, 2.9, 0.3]))
    m.export()


def spool():
    m = Model("spool")
    m.add(YELLOW, cyl([0, 0, 0], [0, 0.3, 0], 2.2, 16), cyl([0, 1.5, 0], [0, 1.8, 0], 2.2, 16))
    m.add(BLACK, cyl([0, 0.3, 0], [0, 1.5, 0], 1.7, 16))
    m.add(DARK, cyl([0, 1.8, 0], [0, 1.95, 0], 0.5, 8))
    m.export()


def cone():
    m = Model("cone")
    m.add(ORANGE, frustum([0, 0.2, 0], 0.55, [0, 1.8, 0], 0.12, 10), rbox([1.5, 0.2, 1.5], [0, 0.1, 0], 0.05))
    m.add(WHITE, frustum([0, 0.8, 0], 0.42, [0, 1.15, 0], 0.31, 10))
    m.export()


def banner():
    m = Model("banner")
    m.add(DARK, box([4.6, 0.3, 0.3], [0, 8.85, 0]))
    m.add(ORANGE, hull([[a * 2, y, z] for a in (-1, 1) for y in (8.8, 1.6) for z in (-0.08, 0.08)] + [[0, 0.3, -0.08], [0, 0.3, 0.08]]))
    for y in (6.6, 5.0, 3.4):  # chevrons
        m.add("Light_FFB070", hull([[a * 1.4, y + 0.9, -0.13] for a in (-1, 1)] + [[0, y, -0.13], [0, y + 0.6, -0.13]] + [[a * 1.4, y + 1.5, -0.13] for a in (-1, 1)] + [[0, y, -0.1]]))
    m.export()


def planet():
    m = Model("planet")
    m.add("Planet_3FB6C4_Smooth", blob([0, 0, 0], 50, sub=3))
    rng = np.random.default_rng(8)
    for _ in range(26):  # paler cloud bands hugging the surface
        v = rng.normal(size=3)
        v /= np.linalg.norm(v)
        m.add("Cloud_A6E6E0_Smooth", blob(v * 47.5, rng.uniform(5, 9), (1.6, 0.5, 1.2), sub=1))
    for major, minor, name in ((78, 3.5, "Ring_F3E6D0"), (90, 2.2, "RingB_E0B890")):
        ring = trimesh.creation.torus(major_radius=major, minor_radius=minor, major_sections=64, minor_sections=6)
        ring.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, [1, 0, 0]))
        ring.apply_scale([1, 0.12, 1])
        ring.apply_transform(trimesh.transformations.rotation_matrix(np.radians(18), [0, 0, 1]))
        ring.apply_transform(trimesh.transformations.rotation_matrix(np.radians(-14), [1, 0, 0]))
        m.add(name + "_Smooth", ring)
    m.export()


ALL = {f.__name__: f for f in (ship, pad, scaffold, case, case_lid, canister, railing, lamp, kiosk, lockers, stall, trader_bot, crane, crane_load, toolbox, spool, cone, banner, planet)}

if __name__ == "__main__":
    for name in sys.argv[1:] or ALL:
        ALL[name]()
