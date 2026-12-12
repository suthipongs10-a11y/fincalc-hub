"""Cargo Bay set, modelled on art/concept/02-Cargo-Bay.jpg.

Usage: python3 art/cargo.py [names...]
The crane claw is its own model (it travels along the gantry beam).
"""
import sys

import numpy as np
import trimesh

from models import Model, box, cyl, frustum, hull, rbox, rot_y

ORANGE = "Orange_F07A22"
GREY = "Grey_8E949C_Metal"
DARK = "Dark_3A3F4B_Metal"
BLACK = "Black_22252D_Metal"
YELLOW = "Yellow_F2B21E"
CONCRETE = "Concrete_9A9C9E"
CYAN = "GlowCyan_5ADCFF_Neon"
GREEN = "GlowGreen_5CFF8A_Neon"
TINT = "Tint_C8552E"  # the game recolors this part per copy


def cargo():
    """Ribbed shipping container, long side along Z, doors at -Z."""
    m = Model("cargo")
    m.add(TINT, box([5.6, 5.6, 13.6], [0, 3, 0]))
    for i in range(13):
        z = -6 + i
        for a in (-1, 1):
            m.add(TINT, box([0.3, 5.0, 0.5], [a * 2.9, 3, z]))
        m.add(TINT, box([5.0, 0.3, 0.5], [0, 5.9, z]))
    for a in (-1, 1):
        for b in (-1, 1):
            m.add(DARK, box([0.5, 6, 0.5], [a * 2.8, 3, b * 6.8]))
            m.add(DARK, box([0.5, 0.5, 14], [a * 2.8, 0.25 + (b + 1) * 2.75, 0]))
        for y in (0.25, 5.75):
            m.add(DARK, box([6.1, 0.5, 0.5], [0, y, a * 6.8]))
        m.add(GREY, cyl([a * 0.9, 0.7, -6.95], [a * 0.9, 5.3, -6.95], 0.1, 6), box([0.7, 0.3, 0.2], [a * 0.9, 2.6, -7.0]))
    m.add(DARK, box([0.12, 5.0, 0.12], [0, 3, -6.86]))
    m.export()


def claw():
    """Trolley, cable and a three-finger claw; top of the trolley rides under the beam."""
    m = Model("claw")
    m.add(DARK, rbox([3.0, 1.2, 3.0], [0, 6.0, 0], 0.2), cyl([0, 5.4, 0], [0, 3.6, 0], 0.14, 6))
    m.add(YELLOW, rbox([2.2, 0.5, 2.2], [0, 6.75, 0], 0.1), rbox([1.6, 1.3, 1.6], [0, 3.0, 0], 0.25))
    for k in range(3):
        upper = hull([[0.5, 3.2, -0.3], [0.5, 3.2, 0.3], [0.9, 2.4, -0.3], [0.9, 2.4, 0.3], [2.1, 1.9, -0.25], [2.1, 1.9, 0.25], [1.7, 1.3, -0.25], [1.7, 1.3, 0.25]])
        lower = hull([[2.1, 1.9, -0.25], [2.1, 1.9, 0.25], [1.7, 1.3, -0.25], [1.7, 1.3, 0.25], [1.0, 0.0, -0.15], [1.0, 0.0, 0.15], [1.4, 0.2, -0.15], [1.4, 0.2, 0.15]])
        joint = cyl([1.9, 1.6, -0.35], [1.9, 1.6, 0.35], 0.3, 8)
        m.add(YELLOW, rot_y(upper, 120 * k), rot_y(lower, 120 * k))
        m.add(DARK, rot_y(joint, 120 * k))
    m.export()


def forklift():
    """Tipped over on its side."""
    parts = [
        (YELLOW, rbox([3.4, 2.4, 5.4], [0, 2.0, 0.6], 0.3)),
        (DARK, rbox([3.0, 1.0, 2.0], [0, 3.4, 2.2], 0.15)),
        (BLACK, rbox([1.4, 1.2, 1.2], [0, 3.6, 0.3], 0.15)),
        (GREY, box([2.6, 0.25, 4.2], [0, 0.45, -5.2])),
    ]
    for a in (-1, 1):
        parts += [
            (DARK, box([0.25, 3.2, 0.25], [a * 1.4, 4.8, -1.0])),
            (DARK, box([0.25, 3.2, 0.25], [a * 1.4, 4.8, 2.4])),
            (DARK, box([0.3, 6.0, 0.4], [a * 1.1, 3.4, -2.6])),
            (GREY, box([0.5, 0.25, 4.4], [a * 0.9, 0.5, -5.0])),
            (BLACK, cyl([a * 1.5, 0.9, -1.2], [a * 2.1, 0.9, -1.2], 0.9, 12)),
            (BLACK, cyl([a * 1.5, 0.9, 2.4], [a * 2.1, 0.9, 2.4], 0.9, 12)),
        ]
    parts += [(DARK, box([3.2, 0.25, 3.8], [0, 6.4, 0.7])), (DARK, box([2.6, 0.3, 0.3], [0, 6.2, -2.6])), (DARK, box([2.6, 0.8, 0.3], [0, 1.2, -2.85]))]
    tip = trimesh.transformations.rotation_matrix(np.radians(84), [0, 0, 1])
    low = 0.0
    for _, mesh in parts:
        mesh.apply_transform(tip)
        low = min(low, mesh.bounds[0][1])
    m = Model("forklift")
    for name, mesh in parts:
        mesh.apply_translation([0, -low, 0])
        m.add(name, mesh)
    m.export()


def barrier():
    m = Model("barrier")
    m.add(CONCRETE, hull([[a * 4, y, b * w] for a in (-1, 1) for y, w in ((0, 1.3), (1.2, 1.3), (3.2, 0.6)) for b in (-1, 1)]))
    for i in range(8):
        stripe = box([0.5, 1.0, 2.66], [0, 0.7, 0])
        stripe.apply_transform(trimesh.transformations.rotation_matrix(np.radians(-35), [0, 0, 1], [0, 0.7, 0]))
        stripe.apply_translation([-3.5 + i, 0, 0])
        m.add(YELLOW if i % 2 == 0 else BLACK, stripe)
    m.add(CONCRETE, box([8.02, 0.25, 2.7], [0, 1.3, 0]), box([8.02, 0.22, 2.7], [0, 0.11, 0]))
    m.export()


def pedestal():
    m = Model("pedestal")
    m.add(GREY, rbox([4.4, 0.9, 4.4], [0, 0.45, 0], 0.2))
    for a in (-1, 1):
        for b in (-1, 1):
            m.add(ORANGE, rbox([1.3, 1.2, 1.3], [a * 1.9, 0.6, b * 1.9], 0.2))
    m.add(CYAN, box([2.6, 0.12, 2.6], [0, 0.96, 0]), box([1.6, 0.3, 0.12], [0, 0.45, -2.22]))
    m.export()


def beacon():
    m = Model("beacon")
    for k in range(3):
        m.add(DARK, rot_y(hull([[0, 1.1, 0.2], [0, 1.1, -0.2], [1.3, 0, 0.3], [1.3, 0, -0.3], [1.0, 0.25, 0.3], [1.0, 0.25, -0.3], [0, 0.7, 0.2], [0, 0.7, -0.2]]), 120 * k))
    m.add(DARK, cyl([0, 0.7, 0], [0, 3.2, 0], 0.16, 8), rbox([0.9, 0.25, 0.9], [0, 3.3, 0], 0.08), rbox([0.9, 0.3, 0.9], [0, 4.45, 0], 0.1))
    m.add(GREEN, rbox([0.7, 0.95, 0.7], [0, 3.85, 0], 0.12))
    m.export()


ALL = {f.__name__: f for f in (cargo, claw, forklift, barrier, pedestal, beacon)}

if __name__ == "__main__":
    for name in sys.argv[1:] or ALL:
        ALL[name]()
