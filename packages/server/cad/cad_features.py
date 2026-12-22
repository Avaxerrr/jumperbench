"""Parametric mechanical features in local XY, extruded or swept along Z."""
import math

import cadquery as cq


def sweep(f):
    points = [cq.Vector(*point) for point in f["path"]]
    spine = cq.Edge.makeLine(*points) if len(points) == 2 else cq.Edge.makeSpline(points)
    start = cq.Plane(points[0], normal=spine.tangentAt(0))
    return cq.Workplane(start).circle(f["radius"]).sweep(spine).val()


def spline(f):
    curve = cq.Edge.makeSpline([cq.Vector(x, y, 0) for x, y in f["points"]], periodic=True)
    return cq.Solid.extrudeLinear(cq.Wire.assembleEdges([curve]), [], (0, 0, f["height"]))


def thread(f):
    """Single-start right-hand truncated V ridge with short end runouts."""
    major, pitch, height = f["radius"], f["pitch"], f["height"]
    minor = major - 0.56 * pitch
    path = cq.Wire.makeHelix(pitch, height - pitch, minor, center=(0, 0, pitch/2))
    # Deliberately overlap the shaft. Tangent sweeps alone leave open seams.
    root = minor - pitch * 0.08
    section = [(root, 0.1 * pitch), (major, 0.43 * pitch),
               (major, 0.57 * pitch), (root, 0.9 * pitch)]
    ridge = cq.Workplane("XZ").polyline(section).close().sweep(path, isFrenet=True).val()
    return cq.Solid.makeCylinder(minor, height).fuse(ridge)


def fastener(f):
    shank = cq.Solid.makeCylinder(f["radius"], f["height"])
    cap = (cq.Workplane("XY", origin=(0, 0, f["height"]))
           .polygon(6, 2 * f["headRadius"]).extrude(f["headHeight"]).val())
    return shank.fuse(cap)


def hinge(f):
    height, radius, t = f["height"], f["radius"], f["thickness"]
    barrel = cq.Solid.makeCylinder(radius, height)
    leaf = cq.Solid.makeBox(radius + f["width"], t, height, (0, -t/2, 0))
    return barrel.fuse(leaf).cut(cq.Solid.makeCylinder(f["holeRadius"], height))


def snap(f):
    width, depth, h, barb = f["width"], f["depth"], f["height"], f["thickness"]
    end, top = depth/2, h - 2*barb
    profile = [(-end, 0), (end, 0), (end, top), (end+barb, top), (end, h), (-end, h)]
    return cq.Workplane("YZ", origin=(-width/2, 0, 0)).polyline(profile).close().extrude(width).val()


def gear(f):
    """Approximate a 20-degree full-depth spur gear with segmented involute flanks."""
    module, n = f["module"], f["teeth"]
    pitch = module * n / 2
    base = pitch * math.cos(math.radians(20))
    root, tip = pitch - 1.25 * module, pitch + module

    def involute(radius):
        t = math.sqrt(max(0, (radius/base)**2 - 1))
        return t - math.atan(t)

    mid = math.pi / (2*n) + involute(pitch)
    start = max(root, base)
    flank = []
    for step in range(9):
        radius = start + step * (tip-start)/8
        flank.append((radius, mid - involute(radius)))
    if root < base:
        flank.insert(0, (root, mid))
    points = []

    def point(radius, angle):
        points.append((radius*math.cos(angle), radius*math.sin(angle), 0))

    for i in range(n):
        alpha = 2 * math.pi * i / n
        for radius, angle in flank:
            point(radius, alpha - angle)
        point(tip, alpha)
        for radius, angle in reversed(flank):
            point(radius, alpha + angle)
        point(root, alpha + math.pi/n)
    outer = cq.Wire.makePolygon(points, close=True)
    holes = []
    if f["holeRadius"]:
        holes.append(cq.Wire.makeCircle(f["holeRadius"], (0, 0, 0), (0, 0, 1)))
    return cq.Solid.extrudeLinear(outer, holes, (0, 0, f["height"]))


BUILDERS = {
    "sweep": sweep, "spline": spline, "thread": thread, "fastener": fastener,
    "hinge": hinge, "snap": snap, "gear": gear,
}
