"""Kernel-level integration coverage for parametric parts and motion checks."""
import math
import unittest

from test_worker import CASE, FEATURE, body
import test_worker
import worker


ENCLOSURE = {
    **CASE,
    "lip": dict(width=1.2, height=2, gap=0.3),
    "retention": [dict(x=26, y=36, radius=1.3, holeRadius=0.6, clearanceRadius=0.9)],
}


class ModelingTests(unittest.TestCase):
    setUp = test_worker.WorkerTests.setUp
    request = test_worker.WorkerTests.request

    def test_mechanical_presets_make_closed_meshes(self):
        examples = [
            dict(shape="hinge", radius=2, height=8, width=5, thickness=1, holeRadius=1),
            dict(shape="fastener", radius=2, height=8, headHeight=2, headRadius=3),
            dict(shape="gear", module=1, teeth=20, height=3, holeRadius=1),
            dict(shape="snap", width=3, depth=1, height=7, thickness=1),
            dict(shape="thread", radius=2, pitch=0.7, height=5),
            dict(shape="sweep", path=[[0, 0, 0], [2, 3, 4], [0, 5, 7]], radius=0.7),
            dict(shape="spline", points=[[-1, 0], [0, 1], [1, 0], [0, -1]], height=2),
        ]
        for f in examples:
            with self.subTest(f["shape"]):
                shape = worker.build_body(body(f["shape"], features=[dict(op="add", **f)]), {})
                self.assertEqual(len(shape.Solids()), 1)
                self.assertTrue(shape.isValid())
                dimensions = worker.bounds(shape)["size"]
                self.assertEqual(len(worker.export_part(shape, f["shape"], ["stl", "3mf"], False)), 2)
                if f["shape"] == "thread":
                    self.assertGreater(shape.Volume(), math.pi * (2 - 0.7*0.56)**2 * 5)
                    self.assertLess(shape.Volume(), math.pi * 4 * 5)
                if f["shape"] == "gear":
                    self.assertAlmostEqual(dimensions[0], 22)
                if f["shape"] == "hinge":
                    self.assertAlmostEqual(dimensions[0], 9)

    def test_shell_and_sweep(self):
        hollow = body("shell", features=[FEATURE, dict(op="cut", shape="shell", thickness=0.5)])
        shape = worker.build_body(hollow, {})
        self.assertAlmostEqual(shape.Volume(), 4*6*2 - 3*5*1.5)
        line = worker.primitive(dict(shape="sweep", radius=2, path=[[1, 2, 3], [1, 5, 7]]))
        self.assertAlmostEqual(line.Volume(), math.pi * 4 * 5)

    def test_sweep_cuts_a_shelled_tray_without_losing_the_solid(self):
        base = [dict(op="add", shape="box", width=40, depth=25, height=12, fillet=3),
                dict(op="cut", shape="shell", thickness=1.6)]
        cut = dict(op="cut", shape="sweep", radius=2.5, path=[[15,0,7], [20,0,7], [24,1,8]])
        before = worker.build_body(body("tray", features=base), {})
        result = self.request("export", [body("tray", features=[*base, cut])])
        self.assertTrue(result["valid"])
        self.assertEqual(result["bodies"][1]["solids"], 1)
        self.assertLess(result["bodies"][1]["volume"], before.Volume())
        self.assertEqual(len(result["files"]), 1)

    def test_corner_screw_does_not_leave_a_knife_edge_in_lip(self):
        enclosure = dict(ENCLOSURE, cornerRadius=4, openings=[], posts=[],
                         retention=[dict(x=27.3, y=36.55, radius=2.25,
                                         holeRadius=0.95, clearanceRadius=1.25)])
        result = worker.run(dict(action="validate", enclosure=enclosure, bodies=[],
                                 board=dict(test_worker.BOARD, caseWidth=60, caseDepth=78),
                                 minWall=1.2))
        self.assertTrue(result["valid"], result["issues"])
        self.assertFalse(any(i["code"] == "sampled-wall" and "case-lid" in i["ids"]
                             for i in result["issues"]), result["issues"])

    def test_plate_and_lip_clearance(self):
        probe = dict(id="remove", kind="disassembly", movingId="case-lid", distance=20)
        result = self.request("export", enclosure=ENCLOSURE, probes=[probe])
        self.assertTrue(result["valid"], result["issues"])
        self.assertEqual(len(result["files"]), 2)
        self.assertEqual(result["probes"][0]["method"], "solid-sweep")
        self.assertAlmostEqual(result["bodies"][2]["bounds"]["min"][2], 13.4)
        screw = dict(id="driver", kind="tool", x=26, y=36, z=25, distance=-12, radius=0.5)
        clear = self.request("validate", enclosure=ENCLOSURE, probes=[screw])
        self.assertTrue(clear["probes"][0]["clear"])
        blocked = self.request("validate", enclosure=ENCLOSURE, probes=[{**screw, "radius": 1}])
        self.assertFalse(blocked["probes"][0]["clear"])
        self.assertEqual({b["id"] for b in blocked["probes"][0]["obstructions"]}, {"case-base", "case-lid"})

    def test_connector_corridor_rotates_and_respects_clearance(self):
        probe = dict(id="usb", kind="connector", width=9, depth=2, z=5, y=-35, distance=-12, axis="y")
        clear = self.request("validate", probes=[probe], enclosure=CASE)["probes"][0]
        self.assertTrue(clear["clear"])
        self.assertEqual(clear["method"], "corridor")
        self.assertGreater(clear["closestGap"], 0.3)
        tight = self.request("validate", probes=[{**probe, "clearance": 1}], enclosure=CASE)
        self.assertFalse(tight["valid"])
        self.assertEqual(tight["probes"][0]["obstructions"][0]["overlapVolume"], 0)
        # An X extrusion rotated clockwise by 90 degrees points towards -Y.
        rotated = dict(id="port", kind="connector", radius=2, z=5, y=-35, axis="x", angle=90, distance=12)
        result = self.request("validate", probes=[rotated], enclosure=CASE)
        self.assertAlmostEqual(result["probes"][0]["closestGap"], 0.5)

    def test_actual_motion_hits_mid_travel_even_if_endpoints_clear(self):
        moving = body("carriage", z=6)
        stop = body("stop", x=8, z=5, features=[{**FEATURE, "width": 0.1}])
        probe = dict(id="slide", kind="assembly", movingId="carriage", distance=20, axis="x")
        for action in ("validate", "preview", "export"):
            result = self.request(action, [moving, stop], probes=[probe])
            self.assertFalse(result["valid"])
            path = result["probes"][0]
            self.assertEqual(path["method"], "solid-sweep")
            self.assertAlmostEqual(path["obstructions"][0]["overlapVolume"], 0.1*6)
            if action == "preview":
                self.assertEqual(len(result["files"]), 2)
            else:
                self.assertEqual(result["files"], [])

    def test_button_reach_target(self):
        probe = dict(id="press", kind="button", radius=1, z=7, distance=-4, reachId="switch")
        switch = body("switch", role="reference")
        issues = self.request("validate", [switch], probes=[probe])["issues"]
        self.assertTrue(any(i["code"] == "unreachable" for i in issues))
        hit = self.request("validate", [switch], probes=[{**probe, "distance": -5}])
        self.assertTrue(hit["valid"])
        self.assertAlmostEqual(hit["probes"][0]["reachGap"], 0)
        overshoot = self.request("validate", [switch], probes=[{**probe, "distance": -6}])
        self.assertFalse(overshoot["valid"])

    def test_ignore_host_and_optical_window(self):
        led = body("led", role="reference")
        lens = body("lens", z=8, role="reference")
        probe = dict(id="view", kind="sightline", attachedTo="led", radius=1, z=1, distance=10)
        blocked = self.request("validate", [led, lens], probes=[probe])
        self.assertEqual([o["id"] for o in blocked["probes"][0]["obstructions"]], ["lens"])
        clear = self.request("validate", [led, lens], probes=[{**probe, "ignore": ["lens"]}])
        self.assertTrue(clear["valid"])

    def test_unsupported_sweep_explicitly_uses_conservative_envelope(self):
        moving = body("disk", features=[dict(shape="cylinder", op="add", radius=3, height=2)])
        probe = dict(id="slide", kind="disassembly", movingId="disk", axis="x", distance=10)
        report = self.request("validate", [moving], probes=[probe])
        self.assertEqual(report["probes"][0]["method"], "bounds")
        self.assertTrue(any(i["code"] == "motion-envelope" for i in report["issues"]))
