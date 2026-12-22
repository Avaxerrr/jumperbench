"""Run in an isolated pip bpy environment. No interactive Blender session needed."""
from pathlib import Path
import tempfile
import unittest

import bpy
from mathutils import Vector

import jumperbench_stl as jb


class ExchangeTests(unittest.TestCase):
    def setUp(self):
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        bpy.ops.mesh.primitive_cube_add(size=2)
        self.cube = bpy.context.object

    def test_modifier_mirror_and_world_scale(self):
        path = self.folder / "block.stl"
        settings = bpy.context.scene.unit_settings
        self.addCleanup(setattr, settings, "scale_length", settings.scale_length)
        settings.scale_length = 0.01
        self.cube.location = (1, 2, -3)
        self.cube.scale = (-1, 0.5, 1)
        bevel = self.cube.modifiers.new("Ease", "BEVEL")
        bevel.width = 0.1
        bevel.segments = 2
        report = jb.write_stl(path)
        self.assertGreater(report["triangles"], 12)
        self.assertTrue(3000 < report["volumeMm3"] < 4000)
        self.assertEqual(len(self.cube.data.polygons), 6)
        self.assertEqual(len(self.cube.modifiers), 1)
        # Import in another scale. Verify global millimetres are preserved.
        settings.scale_length = 1
        imported = jb.read_stl(path)
        self.assertIsNot(imported, self.cube)
        self.assertEqual(bpy.context.object, self.cube)
        self.assertEqual(bpy.context.selected_objects, [self.cube])
        expected = Vector((10, 20, -30))
        actual = sum((v.co for v in imported.data.vertices), Vector()) / len(imported.data.vertices)
        self.assertLess((actual*1000 - expected).length, 1e-4)
        copy = jb.write_stl(self.folder / "roundtrip.stl", imported)
        self.assertAlmostEqual(report["volumeMm3"], copy["volumeMm3"], places=2)
        with self.assertRaises(FileExistsError):
            jb.write_stl(path, imported)

    def test_invalid_or_open_mesh_rejected(self):
        path = self.folder / "bad.stl"
        path.write_bytes(b"unknown")
        with self.assertRaises(ValueError):
            jb.read_stl(path)
        bpy.ops.mesh.primitive_plane_add()
        with self.assertRaisesRegex(ValueError, "Open surface"):
            jb.write_stl(self.folder / "open.stl")

    def test_mesh_size_limit(self):
        bevel = self.cube.modifiers.new("Complex", "SUBSURF")
        bevel.levels = 6
        with self.assertRaisesRegex(ValueError, "triangles"):
            jb.write_stl(self.folder / "large.stl")


if __name__ == "__main__":
    unittest.main()
