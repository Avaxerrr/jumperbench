"""Continuous translation checks for mechanical access and travel."""
import math

import cadquery as cq
from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.BRepPrimAPI import BRepPrimAPI_MakePrism
from OCP.gp import gp_Vec

EPS = 1e-6


def travel(probe):
    d = probe["distance"]
    yaw = math.radians(probe.get("angle", 0))
    dx, dy = d * math.cos(yaw), -d * math.sin(yaw)
    return {"x": (dx, dy, 0), "y": (-dy, dx, 0), "z": (0, 0, d)}[probe.get("axis", "z")]


def access_path(probe, orient):
    """Sweep a circular or rectangular cross section, preserving its end face."""
    corridor = cq.Workplane("XY")
    if "radius" in probe:
        corridor = corridor.circle(probe["radius"])
    else:
        corridor = corridor.rect(probe["width"], probe["depth"])
    solid = corridor.extrude(probe["distance"])
    end_face = solid.faces(">Z" if probe["distance"] > 0 else "<Z")
    return orient(solid.val(), probe), orient(end_face.val(), probe), "corridor"


def solid_sweep(part, delta):
    """Union the initial body with the prisms of all its forward-facing faces.

    This is exact when all curved faces are cylinders parallel to the motion.
    Other bodies get a conservative swept bounding box, never sparse samples.
    """
    # Prism construction can modify shared OCC edges. Preserve the original
    # solid for subsequent STL export and measurements.
    part = part.copy()
    vector = cq.Vector(*delta)
    unit = vector.normalized()
    prisms = []
    faces = part.Faces()
    if len(faces) <= 200:
        for face in faces:
            kind = face.geomType()
            if kind == "CYLINDER":
                axis = BRepAdaptor_Surface(face.wrapped).Cylinder().Axis().Direction()
                if abs(unit.dot(cq.Vector(*axis.Coord()))) > 1 - 1e-12:
                    continue
            if kind != "PLANE":
                break
            if face.normalAt().dot(unit) > 1e-12:
                prism = BRepPrimAPI_MakePrism(face.wrapped, gp_Vec(*delta))
                prisms.append(cq.Shape.cast(prism.Shape()))
        else:
            if prisms:
                path = part.fuse(*prisms).clean()
                if not path.isValid() or not path.Solids() or path.Volume() + EPS < part.Volume():
                    raise ValueError("Could not create a valid motion sweep")
                return path, "solid-sweep"
    box = part.BoundingBox()
    lower = [v + min(0, d) for v, d in zip((box.xmin, box.ymin, box.zmin), delta)]
    size = [v + abs(d) for v, d in zip((box.xlen, box.ylen, box.zlen), delta)]
    return cq.Solid.makeBox(*size, tuple(lower)), "bounds"


def check_paths(probes, shapes, records, issues, orient, bounds, bounds_gap, measure):
    results = []
    for p in probes:
        moving = p.get("movingId")
        host = moving or p.get("attachedTo")
        ignored = set(p.get("ignore", []))
        if host:
            ignored.add(host)

        def note(level, code, other, text):
            ids = list(dict.fromkeys(k for k in (host, other) if k))
            issues.append(dict(severity=level, ids=ids, code=code, message=f'{p["kind"]} {p["id"]}: {text}'))

        if moving:
            delta = travel(p)
            path, method = solid_sweep(shapes[moving], delta)
            end = shapes[moving].translate(delta)
            if method == "bounds":
                note("warning", "motion-envelope", None, "Using conservative swept bounds. Verify possible false positives.")
        else:
            path, end, method = access_path(p, orient)
        box = bounds(path)
        result = dict(id=p["id"], kind=p["kind"], method=method, distance=p["distance"],
                      obstructions=[], clear=True, checks=0)
        clearance = p.get("clearance", 0)
        target = p.get("reachId")
        if target:
            gap = end.distance(shapes[target])
            result.update(reachId=target, reachGap=gap)
            if gap > p.get("reachTolerance", 0) + EPS:
                result["clear"] = False
                note("error", "unreachable", target, f"End of travel falls {gap:.5g} mm from {target}.")
        # Sort by lower bound so nearest-gap diagnostics need few kernel calls.
        candidates = [(bounds_gap(box, rec["bounds"]), key) for key, rec in records.items()
                      if key not in ignored]
        for lower, key in sorted(candidates):
            if lower > max(clearance, result.get("closestGap", math.inf)) + EPS:
                break
            result["checks"] += 1
            contact = measure(path, shapes[key])
            gap, volume = contact["distance"], contact["overlapVolume"]
            if gap < result.get("closestGap", math.inf):
                result.update(closestId=key, closestGap=gap)
            if volume > EPS or (key != target and gap + EPS < clearance):
                result["clear"] = False
                result["obstructions"].append(dict(id=key, **contact))
                detail = (f"overlap {volume:.5g} mm³" if volume > EPS
                          else f"gap {gap:.5g} mm below {clearance:g} mm")
                note("error", "blocked-path", key, f"Blocked by {key} ({detail}).")
        results.append(result)
    return results
