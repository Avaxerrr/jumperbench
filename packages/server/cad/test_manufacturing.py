"""Run via unittest discover -s packages/server/cad. Native test needs JUMPERBENCH_SLICER."""
from contextlib import chdir
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image
import trimesh

import manufacturing as m


class ManufacturingTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(chdir(self.enterContext(tempfile.TemporaryDirectory())))
        self.box = trimesh.creation.box((24, 12, 5))
        self.part = self.stl(self.box)

    def stl(self, mesh, number=0):
        file = Path.cwd() / f"part-{number}.stl"
        mesh.export(file)
        return dict(id=f"part-{number}", path=str(file))

    def request(self, part=None, layer=None, **profile):
        return m.run(dict(parts=[part or self.part], profile={"engine": "builtin", **profile}, layer=layer))

    def test_volume_density_and_compensation_predictions(self):
        result = self.request(infill=100, density=1, shrinkage=1, tolerance=0.2)
        self.assertTrue(result["valid"])
        row = result["parts"][0]
        self.assertEqual(row["size"], [24, 12, 5])
        self.assertEqual(row["predictedSize"], [23.76, 11.88, 4.95])
        self.assertEqual(row["compensationPercent"], 101.0101)
        self.assertEqual(row["materialGrams"], 1.44)
        self.assertEqual(row["bedContactArea"], 24 * 12)
        self.assertEqual((row["layers"], row["layer"], row["layerZ"]), (25, 13, 2.6))
        self.assertGreater(row["timeMinutes"], 0)
        self.assertEqual([i["code"] for i in result["issues"]], ["shrinkage"])
        sparse = self.request(infill=10, density=1)["parts"][0]
        self.assertLess(sparse["materialGrams"], row["materialGrams"])
        self.assertLess(sparse["timeMinutes"], row["timeMinutes"])
        self.assertGreater(self.request(perimeters=6)["parts"][0]["materialGrams"], sparse["materialGrams"])

    def test_bed_rotation_and_limits(self):
        row = self.request(bed=[15, 25, 10])["parts"][0]
        self.assertEqual(row["orientation"], "+z")
        self.assertEqual(row["size"], [12, 24, 5])
        self.assertTrue(row["turn90"])
        self.assertEqual(len(row["orientations"]), 6)
        result = self.request(bed=[15, 15, 30])
        self.assertTrue(result["valid"])
        self.assertIn(result["parts"][0]["orientation"], ["+x", "-x"])
        result = self.request(bed=[15, 15, 30], orientation="+z")
        self.assertFalse(result["valid"])
        self.assertEqual(result["issues"][0]["code"], "build-volume")
        self.assertEqual(result["files"], [])

    def test_horizontal_cut_preserves_holes(self):
        ring = trimesh.creation.annulus(r_min=3, r_max=6, height=2, sections=128)
        part = self.stl(ring)
        result = self.request(part, layer=11, infill=100, density=1)
        row = result["parts"][0]
        self.assertEqual(row["layer"], 10)
        self.assertAlmostEqual(row["materialGrams"], ring.volume / 1000, places=4)
        self.assertEqual([i["code"] for i in result["issues"]], ["layer-clamped"])
        with Image.open(result["files"][0]["file"]) as image:
            self.assertEqual(image.size, (900, 660))
            self.assertEqual(image.getpixel((450, 345)), image.getpixel((0, 0)))
            self.assertNotEqual(image.getpixel((620, 345)), image.getpixel((0, 0)))

    def test_detached_islands_and_empty_layers_are_distinct(self):
        base = trimesh.creation.box((10, 10, 1))
        floating = trimesh.creation.box((4, 4, 1)).apply_translation((10, 0, 3))
        part = self.stl(trimesh.util.concatenate([base, floating]))
        result = self.request(part, orientation="+z")
        self.assertFalse(result["valid"])
        row = result["parts"][0]
        self.assertEqual(row["overhangArea"], 16)
        self.assertEqual(row["detachedLayers"], [16])
        self.assertEqual(row["emptyLayers"], list(range(6, 16)))
        self.assertEqual(row["narrowLayers"], [])
        result = self.request(part, orientation="+z", supports=True)
        issue = next(i for i in result["issues"] if i["code"] == "detached-island")
        self.assertEqual(issue["severity"], "warning")
        self.assertGreater(result["parts"][0]["materialGrams"], row["materialGrams"])

    def test_supportless_orientation_avoids_shelf(self):
        post = trimesh.creation.box((5, 5, 5))
        shelf = trimesh.creation.box((15, 5, 2)).apply_translation((5, 0, 3.5))
        part = self.stl(trimesh.boolean.union([post, shelf]))
        self.assertAlmostEqual(self.request(part, orientation="+z")["parts"][0]["overhangArea"], 50)
        row = self.request(part)["parts"][0]
        self.assertEqual(row["overhangArea"], 0)
        self.assertEqual(row["orientation"], row["recommendedOrientation"])
        self.assertNotEqual(row["orientation"], "+z")

    def test_single_line_limits_and_open_mesh(self):
        needle = trimesh.creation.box((0.2, 0.2, 2))
        result = self.request(self.stl(needle), orientation="+z")
        self.assertFalse(result["valid"])
        self.assertIn("nozzle-limit", [i["code"] for i in result["issues"]])
        self.box.update_faces(np.arange(10))
        with self.assertRaisesRegex(ValueError, "closed"):
            self.request(self.stl(self.box))

    def test_invalid_profile_values(self):
        for invalid in [{"post_process": "extra"}, {"supports": 1}, {"speed": True}, {"preset": "ABS"},
                        {"orientation": "up"}, {"bed": [1, 10, 10]}, {"layerHeight": 0.4},
                        {"filamentDiameter": float("nan")}, {"layer": -1}, {"layer": True}]:
            with self.subTest(args=invalid), self.assertRaises(ValueError):
                self.request(**invalid)
        with patch.dict(os.environ, {"JUMPERBENCH_SLICER": ""}):
            with self.assertRaisesRegex(ValueError, "JUMPERBENCH_SLICER"):
                self.request(engine="prusa")
            self.assertEqual(self.request(engine="auto")["engine"], "builtin")

    def test_standalone_json_worker_isolates_part_names(self):
        a = {**self.part, "id": "../module"}
        b = self.stl(trimesh.creation.box((10, 15, 1)), 1)
        raw = dict(parts=[a, b], profile=dict(engine="builtin", preset="abs"))
        reply = subprocess.run([sys.executable, "-I", "-B", m.__file__], input=json.dumps(raw),
                               capture_output=True, check=True, text=True)
        result = json.loads(reply.stdout)
        self.assertEqual(result["profile"]["shrinkage"], 0.8)
        self.assertEqual([f["file"] for f in result["files"]], ["layer-0.png", "layer-1.png"])
        for key, total in result["totals"].items():
            self.assertAlmostEqual(total, sum(part[key] for part in result["parts"]))

    @unittest.skipUnless(os.getenv("JUMPERBENCH_SLICER"), "No local PrusaSlicer configured")
    def test_native_console_counts_paths_and_discards_gcode(self):
        result = self.request(engine="prusa", layer=3)
        self.assertTrue(result["valid"], result["issues"])
        part = result["parts"][0]
        self.assertEqual((part["engine"], part["layers"], part["layer"]), ("prusa", 25, 3))
        self.assertGreater(part["previewPaths"], 0)
        self.assertGreater(part["timeMinutes"], 0)
        self.assertGreater(part["materialGrams"], 0)
        self.assertEqual({f.name for f in Path.cwd().iterdir()}, {"layer-0.png", "part-0.stl"})
        floating = trimesh.creation.box((4, 4, 1)).apply_translation((20, 0, 1))
        part = self.stl(trimesh.util.concatenate([self.box, floating]))
        result = self.request(part, engine="auto", supports=True, orientation="+z")
        self.assertTrue(result["parts"][0]["supportPaths"])
        self.assertEqual(result["parts"][0]["detachedLayers"], [16])
