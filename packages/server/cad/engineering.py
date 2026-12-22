"""Isolated CAD interchange and static linear-elastic screening in mm, N, MPa."""
import json
import os
from pathlib import Path
import sys

import numpy as np


def load_mesh(filename):
    import trimesh
    import manifold3d as m3d
    mesh = trimesh.load_mesh(filename, file_type="stl", process=True)
    if mesh.is_empty or not np.isfinite(mesh.vertices).all() or not mesh.is_volume:
        raise ValueError("Supply a closed, consistently oriented STL with positive volume.")
    check = m3d.Manifold(m3d.Mesh(np.ascontiguousarray(mesh.vertices, dtype=np.float32),
                                 np.ascontiguousarray(mesh.faces, dtype=np.uint32)))
    if check.status() != m3d.Error.NoError or check.is_empty():
        raise ValueError("The independent mesh reader rejected this solid.")
    return mesh


def mesh_reference(filename):
    import cadquery as cq
    mesh = load_mesh(filename)
    if len(mesh.faces) > 12000 or len(mesh.split(only_watertight=False)) != 1:
        raise ValueError("Import one connected solid at a time with up to 12000 triangles.")
    # Stitch a faceted boundary. Preserve the source origin, winding and millimetres.
    faces = []
    for triangle in mesh.triangles:
        wire = cq.Wire.makePolygon([cq.Vector(*pt) for pt in triangle], close=True)
        faces.append(cq.Face.makeFromWires(wire))
    shape = cq.Solid.makeSolid(cq.Shell.makeShell(faces))
    if not shape.isValid() or not np.isclose(shape.Volume(), mesh.volume, rtol=1e-4):
        raise ValueError("Faceted conversion changed the solid. Repair or simplify it first.")
    cq.exporters.export(shape.clean(), "faceted.step")
    return dict(files=[dict(id="mesh", file="faceted.step")], triangles=len(faces),
                volume=float(mesh.volume), bounds=mesh.bounds.tolist(), faceted=True)


def tetrahedra(filename, size):
    import gmsh
    from skfem import MeshTet
    gmsh.initialize(["jumperbench", "-nopopup"], readConfigFiles=False)
    try:
        gmsh.option.setNumber("General.Terminal", 0)
        gmsh.option.setNumber("General.NumThreads", 1)
        gmsh.model.add("screen")
        entities = gmsh.model.occ.importShapes(filename)
        gmsh.model.occ.synchronize()
        if len(entities) != 1 or entities[0][0] != 3:
            raise ValueError("Structural analysis requires a single connected STEP solid.")
        if gmsh.model.occ.getMass(*entities[0]) / size**3 > 3500:
            raise ValueError("Choose a larger element size for this solid.")
        gmsh.option.setNumber("Mesh.MeshSizeMin", size * 0.6)
        gmsh.option.setNumber("Mesh.MeshSizeMax", size)
        gmsh.model.mesh.generate(3)
        tags, coords, _ = gmsh.model.mesh.getNodes()
        _, cells = gmsh.model.mesh.getElementsByType(4)
        if len(cells) == 0 or len(tags) > 14000:
            raise ValueError("Mesh is empty or exceeds 14000 nodes. Adjust element size.")
        order = np.argsort(tags)
        conn = order[np.searchsorted(tags[order], cells)]
        return MeshTet(coords.reshape(-1, 3).T.copy(), conn.reshape(-1, 4).T.copy())
    finally:
        gmsh.finalize()


def solve(mesh, settings):
    from skfem import Basis, ElementTetP1, ElementVector, asm, condense, solve as fem_solve
    from skfem.models.elasticity import linear_elasticity, lame_parameters
    import warnings
    from scipy.sparse.linalg import MatrixRankWarning
    basis = Basis(mesh, ElementVector(ElementTetP1()))
    lam, mu = lame_parameters(settings["youngMPa"], settings["poisson"])
    stiffness = asm(linear_elasticity(lam, mu), basis)

    def face(name):
        axis = "xyz".index(name[-1])
        extent = mesh.p[axis]
        plane = extent.max() if name.startswith("+") else extent.min()
        facets = mesh.facets[:, mesh.boundary_facets()]
        on_plane = np.all(np.isclose(extent[facets], plane, atol=1e-5, rtol=0), axis=0)
        if not np.any(on_plane):
            raise ValueError("Choose a flat outer face, not an edge or curved surface.")
        return facets[:, on_plane]

    fixed = np.unique(face(settings["fixed"]))
    loaded = face(settings["loaded"])
    if np.intersect1d(fixed, loaded).size:
        raise ValueError("Choose non-touching fixed and loaded faces.")
    p, q, r = (mesh.p[:, ids].T for ids in loaded)
    area = np.linalg.norm(np.cross(q-p, r-p), axis=1) / 2
    weights = np.bincount(loaded.ravel(), weights=np.tile(area / (3 * area.sum()), 3),
                          minlength=mesh.p.shape[1])
    force = np.array(settings["forceN"])
    rhs = np.zeros(basis.N)
    rhs[basis.nodal_dofs] = force[:, None] * weights
    constrained = basis.nodal_dofs[:, fixed].ravel()
    with warnings.catch_warnings():
        warnings.simplefilter("error", MatrixRankWarning)
        u = fem_solve(*condense(stiffness, rhs, D=constrained))
    disp = u[basis.nodal_dofs]
    grad = basis.interpolate(u).grad[..., 0]
    eps = (grad + grad.swapaxes(0, 1)) / 2
    identity = np.eye(3)[:, :, None]
    sigma = 2 * mu * eps + lam * identity * np.trace(eps)
    dev = sigma - identity * np.trace(sigma) / 3
    vm = np.sqrt(1.5 * (dev**2).sum(axis=(0, 1)))
    residual = (stiffness @ u - rhs)[basis.nodal_dofs]
    reaction = residual[:, fixed].sum(axis=1)
    if not np.isfinite(u).all() or not np.allclose(reaction, -force, atol=1e-5, rtol=1e-4):
        raise ValueError("Force equilibrium failed. Check the connected solid and supports.")
    return dict(nodes=len(mesh.p[0]), elements=len(vm), reactionN=reaction.tolist(),
                loadedAreaMm2=float(area.sum()), meanLoadedDisplacementMm=(disp @ weights).tolist(),
                maxDisplacementMm=float(np.linalg.norm(disp, axis=0).max()),
                peakVonMisesMPa=float(vm.max()), p95VonMisesMPa=float(np.percentile(vm, 95)),
                assumptions="First-order tetrahedra, static distributed force, isotropic linear material. "
                            "Ideal fixed support. Mesh-dependent peaks. No layer adhesion, creep or safety certification.")


def run(req):
    if req["action"] == "stress":
        return solve(tetrahedra(req["path"], req["load"]["meshMm"]), req["load"])
    if req["action"] == "faceted":
        return mesh_reference(req["path"])
    if req["action"] == "audit":
        parts = []
        for item in req["parts"]:
            m = load_mesh(item["path"])
            parts.append(dict(id=item["id"], volume=float(m.volume), size=m.extents.tolist(),
                              components=int(m.body_count), triangles=len(m.faces)))
        return dict(parts=parts)
    raise ValueError("Unknown engineering request")


if __name__ == "__main__":
    output = os.dup(1)
    os.dup2(2, 1)
    try:
        result = run(json.loads(sys.stdin.buffer.read().decode("utf8")))
        text = json.dumps(result, allow_nan=False)
    except Exception as exc:
        text = json.dumps(dict(error=str(exc)[:450] or "Engineering check failed"))
    with os.fdopen(output, "wb") as out:
        out.write(text.encode("ascii"))
