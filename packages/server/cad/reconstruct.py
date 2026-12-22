"""Turn calibrated reference images into editable profile features.
Input files and output names are fixed within a per-request temp directory.
"""
import json
import math
from pathlib import Path
import sys

import numpy as np


def pico():
    # This exact archive is pinned by SHA-256 before this script runs.
    import zipfile
    import cadquery as cq
    import hashlib
    with zipfile.ZipFile("input.bin") as archive:
        entry = archive.getinfo("Pico-R3.step")
        if entry.file_size != 1721174:
            raise ValueError("Unexpected Pico R3 STEP size")
        data = archive.read(entry)
    if hashlib.sha256(data).hexdigest() != "ea5c693afee3de73e9fcaab1892a5ed44bf789438b9b1e5906e9c4f9859cab8b":
        raise ValueError("Unexpected Pico R3 STEP contents")
    Path("original.step").write_bytes(data)
    roots = cq.importers.importStep("original.step").vals()
    solids = [s for root in roots for s in root.Solids()]
    if len(solids) != 17 or not all(s.isValid() and s.Volume() > 0 for s in solids):
        raise ValueError("Pico R3 contains unexpected or invalid solids")
    # In the original STEP the PCB lies in XZ. Transform exactly, centering
    # the laminate rather than the USB overhang and setting its underside at 0.
    part = cq.Compound.makeCompound(solids).rotate((0, 0, 0), (1, 0, 0), 90).translate((-10.5, -25.5, .5))
    pcb = max(part.Solids(), key=lambda s: s.Volume())
    holes = [e.arcCenter().toTuple()[:2] for e in pcb.Edges()
             if e.geomType() == "CIRCLE" and abs(e.radius() - 1.05) < .001]
    if not all(any(math.dist((x, y), h) < .001 for h in holes)
               for x in (-5.7, 5.7) for y in (-23.5, 23.5)):
        raise ValueError("Mounting coordinates do not agree with the drawing")
    cq.exporters.export(part, "prepared.step")
    return {"solidCount": 17, "mountsChecked": 4}


def projection(cal):
    import cv2
    if "corners" in cal:
        src = np.float32(cal["corners"])
        width, depth = cal["size"]
        if not cv2.isContourConvex(src) or cv2.contourArea(src, oriented=True) < 100:
            raise ValueError("Give corners clockwise from top left over a rectangle of at least 100 square pixels.")
        return cv2.getPerspectiveTransform(src, np.float32([[0, depth], [width, depth], [width, 0], [0, 0]]))
    length = math.dist(cal["from"], cal["to"])
    if length < 10:
        raise ValueError("Choose a longer scale segment (at least ten pixels).")
    scale = cal["mm"] / length
    return np.array([[scale, 0, 0], [0, -scale, 0], [0, 0, 1]])


def reconstruct(req):
    import cv2
    from PIL import Image, ImageOps, ImageDraw
    # Coordinates throughout the public API refer to this returned view.
    Image.MAX_IMAGE_PIXELS = 24_000_000
    with Image.open("input.bin", formats=["JPEG", "PNG", "WEBP"]) as src:
        if src.width * src.height > Image.MAX_IMAGE_PIXELS:
            raise ValueError("Reference exceeds 24 megapixels.")
        original = list(src.size)
        image = ImageOps.exif_transpose(src).convert("RGBA")
    image.thumbnail((1280, 1280))
    frame = Image.new("RGB", image.size, "white")
    frame.paste(image, mask=image.getchannel("A"))
    # Lightweight visual shortlist, not a board identifier. Similar silhouettes
    # may have very different wiring, anchors and variants.
    gray = cv2.cvtColor(np.asarray(frame), cv2.COLOR_RGB2GRAY)
    coefficients = cv2.dct(cv2.resize(gray, (32, 32), interpolation=cv2.INTER_AREA).astype(np.float32))[:8, :8]
    signature = np.packbits(coefficients > np.median(coefficients)).tobytes().hex()
    info = {"originalSize": original, "viewSize": list(frame.size), "visual": signature}
    if req["op"] == "image":
        frame.save("view.png")
        return info
    cal = req["calibration"]
    points = req.get("outline")
    marks = req.get("marks", [])
    holes = req.get("holes", [])

    def check(pts):
        if any(x < 0 or y < 0 or x > frame.width or y > frame.height for x, y in pts):
            raise ValueError("Coordinates must be in pixels of the returned image view.")
    check(cal["corners"] if "corners" in cal else [cal["from"], cal["to"]])
    if points:
        check(points)
    else:
        rgb = np.asarray(frame)
        border = np.vstack((rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]))
        delta = np.linalg.norm(rgb.astype(float) - np.median(border, axis=0), axis=2)
        binary = (delta > req.get("contrast", 50)).astype(np.uint8)
        contours, _ = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if not contours or max(map(cv2.contourArea, contours)) < 100:
            raise ValueError("No clear silhouette. Supply outline or adjust contrast.")
        biggest = max(contours, key=cv2.contourArea)
        x, y, w, h = cv2.boundingRect(biggest)
        if x == 0 or y == 0 or x + w >= frame.width or y + h >= frame.height:
            raise ValueError("Silhouette touches the image edge. Supply an outline or a clear margin.")
        tolerance = req.get("simplify", 1.5)
        points = cv2.approxPolyDP(biggest, tolerance, True)[:, 0, :].tolist()
        if not 3 <= len(points) <= 256:
            raise ValueError("Adjust simplify or provide a 3 to 256 vertex outline.")
    matrix = projection(cal)

    def project(pts):
        xy = np.array(pts, dtype=float)
        mapped = np.c_[xy, np.ones(len(pts))] @ matrix.T
        if not np.isfinite(mapped).all() or np.any(mapped[:, 2] <= 1e-8):
            raise ValueError("Unusable calibration for this outline.")
        return mapped[:, :2] / mapped[:, 2:]
    polygon = project(points)
    center = (polygon.max(axis=0) + polygon.min(axis=0)) / 2
    shape = (polygon - center).round(4).tolist()
    # Distinguish geometric resolution of the image from hardware tolerance.
    mid = np.mean(points, axis=0)
    point, dx, dy = project([mid, mid + [1., 0.], mid + [0., 1.]])
    info["mmPerViewPixelNearCenter"] = [math.dist(point, dx), math.dist(point, dy)]
    from shapely.geometry import Polygon, Point
    boundary = Polygon(shape)
    if not boundary.is_valid or boundary.area < 1e-6:
        raise ValueError("Invalid outline. Supply vertices around one closed, non-crossing shape.")
    bores = []
    height = req["height"]
    features = [{"op": "add", "shape": "polygon", "points": shape, "height": height}]
    anchors = []
    draw = ImageDraw.Draw(frame)
    draw.line([tuple(p) for p in points + [points[0]]], fill="#ff536a", width=2)
    for hole in holes:
        check([hole["center"], hole["edge"]])
        mid, edge = project([hole["center"], hole["edge"]]) - center
        radius = float(np.linalg.norm(mid - edge))
        hole_center = Point(mid)
        if (radius < .01 or not boundary.contains(hole_center)
                or boundary.exterior.distance(hole_center) <= radius
                or any(hole_center.distance(c) <= radius + r for c, r in bores)):
            raise ValueError("Through-holes must be separate circles fully inside the outline.")
        bores.append((hole_center, radius))
        features.append({"op": "cut", "shape": "cylinder", "x": round(mid[0], 4), "y": round(mid[1], 4),
                         "z": -1, "height": height + 2, "radius": round(radius, 4)})
        draw.line([tuple(hole["center"]), tuple(hole["edge"])], fill="#2650ff", width=3)
    for mark in marks:
        check([mark["pixel"]])
        (x, y), = project([mark["pixel"]]) - center
        anchors.append(dict(id=mark["id"], x=round(x, 4), y=round(y, 4),
                            z=mark["z"], angle=mark.get("angle", 0), accuracy="reconstructed",
                            source="Calibrated reference photo"))
        draw.text(tuple(mark["pixel"]), mark["id"], fill="#ffbf2b", stroke_width=1, stroke_fill="black")
    frame.save("view.png")
    return {**info, "features": features, "anchors": anchors, "outline": points}


try:
    request = json.load(sys.stdin)
    result = pico() if request["op"] == "pico" else reconstruct(request)
    print(json.dumps(result, allow_nan=False))
except ValueError as exc:
    print(json.dumps({"error": str(exc)[:240]}))
except (OSError, KeyError):
    print(json.dumps({"error": "Cannot decode this reference. Verify image or STEP file."}))
