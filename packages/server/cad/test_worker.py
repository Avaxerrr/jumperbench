"""Run with python -B -m unittest discover -s packages/server/cad."""
import copy
from contextlib import chdir
import json
import math
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest
from xml.etree import ElementTree
from zipfile import ZipFile

from PIL import Image

import worker

BOARD = dict(width=50, depth=70, thickness=1.6, standoff=3,
             caseWidth=56, caseDepth=76, caseHeight=20)
FEATURE = dict(shape="box", op="add", width=4, depth=6, height=2)
CASE = dict(wall=2, lid=2, floor=2, cornerRadius=3,
            posts=[dict(x=10, y=5, radius=3, holeRadius=1.5)],
            openings=[dict(op="cut", shape="box", width=10, depth=5, height=6,
                           y=-42, axis="y", z=5, fillet=2)])


def body(key, **opts):
    return dict(dict(id=key, role="printable", x=0, y=0, z=0, angle=0,
                     accuracy="measured", features=[FEATURE]), **opts)


class WorkerTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(chdir(self.enterContext(tempfile.TemporaryDirectory())))

    def request(self, action, bodies=(), **opts):
        return worker.run(dict(action=action, bodies=bodies, board=BOARD, **opts))

    def test_closed_triangle_mesh_and_3mf_share_checked_topology(self):
        report = self.request("export", enclosure=CASE, formats=["stl", "step", "3mf"])
        self.assertTrue(report["valid"])
        self.assertEqual({f["id"] for f in report["files"]}, {"case-base", "case-lid"})
        self.assertEqual(len(report["files"]), 6)
        base = report["bodies"][1]
        self.assertEqual(base["bounds"]["size"], [60, 80, 22])
        self.assertAlmostEqual(base["bounds"]["min"][2], -6.6)
        stl = Path("part-0.stl").read_bytes()
        triangles, = struct.unpack("<I", stl[80:84])
        self.assertEqual(len(stl), 84 + 50 * triangles)
        with ZipFile("part-0.3mf") as f:
            model = ElementTree.fromstring(f.read("3D/3dmodel.model"))
        self.assertEqual(model.attrib["unit"], "millimeter")
        self.assertEqual(len(model.findall(".//{*}triangle")), triangles)
        self.assertLess(len(model.findall(".//{*}vertex")), triangles)
        imported = worker.run(dict(action="import", assets={"a": str(Path("part-0.step").resolve())}))
        self.assertAlmostEqual(imported["volume"], base["volume"], 4)

    def test_opening_allows_component_to_clear_wall(self):
        connector = body("connector", y=-39, z=4, role="reference")
        ids = ["connector", "case-base"]
        fit = self.request("measure", [connector], enclosure=CASE, ids=ids)
        self.assertAlmostEqual(fit["distance"], 1.5)
        blocked = self.request("measure", [connector], enclosure={**CASE, "openings": []}, ids=ids)
        self.assertAlmostEqual(blocked["overlapVolume"], 4 * 2 * 2)
        outside = copy.deepcopy(CASE)
        outside["openings"][0]["y"] = -60
        with self.assertRaisesRegex(ValueError, "misses"):
            self.request("validate", enclosure=outside)

    def test_overlap_blocks_export_but_allows_preview(self):
        bodies = [body("a"), body("b", x=1), body("c", x=12, role="reference")]
        result = self.request("export", bodies)
        self.assertFalse(result["valid"])
        self.assertEqual(result["files"], [])
        self.assertTrue(any(i["code"] == "interference" for i in result["issues"]))
        preview = self.request("preview", bodies)
        self.assertEqual([f["id"] for f in preview["files"]], ["a", "b", "c"])
        self.assertEqual(self.request("measure", bodies, ids=["a", "c"])["distance"], 8)
        warning = self.request("validate", [bodies[0], bodies[2]], clearance=10)
        self.assertTrue(any(i["code"] == "clearance" and i["ids"] == ["a", "c"]
                            for i in warning["issues"]))

    def test_print_profile_detects_thin_post_and_lid(self):
        result = self.request("export", enclosure={**CASE, "lid": 1}, minWall=1.6)
        self.assertFalse(result["valid"])
        self.assertEqual(len([i for i in result["issues"] if i["code"] == "thin-wall"]), 2)

    def test_samples_thin_floor_below_pocket(self):
        pocket = dict(shape="box", op="cut", width=2, depth=3, height=4, z=0.4)
        part = body("plate", features=[FEATURE, pocket])
        report = self.request("validate", [part], minWall=0.8)
        self.assertGreater(report["bodies"][1]["wallSamples"], 0)
        warnings = [i for i in report["issues"] if i["code"] == "sampled-wall"]
        self.assertEqual(len(warnings), 1)
        self.assertIn("0.4 mm", warnings[0]["message"])
        report = self.request("validate", [part], minWall=0.4)
        self.assertFalse(any(i["code"] == "sampled-wall" for i in report["issues"]))

    def test_axis_then_clockwise_yaw(self):
        f = {**FEATURE, "axis": "x", "angle": 90, "z": 2}
        shape = worker.primitive(f)
        bounds = worker.bounds(shape)
        for axis, expected in enumerate([6, 2, 4]):
            self.assertAlmostEqual(bounds["size"][axis], expected)
        self.assertAlmostEqual(bounds["min"][1], -2)
        self.assertAlmostEqual(bounds["min"][2], 0)

    def test_polygon_rims_and_boolean_operations(self):
        plate = dict(shape="polygon", op="add", height=4, points=[[-6,-4],[6,-4],[6,4],[-6,4]], chamfer=0.7)
        boss = dict(shape="cylinder", op="add", z=3, radius=3, height=3, fillet=0.25)
        drill = dict(shape="cylinder", op="cut", radius=1.5, height=10, z=-1)
        trim = dict(shape="box", op="intersect", width=20, depth=20, height=5)
        part = body("bracket", features=[plate, boss, drill, trim], angle=90)
        result = self.request("export", [part], formats=["stl", "3mf", "step"])
        size = result["bodies"][1]["bounds"]["size"]
        self.assertAlmostEqual(size[0], 8, 5)
        self.assertAlmostEqual(size[1], 12, 5)
        self.assertAlmostEqual(size[2], 5, 5)
        self.assertEqual(len(result["files"]), 3)
        copy = body("copy", assetId="a", features=[], z=8, x=6)
        loaded = self.request("validate", [copy], assets={"a": "part-0.step"})
        self.assertAlmostEqual(loaded["bodies"][1]["volume"], result["bodies"][1]["volume"], 4)
        self.assertAlmostEqual(loaded["bodies"][1]["bounds"]["min"][0], 2, 5)

    def test_interference_uses_solids_and_detects_containment(self):
        hollow = body("hollow", features=[FEATURE, dict(shape="cylinder", op="cut", radius=1, height=2)])
        pin = body("pin", z=0.5, features=[dict(shape="cylinder", op="add", radius=0.5, height=1)])
        ids = ["hollow", "pin"]
        self.assertAlmostEqual(self.request("measure", [hollow, pin], ids=ids)["distance"], 0.5)
        result = self.request("measure", [body("hollow"), pin], ids=ids)
        self.assertAlmostEqual(result["overlapVolume"], math.pi / 4)

    def test_bearing_contacts_do_not_trigger_clearance_warnings(self):
        part = body("component", role="reference")
        result = self.request("validate", [part], enclosure=CASE, clearance=0.5)
        self.assertFalse(any(i["code"] == "clearance" for i in result["issues"]))
        for z, code in [(0.1, "clearance"), (-0.1, "interference")]:
            result = self.request("validate", [{**part, "z": z}], enclosure=CASE, clearance=0.5)
            self.assertTrue(any(i["code"] == code for i in result["issues"]))

    def test_lofted_adapter_and_revolved_bore(self):
        tapered = dict(shape="loft", op="add", height=6,
                       points=[[-6,-6], [6,-6], [6,6], [-6,6]],
                       topPoints=[[-3,-3], [3,-3], [3,3], [-3,3]])
        bore = dict(shape="revolve", op="cut", points=[[0,0], [2,0], [1,6], [0,6]])
        part = body("adapter", features=[tapered, bore])
        result = self.request("export", [part], formats=["3mf", "step", "stl"])
        item = result["bodies"][1]
        # Frustum integral (h/3) * (A1 + A2 + sqrt(A1*A2))
        self.assertAlmostEqual(item["volume"], 2*(144+36+72) - 2*math.pi*(4+1+2), 4)
        self.assertEqual(len(result["files"]), 3)
        self.assertEqual(item["solids"], 1)

    def test_render_png(self):
        for view in ("iso", "front", "side", "top"):
            self.request("render", [body("a")], view=view)
            with Image.open("assembly.png") as image:
                self.assertEqual(image.size, (960, 720))
                self.assertGreater(len(image.getcolors()), 2)

    def test_worker_protocol(self):
        request = dict(action="preview", bodies=[body("../€部品")], board=BOARD)
        proc = subprocess.run([sys.executable, "-I", "-B", worker.__file__],
                              input=json.dumps(request, ensure_ascii=False).encode(),
                              capture_output=True, check=True, timeout=60)
        report = json.loads(proc.stdout)
        self.assertEqual(report["files"], [dict(id="../€部品", file="part-0.stl")])


if __name__ == "__main__":
    unittest.main()
