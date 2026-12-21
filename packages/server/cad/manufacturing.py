"""Slice isolated binary STL exports for review. Never streams machine instructions."""
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageDraw
import shapely as sh


# Starting assumptions for planning, not manufacturer calibration data.
MATERIALS = {
    "pla": dict(density=1.24, shrinkage=0.3),
    "petg": dict(density=1.27, shrinkage=0.5),
    "abs": dict(density=1.04, shrinkage=0.8),
}
DEFAULTS = dict(engine="auto", orientation="auto", bed=[220, 220, 250],
                nozzle=0.4, layerHeight=0.2, filamentDiameter=1.75, tolerance=0.2,
                infill=20, speed=50, overhangAngle=45, supports=False, perimeters=2)
LIMITS = dict(nozzle=(0.1, 2), layerHeight=(0.03, 1), filamentDiameter=(1, 4),
              density=(0.1, 10), shrinkage=(0, 10), tolerance=(0, 10), infill=(0, 100),
              speed=(1, 500), overhangAngle=(0, 89), perimeters=(1, 20))
# Mapping into build coordinates. Every transform is a rotation, never a reflection.
UP = {"+z": (1, 2, 3), "-z": (1, -2, -3), "+x": (-3, 2, 1),
      "-x": (3, 2, -1), "+y": (1, -3, 2), "-y": (1, 3, -2)}
STL = np.dtype([("normal", "<3f4"), ("points", "<9f4"), ("attribute", "<u2")])
EPS = 1e-6


def number(value, low, high):
    return type(value) in (int, float) and low <= value <= high


def profile_for(opts):
    if not isinstance(opts, dict) or not opts.keys() <= DEFAULTS.keys() | LIMITS.keys() | {"preset"}:
        raise ValueError("Unknown print profile field")
    preset = opts.get("preset", "pla")
    if not isinstance(preset, str) or preset not in MATERIALS:
        raise ValueError("Choose a pla, petg or abs print preset")
    p = dict(preset=preset, **DEFAULTS, **MATERIALS[preset])
    p.update(opts)
    if p["orientation"] not in ("auto", *UP) or p["engine"] not in ("auto", "builtin", "prusa"):
        raise ValueError("Unknown print orientation or slicing engine")
    if type(p["supports"]) is not bool or type(p["perimeters"]) is not int:
        raise ValueError("Supports must be boolean and perimeters must be an integer")
    if not isinstance(p["bed"], list) or len(p["bed"]) != 3 or not all(number(x, 10, 2000) for x in p["bed"]):
        raise ValueError("Expected width, depth, height of the build volume in mm (10 to 2000)")
    for key, (low, high) in LIMITS.items():
        if not number(p[key], low, high):
            raise ValueError(f"{key} must be between {low} and {high}")
    if p["layerHeight"] > p["nozzle"] * 0.8 + EPS:
        raise ValueError("Layer height exceeds 80% of nozzle diameter")
    return p


def read_mesh(path):
    if not path.is_absolute() or path.suffix.lower() != ".stl" or not path.is_file():
        raise ValueError("Expected a binary STL from the CAD worker")
    size = path.stat().st_size
    with path.open("rb") as file:
        header = file.read(84)
        count = int.from_bytes(header[80:84], "little")
        if count < 4 or size != 84 + 50 * count or count > 670000:
            raise ValueError("Invalid or oversized binary STL")
        points = np.fromfile(file, dtype=STL)["points"].reshape(-1, 3, 3).astype(float)
    if not np.isfinite(points).all() or np.abs(points).max() > 1e6:
        raise ValueError("Non-finite or out-of-range STL coordinates")
    vertices, inverse = np.unique(points.reshape(-1, 3), axis=0, return_inverse=True)
    indices = inverse.reshape(-1, 3)
    adjacent = np.roll(indices, -1, axis=1)
    edges = (indices * len(vertices) + adjacent).ravel()
    if (len(np.unique(edges)) != len(edges) or np.any(indices == adjacent)
            or not np.array_equal(np.sort(edges), np.sort((adjacent * len(vertices) + indices).ravel()))):
        raise ValueError("STL mesh must have closed, consistently oriented edge pairs")
    points -= vertices.min(axis=0)
    areas = area_vectors(points)
    if np.linalg.norm(areas, axis=1).min() <= 1e-14 or (points[:, 0] * areas).sum() <= 0:
        raise ValueError("Degenerate or inverted mesh")
    return points


def area_vectors(triangles):
    return np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0]) / 2


def orient(mesh, orientation, turn):
    axes = np.array(UP[orientation])
    if turn:
        axes = axes[[1, 0, 2]]
        axes[0] *= -1
    points = mesh[:, :, np.abs(axes) - 1] * np.sign(axes)
    return points - points.min(axis=(0, 1))


def orientations(mesh, p):
    areas = area_vectors(mesh)
    norm = np.linalg.norm(areas, axis=1)
    threshold = math.sin(math.radians(p["overhangAngle"]))
    default_size = mesh.max(axis=(0, 1))
    bed = np.array(p["bed"])
    results = []
    for name, axes in UP.items():
        axis = abs(axes[2]) - 1
        size = default_size[np.abs(axes) - 1]
        turn = False
        if not np.all(size <= bed + EPS) and np.all(size[[1, 0, 2]] <= bed + EPS):
            size = size[[1, 0, 2]]
            turn = True
        z = mesh[:, :, axis]
        if axes[2] < 0:
            z = size[2] - z
        down = areas[:, axis] * (-1 if axes[2] > 0 else 1)
        on_bed = z.max(axis=1) < EPS
        steep = (~on_bed) & (down > norm * (threshold + 1e-9))
        results.append(dict(orientation=name, turn90=turn, size=size.round(5).tolist(),
                            overhangArea=round(float(down[steep].sum()), 4),
                            bedContactArea=round(float(down[on_bed].sum()), 4),
                            fits=bool(np.all(size <= bed + EPS))))

    def rank(row):
        return (not row["fits"], row["bedContactArea"] < EPS,
                row["overhangArea"], -row["bedContactArea"], row["size"][2])
    return sorted(results, key=rank)


def section(faces, z):
    """Closed contour from a horizontal cut. build_area handles holes and islands."""
    if len(faces) == 0:
        return sh.Polygon()
    edges = faces.reshape(-1, 3)
    ends = np.roll(faces, -1, axis=1).reshape(-1, 3)
    hits = (edges[:, 2] <= z) != (ends[:, 2] <= z)
    a, b = edges[hits], ends[hits]
    # Always interpolate from the low end for identical shared-edge coordinates.
    flip = a[:, 2] > b[:, 2]
    a[flip], b[flip] = b[flip], a[flip]
    ratio = (z - a[:, 2]) / (b[:, 2] - a[:, 2])
    points = a[:, :2] + (b[:, :2] - a[:, :2]) * ratio[:, None]
    segments = points.round(7).reshape(-1, 2, 2)
    paths = sh.linestrings(segments)
    return sh.build_area(sh.multilinestrings(paths))


def geometry_slices(mesh, p, layer, note):
    height = p["layerHeight"]
    nozzle = p["nozzle"]
    top = mesh[:, :, 2].max()
    count = max(1, math.ceil((top - EPS) / height))
    if count > 5000:
        raise ValueError("More than 5000 layers per part. Increase layer height.")
    target = min(layer or (count + 1) // 2, count)
    previous = sh.Polygon()
    low, high = mesh[:, :, 2].min(axis=1), mesh[:, :, 2].max(axis=1)
    detached, narrow, empty = [], [], []
    work = 0
    total = 0
    printable_section = False
    unsupported = 0
    support_volume = 0
    for n in range(1, count + 1):
        mid = ((n - 1) * height + min(top, n * height)) * 0.5
        # Avoid slices coincident with horizontal STL faces.
        z = min(mid + 1e-8, (top + mid) / 2)
        active = (low <= z) & (high > z)
        work += active.sum()
        if work > 4_000_000:
            raise ValueError("Too many section edges. Use a simpler mesh or coarser layer height.")
        area = section(mesh[active], z)
        if area.is_empty:
            empty.append(n)
        islands = [] if area.is_empty else sh.get_parts(area)
        if n > 1 and len(islands) and np.any(sh.area(sh.intersection(islands, previous)) < 1e-8):
            detached.append(n)
        if len(islands):
            too_narrow = sh.is_empty(sh.buffer(islands, -nozzle * 0.49))
            if np.any(too_narrow):
                narrow.append(n)
            if not np.all(too_narrow):
                printable_section = True
        if n > 1:
            excess = area.difference(previous.buffer(height * math.tan(math.radians(p["overhangAngle"]))))
            unsupported += excess.area
            support_volume += excess.area * (n - 1) * height * 0.15
        else:
            excess = sh.Polygon()
        inner = area.buffer(-nozzle * p["perimeters"])
        # Built-in model assumes three solid top and bottom layers.
        fill = p["infill"] / 100 if 3 < n <= count - 3 else 1
        total += (area.area - inner.area * (1 - fill)) * height
        if n == target:
            preview = (area, inner, excess, fill)
        previous = area
    if not total:
        note("error", "empty-slice", "No solid contours survived at this layer height.")
    if empty:
        note("warning", "empty-layer", f"No contours in {len(empty)} sections. First gap at geometry layer {empty[0]}.")
    if narrow:
        note("warning", "thin-island", f"An island is narrower than one nozzle on geometry layer {narrow[0]}.")
    if detached:
        note("warning" if p["supports"] else "error", "detached-island",
             f"A new island has no model underneath on geometry layer {detached[0]}. Review support paths.")
    if p["supports"]:
        total += support_volume
    filament = total / (math.pi * (p["filamentDiameter"] / 2) ** 2)
    stats = dict(layers=count, layer=target, layerZ=round(target * height, 5),
                 detachedLayers=detached, narrowLayers=narrow, emptyLayers=empty,
                 unsupportedArea=round(unsupported, 4), printableSection=printable_section,
                 filamentMm=round(filament, 3), materialGrams=round(total * p["density"] / 1000, 4),
                 timeMinutes=round(total / (height * nozzle * p["speed"] * 60) + count / 60, 2))
    return stats, preview

def prusa_config(p):
    w, d, h = p["bed"]
    settings = dict(
        bed_shape=f"0x0,{w}x0,{w}x{d},0x{d}", max_print_height=h,
        nozzle_diameter=p["nozzle"], filament_diameter=p["filamentDiameter"],
        filament_density=p["density"], filament_type=p["preset"].upper(),
        layer_height=p["layerHeight"], first_layer_height=p["layerHeight"],
        min_layer_height=0, max_layer_height=0, perimeters=p["perimeters"],
        fill_density=f"{p['infill']}%", fill_pattern="rectilinear", skirts=0,
        top_solid_layers=3, bottom_solid_layers=3, binary_gcode=0, use_relative_e_distances=0,
        support_material=int(p["supports"]), support_material_threshold=max(1, round(90 - p["overhangAngle"])),
        start_gcode="", end_gcode="", post_process="", gcode_flavor="marlin",
        output_filename_format="slice.gcode",
    )
    for name in ("perimeter", "external_perimeter", "small_perimeter", "infill",
                 "solid_infill", "top_solid_infill", "support_material", "first_layer", "bridge"):
        settings[name + "_speed"] = p["speed"]
    return "".join(f"{key} = {value}\n" for key, value in settings.items())


def write_mesh(mesh, file):
    vectors = area_vectors(mesh)
    records = np.zeros(len(mesh), dtype=STL)
    records["normal"] = vectors / np.linalg.norm(vectors, axis=1)[:, None]
    records["points"] = mesh.reshape(-1, 9)
    with file.open("wb") as stream:
        stream.write(bytes(80) + len(records).to_bytes(4, "little"))
        records.tofile(stream)


def read_paths(file, layer, p):
    """Read Prusa's own ASCII toolpath metadata and only the requested layer."""
    if not file.is_file() or file.stat().st_size > 128 * 1024 * 1024:
        raise ValueError("Missing or oversized slicer output")
    z = []
    filament = grams = minutes = None
    has_support = False
    generator = "PrusaSlicer"
    with file.open("r", encoding="utf-8", errors="replace") as stream:
        for line in stream:
            if line.startswith("; generated by PrusaSlicer "):
                generator = "PrusaSlicer " + line.split()[4]
            if line.startswith(";Z:"):
                z.append(float(line[3:]))
            elif line.startswith("; filament used [mm] ="):
                filament = float(line.split("=")[1].strip())
            elif line.startswith("; filament used [g] ="):
                grams = float(line.split("=")[1].strip())
            elif line.startswith("; estimated printing time (normal mode) ="):
                duration = re.findall(r"([\d.]+)([dhms])", line)
                minutes = sum(float(n) * {"d": 1440, "h": 60, "m": 1, "s": 1/60}[u] for n, u in duration)
            elif line.startswith(";TYPE:Support material"):
                has_support = True
        if not z or not filament or minutes is None:
            raise ValueError("PrusaSlicer produced no usable layers or estimates")
        if not grams:
            grams = filament * math.pi * (p["filamentDiameter"] / 2) ** 2 * p["density"] / 1000
        target = min(layer or (len(z) + 1) // 2, len(z))
        stream.seek(0)
        n, x, y, e = 0, None, None, 0
        paths = []
        kind = "perimeter"
        for line in stream:
            if line.startswith(";Z:"):
                n += 1
                if n > target:
                    break
            elif line.startswith(";TYPE:"):
                name = line[6:].lower()
                kind = ("support" if "support" in name else "bridge" if "bridge" in name else
                        "infill" if "infill" in name else "perimeter")
            elif line.startswith("G92 E"):
                e = float(line.split()[1][1:])
            elif line.startswith(("G1 ", "G0 ")):
                move = {key: float(v) for key, v in re.findall(r"([XYE])(-?[\d.]+)", line.partition(";")[0])}
                u, v, extrusion = move.get("X", x), move.get("Y", y), move.get("E", e)
                if n == target and extrusion > e and None not in (x, y, u, v) and (u, v) != (x, y):
                    if len(paths) >= 250000:
                        raise ValueError("Layer exceeds preview path limit")
                    paths.append((kind, x, y, u, v))
                x, y, e = u, v, extrusion
    if not paths:
        raise ValueError("PrusaSlicer produced no extrusions on this layer")
    return dict(layers=len(z), layer=target, layerZ=z[target - 1], filamentMm=filament,
                materialGrams=round(grams, 4), timeMinutes=round(minutes, 2), supportPaths=has_support, slicer=generator,
                previewPaths=len(paths)), paths


def prusa_slice(executable, mesh, p, layer):
    # Fresh data and input directories prevent pickup of user presets or postprocessors.
    with tempfile.TemporaryDirectory(dir=Path.cwd()) as work:
        root = Path(work)
        write_mesh(mesh, root / "input.stl")
        (root / "profile.ini").write_text(prusa_config(p), encoding="ascii")
        (root / "data").mkdir()
        center = f"{p['bed'][0] / 2},{p['bed'][1] / 2}"
        command = [executable, "--datadir", str(root / "data"), "--threads", "2",
                   "--load", "profile.ini", "--center", center, "--export-gcode",
                   "--output", "slice.gcode", "input.stl"]
        try:
            result = subprocess.run(command, cwd=root, stdin=subprocess.DEVNULL,
                                    stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
                                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                                    timeout=45, check=False)
        except subprocess.TimeoutExpired as exc:
            raise ValueError("PrusaSlicer exceeded the per-part time limit.") from exc
        if result.returncode:
            raise ValueError("PrusaSlicer rejected this part or profile. Check its geometry and dimensions.")
        return read_paths(root / "slice.gcode", layer, p)


BG, INK, MUTED = "#121d2c", "#eef3f9", "#b8c8d8"
COLORS = {"perimeter": "#5fd7cc", "infill": "#5697d6", "bridge": "#ffb95d", "support": "#e38fd3"}


def layer_image(filename, part_id, stats, p, paths, preview):
    from PIL import ImageFont
    w, h = 900, 660
    image = Image.new("RGB", (w, h), BG)
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=17)
    title = "".join(c if c.isascii() and c.isprintable() else "?" for c in part_id[:26])
    engine = "PrusaSlicer extrusion paths" if paths else "Geometric section"
    draw.text((24, 18), f"{title}    /    {engine}", INK, font)
    draw.text((24, 47), f"Layer {stats['layer']} of {stats['layers']}    /    Z {stats['layerZ']:g} mm"
              f"    /    {stats['orientation'].upper()} up", MUTED, font)
    draw.line((24, 83, w-24, 83), "#2f4154")
    if paths:
        vertices = np.array([m[1:] for m in paths]).reshape(-1, 2)
        center = (vertices.min(axis=0) + vertices.max(axis=0)) / 2
        width, depth = np.ptp(vertices, axis=0) + p["nozzle"]
    else:
        width, depth = stats["size"][:2]
        center = width / 2, depth / 2
    scale = min((w - 80) / max(width, EPS), (h - 180) / max(depth, EPS))
    def point(x, y):
        return (w/2 + (x - center[0]) * scale, 345 - (y - center[1]) * scale)
    if paths:
        thickness = max(1, round(p["nozzle"] * scale))
        for kind, x, y, u, v in paths:
            draw.line((point(x, y), point(u, v)), COLORS[kind], width=thickness)
        legend = dict(perimeter="Shell", infill="Fill", bridge="Bridge", support="Support")
    else:
        def paint(geometry, color):
            mask = Image.new("1", (w, h))
            pen = ImageDraw.Draw(mask)
            for face in sorted(sh.get_parts(geometry), key=lambda x: -x.area):
                if face.is_empty or face.geom_type != "Polygon":
                    continue
                pen.polygon([point(x, y) for x, y in face.exterior.coords], 1)
                for ring in face.interiors:
                    pen.polygon([point(x, y) for x, y in ring.coords], 0)
            image.paste(COLORS[color], mask=mask)
        area, inner, excess, fill = preview
        paint(area, "perimeter")
        if fill < 1:
            paint(inner, "infill")
        paint(excess, "bridge")
        legend = dict(perimeter="Solid region", infill="Infill region", bridge="Overhang")
    for i, (color, label) in enumerate(legend.items()):
        x = 24 + i * 178
        draw.rectangle((x, 616, x+12, 628), COLORS[color])
        draw.text((x+22, 613), label, INK, font)
    image.save(filename)

def run(request):
    if not isinstance(request, dict) or not request.keys() <= {"parts", "profile", "layer"}:
        raise ValueError("Unknown manufacturing request")
    p = profile_for(request.get("profile", {}))
    layer = request.get("layer")
    if layer is not None and (type(layer) is not int or not 1 <= layer <= 5000):
        raise ValueError("Layer numbers run from 1 to 5000")
    parts = request.get("parts")
    if not isinstance(parts, list) or not 1 <= len(parts) <= 32:
        raise ValueError("Select 1 to 32 printable bodies")
    executable = os.environ.get("JUMPERBENCH_SLICER") if p["engine"] != "builtin" else None
    if p["engine"] == "prusa" or executable:
        if not executable or not Path(executable).is_absolute() or not Path(executable).is_file():
            raise ValueError("Set JUMPERBENCH_SLICER to the absolute PrusaSlicer console executable path")
    engine = "prusa" if executable else "builtin"
    rows, issues, files = [], [], []
    seen = set()
    for i, item in enumerate(parts):
        if (not isinstance(item, dict) or set(item) != {"id", "path"} or not isinstance(item["id"], str)
                or not isinstance(item["path"], str) or not 1 <= len(item["id"]) <= 256 or item["id"] in seen):
            raise ValueError("Expected unique printable body IDs and binary STL paths")
        key = item["id"]
        seen.add(key)

        def note(level, code, message):
            issues.append(dict(severity=level, ids=[key], code=code, message=message))

        raw = read_mesh(Path(item["path"]))
        choices = orientations(raw, p)
        chosen = next((r for r in choices if r["orientation"] == p["orientation"]), choices[0])
        size = np.array(chosen["size"])
        loss = size * p["shrinkage"] / 100
        stats = dict(id=key, **chosen, orientations=choices, recommendedOrientation=choices[0]["orientation"],
                     predictedSize=(size - loss).round(5).tolist(), shrinkageMm=loss.round(5).tolist(),
                     compensationPercent=round(100 / (1 - p["shrinkage"] / 100), 4),
                     layers=0, layer=0, layerZ=0, detachedLayers=[], materialGrams=0, filamentMm=0,
                     timeMinutes=0, engine=engine)
        rows.append(stats)
        if not chosen["fits"]:
            note("error", "build-volume", "Part does not fit the rectangular build volume in this orientation.")
            continue
        if chosen["bedContactArea"] < EPS:
            note("warning", "bed-contact", "No flat face on the bed. Review orientation and adhesion.")
        if chosen["overhangArea"] > EPS:
            note("info" if p["supports"] else "warning", "overhang",
                 f"Downward surfaces project {chosen['overhangArea']:g} mm². Review supports and bridges.")
        if loss.max() > p["tolerance"] + EPS:
            note("warning", "shrinkage", f"Estimated loss {loss.max():.4g} mm exceeds tolerance. Calibrate before scaling.")
        mesh = orient(raw, chosen["orientation"], chosen["turn90"])
        analysis, preview = geometry_slices(mesh, p, layer, note)
        stats.update(analysis)
        stats["geometryLayers"] = analysis["layers"]
        paths = None
        if executable:
            try:
                sliced, paths = prusa_slice(executable, mesh, p, layer)
                stats.update(sliced)
                if stats["detachedLayers"] and p["supports"] and not stats["supportPaths"]:
                    note("error", "missing-support", "Detached islands detected, but the slicer generated no supports.")
            except ValueError as exc:
                note("error", "slicer", str(exc))
                stats["engine"] = "builtin"
        if not paths and not stats["printableSection"] and stats["narrowLayers"]:
            note("error", "nozzle-limit", "No section contains an island as wide as the nozzle. Check extrusion width.")
        if layer and layer > stats["layers"]:
            note("info", "layer-clamped", f"Showing the last available layer for {key}.")
        name = f"layer-{i}.png"
        layer_image(name, key, stats, p, paths, preview)
        files.append(dict(id=key, file=name))
    totals = {name: round(sum(row[name] for row in rows), 4)
              for name in ("filamentMm", "materialGrams", "timeMinutes")}
    return dict(profile=p, engine=engine, parts=rows, issues=issues, totals=totals,
                files=files, valid=not any(issue["severity"] == "error" for issue in issues))


if __name__ == "__main__":
    try:
        result = run(json.loads(sys.stdin.buffer.read().decode("utf-8")))
        print(json.dumps(result, allow_nan=False))
    except ValueError as exc:
        print(json.dumps(dict(error=str(exc)[:400])))
    except Exception:
        print(json.dumps(dict(error="Manufacturing analysis failed. Check the STL solids and slicer configuration.")))
