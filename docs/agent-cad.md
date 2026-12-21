# Agent CAD for JumperBench

An agent can build solid parts around a saved circuit, check the assembly and
publish its preview to **3D → CAD**. The mechanical design has its own history.
Editing it leaves the schematic, wire checklist and firmware alone.

## Local setup

Build the checkout with Node as described in [Contributing](../CONTRIBUTING.md).
The optional solid modeling engine uses CadQuery. The following PowerShell example
uses Python 3.12 and keeps dependencies in the checkout's ignored artifacts folder.

```powershell
py -3.12 -m venv .local-artifacts/cadenv
.local-artifacts/cadenv/Scripts/python.exe -m pip install -r packages/server/cad/requirements.txt
$env:JUMPERBENCH_CAD_PYTHON = (Resolve-Path .local-artifacts/cadenv/Scripts/python.exe).Path
npm ci
npm run build
```

On macOS and Linux, use `python3.12 -m venv .local-artifacts/cadenv` and the
`bin/python` executable in that environment. Set `JUMPERBENCH_CAD_PYTHON`
in the process launching the server. With no override, the worker tries
`python` on Windows or `python3` elsewhere.

Run the local MCP server or live viewer with that environment. For a source
checkout, [configure your MCP host](../README.md#connect-an-ai-assistant)
to run `packages/server/dist/cli.js`. For a [packaged installation](software-updates.md#connect-an-mcp-host),
use the installed launcher and the package's `cad/requirements.txt`.
Two processes sharing `JUMPERBENCH_DATA_DIR` see the same saved assemblies.
Use a separate data directory for experiments. The static demo and standalone
HTML retain the [browser layout](perfboard-3d.md). Solid modeling needs the
local server. Existing layouts, previews and downloads can be read without Python.

For native toolpaths, configure the optional [local slicer](cad-manufacturing.md)
before starting the server. Linux hosts also need the Gmsh runtime libraries
listed in the [integration workflow](../.github/workflows/cad.yml).

## Review an agent's work

Open **3D → CAD** in the local viewer. An agent publishing a preview updates
the shared model. In **Model**, toggle the lid, individual solids or whole layers to inspect
the interior. Select a body to review its dimensions and source. **Illustrations**
substitutes familiar component graphics for estimated envelopes. Use the actual
solids when reviewing fit. The visible scene can also be exported as GLB.

The **Layout** workspace contains the Board, Parts and Enclosure tabs.
In **CAD → Files**, use **Copy to browser**
to copy shared dimensions and placements before changing them. **Share browser layout**
replaces the server layout while retaining custom bodies, constraints and the CAD
case. Rebuild the preview after changing the layout. A browser layout JSON
download contains layout settings only.

In **Checks**, inspect geometry warnings and the results of access probes.
Click a warning linked to a body to inspect that body in **Model**.

Open **Print** for the print review. Expand the notes and check reported errors. Choose a
part and click the layer image to enlarge it. To inspect a different layer,
enter a layer number beside **Run print review**. Choose a [printer profile](cad-manufacturing.md#choose-a-printer-profile)
or use **Edit settings** to try a different material, nozzle or build volume.
The viewer rechecks all printable parts and replaces the shared review.
In **Files**, download the review ZIP or individual manufacturing files.
Use **Save backup** for editable CAD data.

## Agent workflow

Call `manage_cad_assembly` with the saved `diagramId` and an `action`.
MCP returns compact responses by default. The viewer requests full data.
The local HTTP endpoint `POST /api/cad` always uses the full format.
Omit the MCP-only `detail` and `topic` fields when using HTTP.
Use **inspect** first. The assembly revision is independent of the circuit revision.
Pass the most recent assembly revision as `expectedRevision` for changes,
including preview and export. On conflict, inspect and reconcile edits before retrying.

| Action | Input and result |
| --- | --- |
| `schema` | Read coordinates, editing guidance and an example. Add a `topic` for a specific contract. |
| `inspect`, `poll` | Read the assembly overview or selected bodies, or just check versions and freshness. |
| `edit` | Submit a `patch`. Merge board fields or component edits, upsert whole bodies by ID, remove IDs or replace the enclosure. |
| `saveLayout`, `undo`, `redo` | Replace the shared layout or step through the last ten saved design changes. |
| `importStep` | Supply `path` inside the linked circuit workspace or `base64` STEP data, up to 32 MiB. Receive an asset ID, bounds, volume and solid count. |
| `validate` | Check solids, interference, optional `clearance` and `minWall` in mm. |
| `measure` | Pass two body `ids` for shortest surface distance and overlap volume. |
| `render` | Get an agent-readable PNG. Filter by `ids` and choose `view` from iso, top, side or front. |
| `preview` | Compute and share binary STL meshes and geometry checks with the live viewer. |
| `export` | Request `formats` from step, stl and 3mf. Select `ids` or export all printable bodies. Generates separate files per body. |
| `mesh` | Check a file by current token. Include `"detail":"full"` to transfer base64. |
| `references` | [Look up components, acquire vendor drawings, check dimensions and reconstruct calibrated photos](cad-references.md). |
| `importStl` | Convert one closed STL in mm supplied as `base64` to a faceted STEP asset. See [Blender exchange and modeling](cad-modeling.md). |
| `stress` | Analyze a single printable body with a distributed static load. |
| `profiles` | List built-in printers and manage shared custom profiles using `printer.op`. Pass a `profileId` to slice or workflow. |
| `slice` | Trial [manufacturing check](cad-manufacturing.md) with optional patch. Include `"detail":"full"` for a layer image. |
| `workflow` | Publish the design, preview, access report and eligible manufacturing files in one revision. |
| `backup`, `restore` | Check archive size, fetch its `base64` with `"detail":"full"`, or replace CAD history from a backup. |

### Choose how much to read

Use these MCP arguments with your own circuit and body IDs.

| Task | Request |
| --- | --- |
| See placements, size envelopes, confidence, board and case dimensions | `{"diagramId":"my-controller","action":"inspect"}` |
| Get one part's editable geometry, evidence, local edits, world anchors, dependent bodies, associated openings and probes | `{"diagramId":"my-controller","action":"inspect","ids":["cpu"]}` |
| Get the editable case and all probes before replacing them | `{"diagramId":"my-controller","action":"inspect","ids":["case-base"]}` |
| Read every saved check and print setting | `{"diagramId":"my-controller","action":"inspect","detail":"validation"}` |
| Find file tokens for a specific body | `{"diagramId":"my-controller","action":"inspect","detail":"files","ids":["case-lid"]}` |
| Read the complete design, preview metadata, reports and files together | `{"diagramId":"my-controller","action":"inspect","detail":"full"}` |
| Learn one modeling contract | `{"diagramId":"my-controller","action":"schema","topic":"modeling"}` |

Schema topics are `layout`, `modeling`, `enclosure`, `probes`, `references`,
`printing`, `stress`, `patch` and `design`. Omit `topic` and use `"detail":"full"`
to retrieve them together. A compact inspection is a summary. Read the actual
features before modifying a custom body. A size from `boundsSize` describes
the world-aligned bounding box of a previously built solid.

After an edit, look at `changes` for affected placements, dependent openings
and probes. A board change can affect every automatic placement. Inspect again
if `inspectAgain` is present. `needsValidation` flags missing current checks.
Always validate the complete assembly after a change. An unlinked obstacle
can cause interference even when it is absent from the edit response.
Read all warnings, errors and failed probes in `report` even for a targeted
inspection. Resolve `missingIds` and `resolutionError` before relying on results.
Use `"detail":"full"` with a trial operation for complete results. For saved
edits and reviews, inspect again to expand the data without repeating a write.
The viewer's **Files** panel transfers binary downloads outside the conversation.

**Try before saving.** Supply the proposed `patch` to validate, render or
measure to evaluate it without changing the saved design. Correct warnings or
missing evidence, then use edit, preview and export. Reuse the same clearance
and wall targets on each geometry check. Reopening an edited circuit can mark
previous meshes stale. Review any missing attachments and rebuild.

### Review and corrections

Start with [component evidence](cad-references.md), model the case, then define
[access probes](cad-modeling.md) for the use and removal of each moving part.
The following request assumes the case and probes already exist. Use a fresh
revision and omit any corrections the agent should leave to the designer.

```json
{
  "action": "workflow", "diagramId": "my-controller", "expectedRevision": 3,
  "minWall": 1.2, "clearance": 0.4,
  "corrections": { "thicken": true, "fitCase": true, "openAccess": true, "maxPasses": 2 },
  "profile": { "preset": "pla", "engine": "prusa", "nozzle": 0.4, "layerHeight": 0.2 }
}
```

The worker can thicken walls and bosses, enlarge the case around reference
bounds and cut openings for obstructed access corridors. It validates the
proposals for up to three passes. To add lid slots, include a `vents` object
such as `{"x":0,"y":-12,"width":3,"length":18,"count":5,"spacing":6}` in
`corrections`. Slots are applied after those passes. Recheck hole positions,
ventilation and seating after any change. Components stay where specified.

A completed run publishes the resulting design even when review is blocked.
Inspect `review.changes`, `review.reasons`, `report.issues` and
`report.probes`. In full results, geometry checks are under `preview.report`.
Use `undo` to reverse a design change. A failed
worker or revision conflict leaves the prior shared design in place.

- **Blocked** means there are unresolved errors or no eligible output. Parts
  outside the reported conflicts can still have review files. Use these only
  for inspection.
- **Needs review** indicates unresolved warnings or missing checks, including
  geometric-only slicing. Review the evidence and slicer assumptions.
- **Checks passed** covers only the specified digital checks. Confirm the
  hardware measurements, assembly sequence and printer tolerances separately.

The worker compares independent STL measurements with solid volume and bounds
before slicing. The ZIP contains the design, report, images and each eligible
part in STEP, STL and 3MF. No machine commands are included. Allow several
minutes for large workflows. Use `ids` to review selected printable parts.

### Static load example

For a solid with opposite planar ends, choose the fixed and loaded faces by
their extreme world coordinates. Replace the example modulus, Poisson ratio
and total force with evidence for the intended material and load.

```json
{
  "action": "stress", "diagramId": "my-controller", "ids": ["bar"],
  "load": { "fixed": "-x", "loaded": "+x", "forceN": [100,0,0],
            "youngMPa": 1000, "poisson": 0.3, "meshMm": 1 }
}
```

The solver uses first-order tetrahedra, fully fixed support, isotropic linear
elasticity and a distributed force. Compare displacement and von Mises stress
across progressively smaller mesh sizes. Concentrated peaks can be mesh
dependent. Layer adhesion, infill, creep, snap-fit deformation and fatigue
are outside the model.

### Example enclosure

With a saved circuit containing a component named `cpu` using the C3 SuperMini
template, try this request. Replace the circuit ID and revision with the values
from your viewer. The cut follows the USB anchor. Confirm that it reaches the
wall at the actual component position.

```json
{
  "action": "validate",
  "diagramId": "my-controller",
  "expectedRevision": 0,
  "minWall": 1.2,
  "clearance": 0.4,
  "patch": {
    "board": { "caseWidth": 60, "caseDepth": 78, "caseHeight": 22, "standoff": 4 },
    "edits": { "cpu": { "x": -10, "y": 21, "lift": 3, "angle": 0 } },
    "enclosure": {
      "wall": 2, "floor": 2, "lid": 2, "cornerRadius": 4,
      "posts": [],
      "openings": [
        { "op": "cut", "shape": "box", "attachedTo": "cpu", "anchor": "USB",
          "axis": "y", "width": 13, "depth": 6.5, "height": 15, "fillet": 1 }
      ]
    }
  }
}
```

The generated `case-base` is hollow. `case-lid` is a separate flat cover.
Posts use x, y, radius and holeRadius. Check the actual hole locations.
Allow for your own retention method and connector reach. This example omits
lid fasteners. The interior is centered, and standoff is the space below the board.

### Geometry and references

- All dimensions are in millimetres. The center of the board top is (0, 0, 0).
  X points right, Y toward the back and Z up. Positive angles turn clockwise
  viewed from above. Components use a lift from the board. Custom solids use
  their own XYZ origin and can rotate independently.
- Built-in references are approximate cylinders or boxes. Replace a component
  with a `reference` body using its ID. Its transform is relative to the circuit
  component. Set `assetId` to use a STEP solid as the starting geometry.
  STEP preserves its source coordinates. Use a local offset to align its datum,
  and define the anchors in the replacement frame. A STEP file supplies solids
  without the author's parametric history.
- A replacement retains its `"binding": "component"` when its circuit part is
  removed. Review `resolutionError` in `inspect`. Generation stays blocked until
  you restore the component or fix the reference. To remap the model, remove
  the old ID and upsert the body with the new component ID in one patch. To
  detach it, explicitly upsert the body with `"binding": "standalone"` and
  board-relative coordinates. Review dependent openings and attachments too.
  Older designs with unmatched references may need this confirmation.
- Use a new ID and role `printable` for custom parts. Body features run in order.
  Start with an add or a STEP asset. Add, cut or intersect boxes, cylinders,
  extruded polygon sketches, lofts between profiles and revolved radius/Z profiles.
  Box/polygon vertical edges and cylinder rims support fillets or chamfers.
  See the [fan adapter patch](examples/cad-fan-adapter.json). Its 40 mm flange,
  tapered duct, turned outlet and screw holes demonstrate editable geometry.
- `attachedTo` references another body. An optional `anchor` names a local datum.
  Each child pose composes with the parent so changing a component also moves
  its children and anchored case cuts. A missing parent or cycle is rejected.
- `estimated` is the default confidence for generated parts. Other labels
  (`reconstructed`, `measured`, `manufacturer`, `verified`) require a source.
  Changing the model, size or lift resets the placement to `estimated` unless
  new evidence is supplied. Moving or rotating a part preserves its label.
  These labels describe supplied evidence. They do not independently verify it.
  Check the exact board revision, pin alignment, connector center and dimensions
  against the hardware or a dimensioned drawing. A photo alone is insufficient.

## Limits and verification

The CAD board is a solid envelope. Its visible holes are layout guides.
Solder, leads, cable bends, mounting hardware and ventilation are excluded
unless explicitly modeled. The worker checks positive volumes and intersections
and tests triangle edge pairing for STL and 3MF. A selected part with a detected
error cannot be exported. Other parts may still have issues, so review the full
report. Wall checks cover case dimensions, posts and overall extents. Additional
face samples can miss thin regions. Check the slicer preview, measure the hardware
and print a small fit sample before committing to a complete enclosure.

The 32 MiB `.jbcad` backup contains the design, mechanical undo and redo
history, and STEP assets required by those designs. Restore requires the
same saved circuit ID, specification and board placements. Renaming the
circuit is fine if the board dimensions inferred from its title stay the same.
For backups made before this change, keep the original title in circuit history
or temporarily rename the circuit back before restoring. Restoring replaces
the CAD history and clears generated files. Run the review again. Keep a
separate copy of the circuit and the library of reusable references.

The local data directory keeps `cad/<circuit hash>/assembly.json`, STEP assets
and generated files. Back up this directory with the circuit. A wiring JSON export
does not include CAD data. Keep imported files from trusted sources. The CAD
worker accepts declarative data and runs with the server user's local permissions.

Run `python -B -m unittest discover -s packages/server/cad -v` using the CAD
environment to test the kernel. With `JUMPERBENCH_CAD_PYTHON` set, `npm test`
also exercises the live worker round trip.
