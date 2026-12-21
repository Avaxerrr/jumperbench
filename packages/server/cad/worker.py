"""JumperBench's short-lived CadQuery worker.

One validated, declarative request on stdin. The caller supplies an isolated
working directory and resolves asset IDs to saved STEP files. Geometry uses
millimetres with the origin on the top of the board and Z pointing upward.
"""
from itertools import combinations
import json
import math
import os
from pathlib import Path
import sys

import cadquery as cq

# The server uses isolated Python (-I). Only add the packaged CAD directory,
# never the temporary working directory holding generated exports.
if sys.flags.isolated:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
from cad_features import BUILDERS
from cad_motion import check_paths

EPS = 1e-6
ORIGIN = (0, 0, 0)
UP = (0, 0, 1)


def place(shape, spec):
    angle = spec.get("angle", 0)
    if angle:
        shape = shape.rotate(ORIGIN, UP, -angle)
    return shape.translate(tuple(spec.get(k, 0) for k in "xyz"))


def primitive(f):
    work = cq.Workplane("XY")
    kind = f["shape"]
    if kind in BUILDERS:
        return orient(BUILDERS[kind](f), f)
    if kind == "box":
        work = work.rect(f["width"], f["depth"])
    elif kind == "polygon":
        work = work.polyline([tuple(p) for p in f["points"]]).close()
    elif kind == "cylinder":
        work = work.circle(f["radius"])
    elif kind == "revolve":
        # XZ local coordinates are (radius, axial offset), in millimetres.
        profile = cq.Workplane("XZ").polyline([tuple(p) for p in f["points"]]).close()
        work = profile.revolve(360, (0, 0), (0, 1))
    elif kind == "loft":
        bottom = work.polyline([tuple(p) for p in f["points"]]).close()
        top = bottom.workplane(offset=f["height"]).polyline([tuple(p) for p in f["topPoints"]]).close()
        work = top.loft(ruled=True)
    else:
        raise ValueError("Unknown feature shape")
    if kind not in ("revolve", "loft"):
        work = work.extrude(f["height"])
    edges = "%Circle" if kind == "cylinder" else "|Z"
    if f.get("fillet"):
        work = work.edges(edges).fillet(f["fillet"])
    if f.get("chamfer"):
        work = work.edges(edges).chamfer(f["chamfer"])
    return orient(work.val(), f)


def orient(shape, f):
    axis = f.get("axis", "z")
    if axis == "x":
        shape = shape.rotate(ORIGIN, (0, 1, 0), 90)
    elif axis == "y":
        shape = shape.rotate(ORIGIN, (1, 0, 0), -90)
    elif axis != "z":
        raise ValueError("Unknown feature axis")
    return place(shape, f)


def require_solid(shape):
    if shape is None or shape.isNull() or not shape.isValid():
        raise ValueError("Invalid geometry")
    solids = shape.Solids()
    if not solids or any(s.Volume() <= 0 for s in solids):
        raise ValueError("Expected one or more solids with positive volume")
    return shape


def read_step(path):
    # STEP assemblies can contain non-solid construction geometry.
    roots = cq.importers.importStep(path).vals()
    solids = [s for root in roots for s in root.Solids()]
    if not solids:
        raise ValueError("STEP import requires closed solids")
    return require_solid(cq.Compound.makeCompound(solids) if len(solids) > 1 else solids[0])


def build_body(body, assets):
    shape = read_step(assets[body["assetId"]]) if body.get("assetId") else None
    for i, f in enumerate(body["features"], 1):
        try:
            if f["shape"] == "shell":
                if shape is None or f["op"] != "cut" or len(shape.Solids()) != 1:
                    raise ValueError("Shell requires a single previous solid")
                solid = shape.Solids()[0]
                hollow = cq.Workplane(obj=solid).faces(">Z").shell(-f["thickness"]).val()
                # Rebuild the solid wrapper so subsequent Boolean operations
                # classify the interior of the new cup correctly in OCCT.
                skin, = hollow.Shells()
                shape = require_solid(cq.Solid.makeSolid(skin))
                continue
            tool = primitive(f)
            if f["op"] == "add":
                shape = shape.fuse(tool) if shape is not None else tool
            elif f["op"] == "cut":
                shape = shape.cut(tool)
            elif f["op"] == "intersect":
                shape = shape.intersect(tool)
            else:
                raise ValueError("Unknown operation")
            shape = require_solid(shape.clean())
        except Exception as e:
            raise ValueError(f'{body["id"]} feature {i} ({f["op"]} {f["shape"]}) failed. '
                             'Check dimensions, edge treatments and placement.') from e
    return place(require_solid(shape), body)


def build_case(board, case):
    w, d, h = (board[k] for k in ("caseWidth", "caseDepth", "caseHeight"))
    wall, floor, lid = (case[k] for k in ("wall", "floor", "lid"))
    standoff = board["standoff"]
    bottom = -board["thickness"] - standoff
    radius = case["cornerRadius"]

    def slab(width, depth, height, z, r):
        return primitive(dict(shape="box", width=width, depth=depth, height=height, z=z, fillet=r))

    outer = slab(w + 2 * wall, d + 2 * wall, h + floor, bottom - floor, radius)
    base = outer.cut(slab(w, d, h + 1, bottom, max(0, radius - wall)))
    cover = slab(w + 2 * wall, d + 2 * wall, lid, bottom + h, radius)
    lip = case.get("lip")
    rim = None
    if lip:
        outer_offset = lip["gap"]
        inner_offset = outer_offset + lip["width"]
        lip_bottom = bottom + h - lip["height"]

        def inset(offset):
            return slab(w - 2*offset, d - 2*offset, lip["height"], lip_bottom,
                        max(0, radius - wall - offset))

        rim = inset(outer_offset).cut(inset(inner_offset))
    for index, screw in enumerate(case.get("retention", []), 1):
        x, y, r = screw["x"], screw["y"], screw["radius"]
        if abs(x) + r > w/2 or abs(y) + r > d/2:
            raise ValueError(f"Retention boss {index} extends outside case interior")
        center = x, y, bottom
        # Cut pilot after union so neighboring wall material cannot fill the bore.
        base = base.fuse(cq.Solid.makeCylinder(r, h, center))
        base = base.cut(cq.Solid.makeCylinder(screw["holeRadius"], h, center))
        cover = cover.cut(cq.Solid.makeCylinder(screw["clearanceRadius"], lid, (x, y, bottom+h)))
        if rim is not None:
            # Square relief keeps the ends of the locating lip full-width.
            # A round relief near the wall can leave a thin crescent at a boss.
            reach = r + lip["gap"]
            rim = rim.cut(cq.Solid.makeBox(2*reach, 2*reach, h, (x-reach, y-reach, bottom)))
    if rim is not None:
        cover = cover.fuse(rim)
    for index, post in enumerate(case["posts"], 1):
        if abs(post["x"]) + post["radius"] > w/2 or abs(post["y"]) + post["radius"] > d/2:
            raise ValueError(f"Post {index} extends outside the enclosure interior")
        if standoff <= 0:
            raise ValueError("Increase standoff before adding posts")
        pt = (post["x"], post["y"], bottom)
        boss = cq.Solid.makeCylinder(post["radius"], standoff, pt)
        if post["holeRadius"]:
            boss = boss.cut(cq.Solid.makeCylinder(post["holeRadius"], standoff, pt))
        base = base.fuse(boss)
    for i, f in enumerate(case["openings"], 1):
        tool = primitive(f)
        changed = False
        for name, part in (("base", base), ("lid", cover)):
            result = part.cut(tool)
            if part.Volume() - result.Volume() > EPS:
                changed = True
                if name == "base":
                    base = result
                else:
                    cover = result
        if not changed:
            raise ValueError(f"Case opening {i} misses both base and lid")
    return require_solid(base.clean()), require_solid(cover.clean())


def bounds(shape):
    box = shape.BoundingBox()
    return {suffix: [getattr(box, axis + attr) for axis in "xyz"]
            for suffix, attr in (("min", "min"), ("max", "max"), ("size", "len"))}


def describe(shape):
    return dict(bounds=bounds(shape), solids=len(shape.Solids()), volume=shape.Volume())


def build_scene(request):
    board = request["board"]
    plate = primitive(dict(shape="box", width=board["width"], depth=board["depth"],
                           height=board["thickness"], z=-board["thickness"]))
    shapes = {"perfboard": plate}
    specs = {"perfboard": {"role": "reference", "color": "#278665"}}
    for body in request["bodies"]:
        key = body["id"]
        if key in shapes or key in ("case-base", "case-lid"):
            raise ValueError(f"Duplicate or reserved id {key}")
        shapes[key] = build_body(body, request.get("assets", {}))
        specs[key] = body
    case = request.get("enclosure")
    if case:
        shapes["case-base"], shapes["case-lid"] = build_case(board, case)
        specs["case-base"] = dict(role="printable", color="#759bbc")
        specs["case-lid"] = dict(role="printable", color="#a5c8e4")
    return shapes, specs


def measure(a, b):
    distance = a.distance(b)
    overlap = 0
    if distance <= EPS:
        common = a.intersect(b)
        overlap = sum(s.Volume() for s in common.Solids())
    return dict(distance=distance, overlapVolume=overlap)


def bounds_gap(a, b):
    return math.hypot(*(max(0, a["min"][i] - b["max"][i], b["min"][i] - a["max"][i])
                        for i in range(3)))


def bearing_contact(a, b, records):
    if {a, b} == {"case-base", "case-lid"}:
        return True
    if "perfboard" not in (a, b):
        return False
    key = b if a == "perfboard" else a
    if key == "case-base":
        return True
    # A component sitting on the top face is intentional. Avoid suppressing
    # a clearance warning for a component touching an edge or underside.
    return abs(records[key]["bounds"]["min"][2]) < EPS


def sample_walls(shape, target):
    """Probe along inward normals. Only use intersections inside trimmed faces."""
    from OCP.gp import gp_Dir, gp_Lin
    from OCP.IntCurvesFace import IntCurvesFace_ShapeIntersector
    from OCP.IntCurveSurface import IntCurveSurface_In, IntCurveSurface_Out
    from OCP.TopAbs import TopAbs_IN

    faces = shape.Faces()
    if len(faces) > 150:
        return 0, None
    ray = IntCurvesFace_ShapeIntersector()
    ray.Load(shape.wrapped, EPS)
    count, thinnest = 0, None
    for face in faces:
        if face.geomType() not in ("PLANE", "CYLINDER"):
            continue
        u0, u1, v0, v1 = face.uvBounds()
        for x, y in ((0.5, 0.5), (0.25, 0.5), (0.75, 0.5), (0.5, 0.25), (0.5, 0.75)):
            normal, start = face.normalAt(u0 + x*(u1-u0), v0 + y*(v1-v0))
            ray.Perform(gp_Lin(start.toPnt(), gp_Dir(*(-normal).toTuple())), -EPS, target)
            if not ray.IsDone():
                continue
            hits = [i for i in range(1, ray.NbPnt()+1) if ray.State(i) == TopAbs_IN]
            if not any(ray.Face(i).IsSame(face.wrapped) and abs(ray.WParameter(i)) <= EPS
                       and ray.Transition(i) == IntCurveSurface_In for i in hits):
                continue
            count += 1
            for i in hits:
                distance = ray.WParameter(i)
                if (ray.Transition(i) == IntCurveSurface_Out and EPS < distance < target - EPS
                        and (thinnest is None or distance < thinnest[0])):
                    thinnest = distance, start.toTuple()
    return count, thinnest


def check(request, shapes, specs, records):
    issues = []
    gap = request.get("clearance", 0)
    wall = request.get("minWall", 0)

    def note(level, code, ids, text):
        issues.append(dict(severity=level, ids=list(ids), code=code, message=text))

    note("info", "scope", ["perfboard"],
         "Checks use the supplied solids and a solid board envelope. Drills, wiring, solder and cables "
         "are not inferred. Wall limits check case dimensions, posts and overall part sizes. "
         "Surface samples are advisory, limited to planar and cylindrical faces on parts with "
         "at most 150 faces. They cannot establish a global minimum.")
    estimated = [k for k, body in specs.items()
                 if body.get("accuracy") in ("estimated", "reconstructed")]
    if estimated:
        note("warning", "unconfirmed", estimated,
             "Check estimated and reconstructed geometry against the hardware before printing.")
    case = request.get("enclosure")
    if case and wall:
        for key, k in (("wall", "case-base"), ("floor", "case-base"), ("lid", "case-lid")):
            if case[key] < wall:
                note("error", "thin-wall", [k], f"Case {key} below {wall:g} mm.")
        if case.get("lip") and case["lip"]["width"] < wall:
            note("error", "thin-wall", ["case-lid"], f"Locating lip below {wall:g} mm.")
        for index, boss in enumerate(case.get("retention", []), 1):
            if boss["radius"] - boss["holeRadius"] + EPS < wall:
                note("error", "thin-wall", ["case-base"], f"Retention boss {index} below {wall:g} mm.")
        for index, post in enumerate(case["posts"], 1):
            if post["radius"] - post["holeRadius"] + EPS < wall:
                note("error", "thin-wall", ["case-base"], f"Post {index} wall below {wall:g} mm.")
    for k, info in records.items():
        if info["role"] != "printable":
            continue
        if info["solids"] > 1:
            note("warning", "multiple-solids", [k], f"{k} contains {info['solids']} separate solids.")
        if k not in ("case-base", "case-lid") and wall and min(info["bounds"]["size"]) + EPS < wall:
            note("error", "thin-wall", [k], f"{k} overall thickness below {wall:g} mm.")
        if wall:
            count, thin = sample_walls(shapes[k], wall)
            info["wallSamples"] = count
            if thin:
                distance, point = thin
                where = ", ".join(f"{v:.4g}" for v in point)
                note("warning", "sampled-wall", [k],
                     f"{k} sample at ({where}) measures {distance:.4g} mm against {wall:g} mm target.")
            elif not count:
                note("info", "wall-unsampled", [k], f"No usable wall samples for {k}.")
    for a, b in combinations(shapes, 2):
        if bounds_gap(records[a]["bounds"], records[b]["bounds"]) > gap + EPS:
            continue
        result = measure(shapes[a], shapes[b])
        volume, distance = result["overlapVolume"], result["distance"]
        if volume > EPS:
            note("error", "interference", [a, b],
                 f"{a} and {b} overlap by {volume:.5g} mm³.")
        elif gap and distance + EPS < gap:
            if distance < EPS and bearing_contact(a, b, records):
                continue
            note("warning", "clearance", [a, b],
                 f"{a} and {b} are {distance:.5g} mm apart (target {gap:g} mm). Check intended contacts.")
    return issues


def write_mesh(shape, filename, preview):
    tolerance, angle = (0.07, 0.22) if preview else (0.015, 0.1)
    if not shape.exportStl(filename, tolerance=tolerance, angularTolerance=angle,
                           ascii=False, relative=False):
        raise ValueError("STL tessellation failed")


def mesh_triangles(path):
    """Read CadQuery's own binary STL, in millimetres."""
    import numpy as np
    dtype = np.dtype([("normal", "<3f4"), ("points", "<9f4"), ("attr", "<u2")])
    records = np.fromfile(path, offset=84, dtype=dtype)
    if not len(records):
        raise ValueError("No triangles in output mesh")
    return records["points"].reshape(-1, 3, 3)


def indexed_mesh(path):
    """Weld common face boundaries and check opposite edge pairing for slicing."""
    import numpy as np
    points = mesh_triangles(path).reshape(-1, 3)
    vertices, indices = np.unique(points, axis=0, return_inverse=True)
    triangles = indices.reshape(-1, 3)
    edges = np.concatenate((triangles[:, :2], triangles[:, 1:], triangles[:, [2, 0]]))
    forward = edges[:, 0] * len(vertices) + edges[:, 1]
    reverse = edges[:, 1] * len(vertices) + edges[:, 0]
    if (len(np.unique(forward)) != len(forward)
            or not np.array_equal(np.sort(forward), np.sort(reverse))
            or np.any(forward == reverse)):
        raise ValueError("Mesh does not have closed, consistently oriented edge pairs. "
                         "Check for coincident surfaces or thin features.")
    return vertices, triangles


def write_3mf(path, vertices, triangles):
    # Reuse the checked STL mesh. CadQuery's default writer emits a separate
    # vertex per adjacent face, losing shared edges at the seams.
    from zipfile import ZipFile, ZIP_DEFLATED
    with ZipFile(path, "w", compression=ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml",
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>'
            '</Types>')
        archive.writestr("_rels/.rels",
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="model1" Target="/3D/3dmodel.model" '
            'Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
        with archive.open("3D/3dmodel.model", "w") as xml:
            xml.write(b'<model unit="millimeter" xml:lang="en-US" '
                      b'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">'
                      b'<resources><object id="1" type="model"><mesh><vertices>')
            for x, y, z in vertices:
                xml.write(f'<vertex x="{x:.9g}" y="{y:.9g}" z="{z:.9g}"/>'.encode())
            xml.write(b'</vertices><triangles>')
            for a, b, c in triangles:
                xml.write(f'<triangle v1="{a}" v2="{b}" v3="{c}"/>'.encode())
            xml.write(b'</triangles></mesh></object></resources><build><item objectid="1"/></build></model>')


def export_part(shape, stem, formats, preview):
    files = []
    if "step" in formats:
        f = stem + ".step"
        cq.exporters.export(shape, f)
        if not Path(f).stat().st_size:
            raise ValueError("Empty STEP export")
        files.append(f)
    if "stl" in formats or "3mf" in formats:
        f = stem + ".stl"
        write_mesh(shape, f, preview)
        if not preview:
            mesh = indexed_mesh(f)
            if "3mf" in formats:
                write_3mf(stem + ".3mf", *mesh)
                files.append(stem + ".3mf")
        if "stl" in formats:
            files.append(f)
        else:
            Path(f).unlink()
    return files


def render(shapes, specs, ids, view):
    """Orthographic CPU rasterizer for agents, including headless machines."""
    from PIL import Image, ImageColor
    import numpy as np
    width, height = 960, 720
    x, y, z = {
        "iso": ((1, 1, 0), (-1, 1, 2), (1, -1, 1)),
        "top": ((1, 0, 0), (0, 1, 0), (0, 0, 1)),
        "front": ((1, 0, 0), (0, 0, 1), (0, -1, 0)),
        "side": ((0, 1, 0), (0, 0, 1), (1, 0, 0)),
    }[view]
    axes = np.array((x, y, z), dtype=float).T
    axes /= np.linalg.norm(axes, axis=0)
    axes[:, 1] *= -1
    triangles = []
    colors = []
    for key in ids:
        write_mesh(shapes[key], "render.tmp.stl", True)
        mesh = mesh_triangles("render.tmp.stl") @ axes
        color = specs[key].get("color") or (
            "#e2a544" if specs[key]["role"] == "printable" else "#4f89b7")
        colors.append(np.tile(ImageColor.getrgb(color), (len(mesh), 1)))
        triangles.append(mesh)
    Path("render.tmp.stl").unlink()
    faces = np.concatenate(triangles)
    colors = np.concatenate(colors)
    lower = faces.min(axis=(0, 1))
    upper = faces.max(axis=(0, 1))
    faces -= (lower + upper) / 2
    faces *= 0.92 * min(np.array([width, height]) / (upper - lower)[:2])
    faces += np.array([width / 2, height / 2, 0])
    normal = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])
    # Projection above inverts screen Y, so negative Z means facing the camera.
    front = normal[:, 2] < -1e-10
    normal = normal[front]
    normal /= np.linalg.norm(normal, axis=1)[:, None]
    diffuse = np.clip(normal @ np.array([0.4, 0.65, -0.64]), 0, 1)
    shades = colors[front] * (0.46 + 0.54 * diffuse[:, None])
    image = np.full((height, width, 3), [238, 242, 248], dtype=np.uint8)
    depth = np.full((height, width), -np.inf)
    for face, shade in zip(faces[front], shades):
        left, top = np.ceil(face[:, :2].min(axis=0)).astype(int)
        right, bottom = np.floor(face[:, :2].max(axis=0)).astype(int) + 1
        if left >= right or top >= bottom:
            continue
        a, b, c = face
        u, v = b - a, c - a
        area = u[0] * v[1] - v[0] * u[1]
        dx = np.arange(left, right) - a[0]
        dy = np.arange(top, bottom)[:, None] - a[1]
        m = (v[1] * dx - v[0] * dy) / area
        n = (u[0] * dy - u[1] * dx) / area
        zi = a[2] + m * u[2] + n * v[2]
        region = depth[top:bottom, left:right]
        visible = (m >= -EPS) & (n >= -EPS) & (m + n <= 1 + EPS) & (zi > region)
        region[visible] = zi[visible]
        image[top:bottom, left:right][visible] = shade
    Image.fromarray(image).save("assembly.png")


def run(request):
    action = request["action"]
    if action == "import":
        path, = request["assets"].values()
        return describe(read_step(path))
    shapes, specs = build_scene(request)
    ids = request.get("ids") or []
    for key in ids:
        if key not in shapes:
            raise ValueError(f"Unknown body {key}")
    if action == "measure":
        if len(ids) != 2 or ids[0] == ids[1]:
            raise ValueError("Select two distinct body IDs")
        return dict(ids=ids, **measure(shapes[ids[0]], shapes[ids[1]]))
    if action == "render":
        render(shapes, specs, ids or list(shapes), request.get("view", "iso"))
        return dict(files=[dict(id="assembly", file="assembly.png")])
    records = {k: dict(id=k, role=specs[k]["role"], **describe(s)) for k, s in shapes.items()}
    issues = check(request, shapes, specs, records)
    probes = check_paths(request.get("probes", []), shapes, records, issues, orient, bounds, bounds_gap, measure)
    errors = {k for issue in issues if issue["severity"] == "error" for k in issue["ids"]}
    report = dict(bodies=list(records.values()), issues=issues, valid=not errors, files=[], probes=probes)
    if action == "validate":
        return report
    if action == "preview":
        ids = ids or [k for k in shapes if k != "perfboard"]
        formats = ["stl"]
    elif action == "export":
        ids = ids or [k for k in shapes if specs[k]["role"] == "printable"]
        if not ids:
            raise ValueError("No printable bodies. Select reference IDs explicitly to export them.")
        if errors.intersection(ids):
            return report
        formats = request.get("formats") or ["stl"]
        if not set(formats).issubset({"stl", "step", "3mf"}):
            raise ValueError("Unrecognized output format")
    else:
        raise ValueError("Unknown worker action")
    for index, key in enumerate(ids):
        for filename in export_part(shapes[key], f"part-{index}", formats, action == "preview"):
            report["files"].append(dict(id=key, file=filename))
    return report


def main():
    # Route native library diagnostics to stderr. Stdout is one UTF-8 JSON response.
    output = os.dup(1)
    os.dup2(2, 1)
    try:
        request = json.loads(sys.stdin.buffer.read().decode("utf-8"))
        response = json.dumps(run(request), ensure_ascii=True, allow_nan=False)
    except Exception as exc:
        message = str(exc)[:400] if isinstance(exc, ValueError) else (
            "Could not construct geometry. Check the STEP solid, dimensions, openings and edge radii.")
        response = json.dumps(dict(error=message), ensure_ascii=True)
    with os.fdopen(output, "wb") as stream:
        stream.write(response.encode("ascii"))


if __name__ == "__main__":
    main()
