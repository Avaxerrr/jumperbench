# Checking a print in JumperBench

An agent can inspect an enclosure, compare print orientations and review a
layer before handing the design to a slicer. The [CAD guide](agent-cad.md)
covers component references, printable solids and revision handling.

## Check one part

Call `manage_cad_assembly` with the saved circuit ID. Resolve geometry and
access errors first. Select one printable body for a specific image.

```json
{
  "action": "slice",
  "diagramId": "my-controller",
  "ids": ["case-base"],
  "layer": 4,
  "profile": {
    "preset": "pla",
    "engine": "prusa",
    "orientation": "auto",
    "bed": [220, 220, 250],
    "nozzle": 0.4,
    "layerHeight": 0.2,
    "perimeters": 3,
    "infill": 20,
    "supports": false,
    "shrinkage": 0.3,
    "tolerance": 0.2
  }
}
```

`slice` leaves the saved assembly unchanged. Supply a trial `patch` to test
a proposed change. The result includes the first available layer image and
a `manufacturing` report. For a saved review with images for all selected
printable bodies, change the action to `workflow` and supply the current
`expectedRevision` from `inspect`. Review the resulting `review.manufacturing`
and `review.images`. Check `review.status` and `review.reasons` even when a
download is available.

The worker checks each part independently. It accepts up to 32 bodies and
5,000 geometric layers per part, within the server's time and memory limits.
Use smaller selections for complex models. Layer numbers begin at one.
Omit `layer` for a middle layer. If a part has fewer layers than requested,
its image shows the last available layer.

## Read the results

- **Build volume.** Each entry in `parts` gives the chosen orientation and
  dimensions in mm. `+z` means the original positive Z axis points up.
  `turn90` indicates an additional bed-plane rotation to fit the rectangle.
  An oversized part has an error and no layer image. Automatic selection
  prioritizes fit, flat contact, less projected overhang, larger contact area
  and then lower height. `orientations` lists all six axis choices. Check the
  recommendation against load direction, visible faces and access for removing
  support material. Exports keep the CAD orientation.
- **Layers.** `geometryLayers`, `detachedLayers`, `narrowLayers` and
  `emptyLayers` refer to equally spaced geometric sections. A detached island
  has no area in common with the part in the previous section. A bridge or
  support may change how the printer handles it. Toolpath layers can include
  extra support levels or omit empty levels. Use `layerZ` in mm to locate
  the preview in the printed part.
- **Overhangs.** `overhangArea` sums projected downward triangles above
  the bed beyond the configured angle. `unsupportedArea` sums cross-section
  area extending beyond the previous section's angle allowance. Both use
  mm². Neither predicts droop or proves that all support contacts are adequate.
- **Fit.** `predictedSize` applies uniform linear contraction to the chosen
  dimensions. `shrinkageMm` gives the estimated loss on each axis. A loss
  exceeding `tolerance` triggers a warning. `compensationPercent` is the
  suggested total scale, where 100 means unchanged. The worker never resizes
  manufacturing exports. Check shrinkage with a sample of your own filament
  and avoid applying compensation twice.
- **Consumption.** `filamentMm`, `materialGrams` and `timeMinutes` appear
  per part and in `totals`. Totals assume separate prints. Check the
  individual `engine` and the error list before using the estimates. If
  PrusaSlicer rejects a part, the report flags an error and can still show
  a geometric section.

## Printer profile

Every profile field is optional. Lengths are in mm. The presets are
illustrative starting values. Replace them with your measured settings.

| Field | Default | Accepted values |
| --- | --- | --- |
| `engine` | `auto` | `auto`, `builtin`, `prusa` |
| `preset` | `pla` | `pla`, `petg`, `abs` |
| `bed` | `[220, 220, 250]` | Width, depth and height, each 10–2000 |
| `orientation` | `auto` | `auto`, `+z`, `-z`, `+x`, `-x`, `+y`, `-y` |
| `nozzle` | 0.4 | 0.1–2 |
| `layerHeight` | 0.2 | 0.03–1 and at most 80% of nozzle diameter |
| `filamentDiameter` | 1.75 | 1–4 |
| `perimeters` | 2 | 1–20, whole numbers |
| `infill` | 20 | 0–100% |
| `speed` | 50 | 1–500 mm/s |
| `overhangAngle` | 45 | 0–89° from vertical |
| `supports` | `false` | `true` or `false` |
| `density` | PLA 1.24, PETG 1.27, ABS 1.04 | 0.1–10 g/cm³ |
| `shrinkage` | PLA 0.3, PETG 0.5, ABS 0.8 | 0–10% |
| `tolerance` | 0.2 | 0–10 |

**Native slicing.** `auto` uses PrusaSlicer if `JUMPERBENCH_SLICER` is set.
`prusa` requires it. The worker creates an isolated temporary profile,
slices the oriented STL and reads paths, time and material estimates. In
the PNG, teal denotes shells, blue denotes fill, orange denotes bridges and
pink denotes supports. Stroke width represents the nominal nozzle. The
temporary G-code is discarded. No printer connection is used. Prepare the
actual job with a calibrated printer profile in your own slicer.

**Built-in sections.** `builtin` intersects triangles with horizontal planes
and reconstructs polygons with holes. Its PNG shows estimated solid, infill
and overhang regions. Consumption uses nozzle-width perimeters, three full
top and bottom layers, sparse interior fill and a rough 15% support-volume
estimate if enabled. Time assumes continuous extrusion at the requested
speed plus one second per layer. It omits acceleration, travel, heating,
retractions and machine-specific behavior. Use native slicing for actual
toolpath review.

## Local and cross-platform checks

Use Python 3.12 and Node.js 22 in an isolated checkout. Run these commands
from the repository root. On Ubuntu 24.04 install the geometry libraries
before loading Gmsh.

```sh
sudo apt-get update
sudo apt-get install -y libglu1-mesa libxrender1 libxft2 libxcursor1 libxinerama1 libxext6 libsm6
```

On macOS or Linux, create a virtual environment and set the worker interpreter.

```sh
python3.12 -m venv .local-artifacts/cadenv
export JUMPERBENCH_CAD_PYTHON="$PWD/.local-artifacts/cadenv/bin/python"
"$JUMPERBENCH_CAD_PYTHON" -m pip install -r packages/server/cad/requirements.txt
"$JUMPERBENCH_CAD_PYTHON" -B -m unittest discover -s packages/server/cad -v
```

On Windows, use PowerShell.

```powershell
py -3.12 -m venv .local-artifacts/cadenv
$env:JUMPERBENCH_CAD_PYTHON = (Resolve-Path .local-artifacts/cadenv/Scripts/python.exe).Path
& $env:JUMPERBENCH_CAD_PYTHON -m pip install -r packages/server/cad/requirements.txt
& $env:JUMPERBENCH_CAD_PYTHON -B -m unittest discover -s packages/server/cad -v
```

To include native toolpath checks, set `JUMPERBENCH_SLICER` **before** the
tests and before starting the server. Use an absolute executable path in
the server process environment. On Windows use `prusa-slicer-console.exe`.
On Linux, the [Ubuntu PrusaSlicer package](https://packages.ubuntu.com/noble/amd64/prusa-slicer)
provides the console program. On macOS use the executable in the app
bundle under `Contents/MacOS`. Verify the installed executable by running
it with `--help-fff`. The native test skips when this variable is absent.

In the same shell run the application checks.

```sh
npm ci
npm run build
npm test -- packages/core/src/__tests__/cad packages/server/src/__tests__/cad packages/ui/src/assembly
```

The [CAD integration workflow](../.github/workflows/cad.yml) runs on matching
pull requests and can also be started manually. The matrix uses Linux,
Windows and macOS. A manual run can additionally enable native slicing
on Ubuntu through the `native_prusa` input.
