from pathlib import Path
import tempfile
import unittest
import os
import numpy as np
import cadquery as cq
from engineering import run


class EngineeringTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(folder.name)
        self.block = cq.Workplane("XY").box(20, 4, 4).val()
        self.block.exportStep("bar.step")
        self.block.exportStl("bar.stl")

    def test_extension_and_equilibrium(self):
        args = dict(youngMPa=1000, poisson=0, meshMm=1.5, fixed="-x", loaded="+x", forceN=[16, 0, 0])
        case = dict(action="stress", path=str(Path("bar.step").resolve()), load=args)
        out = run(case)
        np.testing.assert_allclose(out["reactionN"], [-16, 0, 0], atol=1e-7)
        # Uniaxial extension FL/(AE), with zero Poisson's ratio for the fixed end.
        self.assertAlmostEqual(out["meanLoadedDisplacementMm"][0], .02, places=6)
        self.assertAlmostEqual(out["peakVonMisesMPa"], 1, places=5)
        args["loaded"] = "+z"
        with self.assertRaises(ValueError):
            run(case)

    def test_independent_mesh_and_faceted_import(self):
        result = run(dict(action="audit", parts=[dict(id="bar", path="bar.stl")]))
        self.assertAlmostEqual(result["parts"][0]["volume"], 320)
        run(dict(action="faceted", path="bar.stl"))
        self.assertAlmostEqual(cq.importers.importStep("faceted.step").val().Volume(), 320)
