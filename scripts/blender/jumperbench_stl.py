"""Optional Blender console helpers for binary STL in assembly millimetres.

Call read_stl(path) or write_stl(path) explicitly. Importing this module never
alters a scene. See docs/cad-modeling.md for a round trip and limitations.
"""
from collections import defaultdict
from pathlib import Path
import math
import struct

import bpy
from mathutils import Vector


_TRIANGLE = struct.Struct("<12fH")
_EXPORT_LIMIT = 12_000


def _scale():
    # Blender's scale_length is metres per Blender unit.
    return bpy.context.scene.unit_settings.scale_length * 1000


def _solid(faces, points):
    """Check directed edges, connectivity and global orientation."""
    edges = {}
    adjacent = defaultdict(set)
    volume = 0
    origin = Vector(points[faces[0][0]])
    for i, face in enumerate(faces):
        a, b, c = (Vector(points[v]) - origin for v in face)
        if (b - a).cross(c - a).length == 0:
            raise ValueError("Degenerate triangle in mesh")
        volume += a.dot(b.cross(c))
        for edge in zip(face, face[1:] + face[:1]):
            if edge in edges:
                raise ValueError("Duplicate edge or inconsistent winding")
            edges[edge] = i
    for (a, b), i in edges.items():
        if (b, a) not in edges:
            raise ValueError("Open surface. Close all boundary loops.")
        adjacent[i].add(edges[b, a])
    seen = set()
    pending = [0]
    while pending:
        i = pending.pop()
        if i not in seen:
            seen.add(i)
            pending.extend(adjacent[i] - seen)
    if len(seen) != len(faces) or not math.isfinite(volume) or not volume:
        raise ValueError("Export one connected solid with positive enclosed volume")
    return volume / 6


def read_stl(path):
    """Add a new mesh object. Keep current selection, mode and active object."""
    path = Path(path)
    if path.stat().st_size > 32 * 1024 * 1024:
        raise ValueError("Choose a binary STL of at most 32 MiB")
    data = path.read_bytes()
    if len(data) < 84 or 84 + 50 * struct.unpack_from("<I", data, 80)[0] != len(data):
        raise ValueError("Expected binary STL")
    scale = _scale()
    mapping = {}
    faces = []
    for record in _TRIANGLE.iter_unpack(data[84:]):
        if not all(map(math.isfinite, record[3:12])):
            raise ValueError("Invalid STL coordinates")
        faces.append(tuple(mapping.setdefault(record[i:i+3], len(mapping)) for i in (3, 6, 9)))
    if not faces:
        raise ValueError("No triangles in STL")
    mesh = bpy.data.meshes.new(path.stem)
    try:
        mesh.from_pydata([tuple(c/scale for c in v) for v in mapping], [], faces)
        if mesh.validate():
            raise ValueError("STL includes invalid geometry")
        mesh.update()
        obj = bpy.data.objects.new(path.stem, mesh)
        bpy.context.scene.collection.objects.link(obj)
    except Exception:
        bpy.data.meshes.remove(mesh, do_unlink=True)
        raise
    return obj


def write_stl(path, obj=None):
    """Write one evaluated mesh at world placement. Refuse to replace files."""
    path = Path(path)
    if obj is None:
        selected = bpy.context.selected_objects
        if len(selected) != 1:
            raise ValueError("Select one mesh or pass the object explicitly")
        obj = selected[0]
    if obj.type != "MESH" or obj.mode != "OBJECT":
        raise ValueError("Choose a mesh in Object Mode")
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    try:
        mesh.calc_loop_triangles()
        count = len(mesh.loop_triangles)
        if not 0 < count <= _EXPORT_LIMIT:
            raise ValueError(f"Got {count} triangles. Use 1–{_EXPORT_LIMIT} after modifiers.")
        positions = {}
        faces = []
        transform, scale = evaluated.matrix_world, _scale()
        for triangle in mesh.loop_triangles:
            face = []
            for i in triangle.vertices:
                pt = tuple((transform @ mesh.vertices[i].co) * scale)
                if not all(map(math.isfinite, pt)):
                    raise ValueError("Invalid mesh coordinates")
                face.append(positions.setdefault(pt, len(positions)))
            faces.append(tuple(face))
    finally:
        evaluated.to_mesh_clear()

    points = list(positions)
    volume = _solid(faces, points)
    output = bytearray(b"JumperBench assembly, mm".ljust(80, b" "))
    output.extend(struct.pack("<I", count))
    for face in faces:
        # A mirrored transform reverses the winding.
        a, b, c = [Vector(points[i]) for i in (face if volume > 0 else face[::-1])]
        normal = (b - a).cross(c - a).normalized()
        output.extend(_TRIANGLE.pack(*normal, *a, *b, *c, 0))
    with path.open("xb") as file:
        file.write(output)
    return {"triangles": count, "volumeMm3": abs(volume)}
