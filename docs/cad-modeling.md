# Mechanical features, access checks and Blender exchange

Use the [agent CAD workflow](agent-cad.md) to inspect a circuit and try a
`patch` with `action: "validate"`. The examples below use millimetres. Positive X
points right, positive Y points back and positive Z points up from the top
center of the board. Angles run clockwise in degrees when seen from above.

## Build a solid

A body starts from a STEP asset or an `add` feature. Subsequent features modify
the current solid in order with `add`, `cut` or `intersect`. The feature
coordinates are local to the body. Here is an example `patch` for a hollow tray
with a smooth channel through one side.

```json
{
  "upsert": [{
    "id": "tray",
    "label": "Cable tray",
    "role": "printable",
    "accuracy": "estimated",
    "x": 70, "y": 0, "z": 0, "angle": 0,
    "features": [
      {"op":"add","shape":"box","width":40,"depth":25,"height":12,"fillet":3},
      {"op":"cut","shape":"shell","thickness":1.6},
      {"op":"cut","shape":"sweep","radius":2.5,"path":[[15,0,7],[20,0,7],[24,1,8]]}
    ]
  }]
}
```

The default extrusion axis is +Z. `axis: "x"` rotates the local section so
width points toward −Z and depth toward +Y. With `axis: "y"`, width points
toward +X and depth toward −Z. The worker then applies `angle`, followed by
`x`, `y`, `z`. Omit repeated closing vertices from all profiles.

| Shape | Dimensions and local geometry |
| --- | --- |
| `box`, `cylinder` | `width`, `depth`, `height` or `radius`, `height`. Origin at base center. |
| `polygon` | `points` in XY, extruded to `height`. |
| `spline` | `points` in XY interpolate a smooth periodic curve extruded to `height`. A spline can extend past its points. |
| `sweep` | Circular `radius` along `path` of 2–64 XYZ points. Two points give a straight span. More points give a smooth interpolating spline. Keep bend radii large enough to prevent self-intersections. |
| `loft` | Ruled transition from XY `points` at Z=0 to `topPoints` at `height`. Align the winding and starting corners. |
| `revolve` | Full turn about Z of a closed `points` section in radius/Z coordinates. See the [fan adapter](examples/cad-fan-adapter.json). |
| `shell` | Use `op: "cut"` and inward `thickness` on one existing solid. Opens its highest Z face or faces. Omit placement fields. Use a flat top and check offset faces around tight corners. |
| `thread` | Major `radius`, axial `pitch` and `height` of 2–30 pitches. Single-start right-hand helical ridge. Minor radius equals major radius minus 0.56 pitch. Use a pitch smaller than the major radius. |
| `fastener` | Plain shaft of `radius` and `height`, plus a hex cap of circumradius `headRadius` and additional `headHeight`. |
| `hinge` | One Z-axis knuckle of `radius`, `holeRadius` and `height`. A leaf of `thickness` extends `width` beyond the barrel along +X. Build matching leaves and pin separately. |
| `snap` | Upright cantilever of `width` in X, `depth` in Y and `height`. The barb projects `thickness` toward +Y and tapers over twice that height. |
| `gear` | Spur gear with 18–80 `teeth`, metric `module`, axial `height` and `holeRadius` (zero for solid). Pitch diameter equals module × teeth. Segmented involute flanks use a 20° pressure angle. |

Only boxes, polygons and cylinders support feature-level `fillet` or `chamfer`.
These affect upright edges of prismatic shapes and rims of cylinders.
Modeling operations may fail on self-intersections or zero-thickness joins.
Overlap additions by a small amount and extend cuts through the intended
material. The presets give starting geometry. Threads have a generic
truncated profile. Gears omit backlash and root fillets. Check printed fits,
strength, motion, clearances and actual hardware separately.

## Fit the lid

An optional `lip` adds a continuous locating rim beneath the lid. `gap` is the
per-side inset from the inner wall. A `retention` entry creates a floor-to-lid
boss with a blind pilot hole and a matching clearance hole in the lid.
A square relief around each boss keeps the lip ends full-width when it passes through the rim. Allow room outside the board and measure
the actual screw dimensions. The example below illustrates geometry for a
50 × 70 mm board.

```json
{
  "board":{"caseWidth":64,"caseDepth":84,"caseHeight":25},
  "enclosure":{
    "wall":2,"floor":2,"lid":2,"cornerRadius":3,
    "posts":[],"openings":[],
    "lip":{"width":1.2,"height":2,"gap":0.3},
    "retention":[
      {"x":28,"y":38,"radius":3,"holeRadius":1.25,"clearanceRadius":1.7},
      {"x":-28,"y":-38,"radius":3,"holeRadius":1.25,"clearanceRadius":1.7}
    ]
  },
  "probes":[
    {"id":"remove-lid","kind":"disassembly","movingId":"case-lid","axis":"z","distance":30},
    {"id":"driver","kind":"tool","x":28,"y":38,"z":45,"radius":2.5,"distance":-22}
  ]
}
```

Supply the entire enclosure to replace it. Supply the whole `probes` list to
replace existing checks. Use `[]` to clear checks. Posts supporting the
board are separate from lid fasteners. Verify screw access with a matching
tool envelope and account for the screw head, material, pilot depth and
assembly sequence.

## Test functional access

Checks run on validation, preview and export. Put a probe at the start of
the required path, set a signed `distance` along the selected `axis` and
choose its cross-section. Use `radius` or the pair `width`, `depth`. A
negative distance reverses travel. The section begins at the given location.
For an anchored connector, provide the actual plug envelope, insertion
depth and cable space. Place the start inside the mating area and extend
past the outer wall. Use separate probes for different sections of a plug.

```json
{
  "probes":[
    {"id":"plug","kind":"connector","attachedTo":"cpu","anchor":"USB","axis":"y",
     "width":12,"depth":7,"distance":25,"clearance":0.4},
    {"id":"screen","kind":"sightline","attachedTo":"display",
     "z":4,"width":22,"depth":11,"distance":40},
    {"id":"press","kind":"button","x":10,"y":0,"z":15,"distance":-8,
     "radius":1.5,"reachId":"switch","reachTolerance":0.1}
  ]
}
```

Replace the example IDs, anchors, poses and sizes with measured values.
`attachedTo` constrains the probe to a component pose. An optional
`anchor` offsets and rotates it further. The host is excluded from
obstruction checks. `ignore` lists other body IDs to exclude, for example a
transparent window or hardware already removed at that stage of disassembly.
Use exclusions sparingly. Missing references are rejected.

- `connector`, `tool`, `sightline`, `button`, `assembly` and `disassembly` label
  the purpose. All use the same geometric test. A sightline checks a finite
  corridor. It does not simulate optics.
- Probe `clearance` defaults to zero. Touching is allowed at zero. Any
  positive overlap above the kernel tolerance blocks the path. Specify
  `reachId` to require the end face to reach a named body. `reachTolerance`
  is the allowed end gap in mm, default zero. Clearance excludes that target.
  Penetration still fails. For a moving switch, model the rest and fully
  depressed states separately.
- For motion, supply `movingId`, `axis`, optional clockwise `angle` and
  `distance`. The translation starts at the installed pose. A reverse path
  describes insertion. A single moving body excludes its own initial
  geometry. Children remain stationary. Check each step separately.
- In `report.probes`, `corridor` uses the swept circular or rectangular volume.
  `solid-sweep` unions the moving body with extrusions of its leading faces.
  This supports planar faces and cylinders parallel to travel. Other surfaces
  or bodies above 200 faces use `bounds`, a conservative swept bounding box
  that may report false positives. These tests cover straight travel.
  Hinged motion, deformation, latching force and flexible cables require
  separate evaluation.
- Review `closestGap`, `closestId`, `reachGap` and `obstructions`. Distances
  are in mm and overlaps in mm³. `checks` counts detailed clearance tests
  after skipping bodies beyond the current nearest gap. `blocked-path`
  and `unreachable` errors prevent export of affected bodies. A preview
  remains available for diagnosing these errors.

## Exchange sculpted meshes with Blender

Use [jumperbench_stl.py](../scripts/blender/jumperbench_stl.py) in Blender's
Python console. The helper works with **binary STL in millimetres**. It reads
scene scale, applies world transforms and evaluated mesh modifiers to the
export copy and preserves the original object and modifiers.

1. Export one part as STL from CAD and save its file. In the console, point
   `run_path` to your checkout and `read_stl` to that file.

   ```python
   from runpy import run_path
   jb = run_path(r"C:\projects\JumperBench\scripts\blender\jumperbench_stl.py")
   part = jb["read_stl"](r"C:\parts\part-0.stl")
   ```

2. The new object appears at its assembly coordinates. Selection stays
   unchanged. Select the new mesh for editing, then return to Object Mode.
   Keep a copy of your editable Blender source.
3. Export the edited object. Pass it explicitly or omit the second argument
   to export the only selected mesh. Choose a new filename each time.

   ```python
   jb["write_stl"](r"C:\parts\cover-sculpt.stl", part)
   ```

4. Supply the file bytes as `base64` with `action: "importStl"`. The service
   checks the mesh independently and returns an `assetId` for a faceted STEP
   solid. Use the asset on a body with `features: []`. For a standalone body
   already in world coordinates, set X, Y, Z and angle to zero. Component
   replacements instead use coordinates relative to the component pose.
   Verify the returned bounds, pose, volume and interfaces.

Export one connected, closed, consistently oriented solid with at most
12,000 triangles after modifiers. Remove self-intersections and simplify
dense meshes before exchange. This round trip transfers geometry. Materials,
textures, animation, named anchors, the modifier stack and editable CAD feature
history stay in their original files. Keep precision holes and fittings in
parametric CAD when possible.
