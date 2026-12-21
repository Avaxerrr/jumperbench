# Component references for agent CAD

Use the local [agent CAD setup](agent-cad.md) and open a saved circuit.
Call `manage_cad_assembly` with `action: "references"` and a `reference` object.
The same requests work in the local viewer's CAD endpoint. Library records are
shared by circuits in one JumperBench data directory. They do not modify the
circuit or its saved mechanical assembly.

## Identify a component and choose a revision

```json
{
  "action": "references",
  "diagramId": "example",
  "reference": { "op": "identify", "componentId": "cpu" }
}
```

The remaining snippets show just the `reference` object. Substitute the actual
component ID, model revision and measurements for your hardware.

- `{"op":"schema"}` returns the accepted fields and available vendor downloads.
- `{"op":"identify","query":"SC0915"}` looks up markings or a SKU in the board
  catalog and the local library. An exact circuit template match establishes
  which board was specified. Compare the physical board's markings, port
  layout and revision with the drawing.
- `{"op":"search","query":"Pico","offset":0}` lists up to 30 library matches.
  Omit the query to browse everything. Use `{"op":"get","key":"…"}` to inspect
  the complete immutable record including geometry, evidence and local anchors.

### Manufacturer example

The [Raspberry Pi Pico product page](https://www.raspberrypi.com/products/raspberry-pi-pico/)
links to the [R3 STEP archive](https://datasheets.raspberrypi.com/pico/Pico-R3-step.zip)
and [datasheet with mechanical drawing](https://datasheets.raspberrypi.com/pico/pico-datasheet.pdf).
The built-in downloads currently cover this specific non-wireless Pico variant.

```json
{ "op": "acquire", "vendorId": "pico-r3", "file": "drawing" }
```

The PDF is cached under the returned path relative to the JumperBench data
directory. See the mechanical specification on PDF page 7, including four
2.1 ± 0.05 mm mounting holes. That tolerance applies to the drill diameter.

```json
{ "op": "acquire", "vendorId": "pico-r3", "file": "step" }
```

This checks the reviewed file digests, inspects the 17 closed STEP solids,
rotates the PCB into the XY plane with USB facing +Y, centers the PCB and checks
the four mounting centers at X ±5.7 and Y ±23.5 mm. Anchors `mount-1` through
`mount-4` are on the board underside. The board outline is 21 × 51 mm. The
reviewed STEP model spans 21 × 52.3 × 3.73 mm including protrusions. These are
manufacturer model dimensions. Check the actual part, header height and
mating plug clearance before manufacturing.

Only catalogued URLs are fetched, on explicit `acquire` requests. A changed
source file requires a catalog review. Vendor files remain local. Check the
source license before sharing CAD exports or backups that include them.

### Other hardware

Supply a STEP file or reference image as a forward-slash path in the linked
workspace or replace `path` with `base64` file data, up to 32 MiB decoded. Use
`label.model` and `label.revision` for identity. Optional `label.template`,
`label.manufacturer` and `label.sku` improve matching. Include the exact origin
in `source`. This is an evidence note, never a download instruction.

```json
{
  "op": "step",
  "path": "parts/controller.stp",
  "label": { "model": "Controller", "revision": "A" },
  "source": "Supplier drawing 12, revision A",
  "anchors": [{ "id": "plug", "x": 9, "y": 13, "z": 2, "angle": 0 }]
}
```

The worker validates solids and preserves STEP coordinates. The proposed
placement centers the XY bounds and puts the lowest point on Z=0. Adjust the
body offset before applying if the mounting datum differs. Anchors use original
STEP coordinates. A local file starts at estimated accuracy because successful
import cannot establish provenance.

For a model built from drawings or measurements use `op: "save"` with the same
label, source and optional anchors, a CAD `features` array and an `accuracy` of
`estimated`, `reconstructed` or `measured`. Use the board mounting surface as
local Z=0. JumperBench evaluates the solid before adding the library record.

## Reconstruct a planar profile from a photo

First call `{"op":"image","path":"parts/module.png"}`. Use a JPEG, PNG or WebP
up to 24 megapixels. The returned PNG applies EXIF orientation and fits within
1280 × 1280 pixels. Read visible markings in this view, then run `identify`.
The agent also receives possible matches to previously registered photos.
`exactFile` means the same input bytes. Lower visual distance suggests similar
appearance. Matching colors, outlines or markings alone cannot prove identity.

Use pixel coordinates from the returned **view** with X right and Y down from
the upper left. Photograph the part square-on against a uniform background with
clear margins. Include a known length in the same plane. Supply the actual
height separately in millimetres. This example describes a synthetic 120 × 60
pixel rectangle with a 30 mm calibration span.

```json
{
  "op": "photo",
  "path": "parts/module.png",
  "label": { "model": "Test carrier", "revision": "A" },
  "source": "Top view with 30 mm reference, height measured separately",
  "height": 4,
  "calibration": { "from": [12,18], "to": [132,18], "mm": 30 },
  "holes": [{ "center": [72,48], "edge": [80,48] }],
  "marks": [{ "id": "port", "pixel": [72,18], "z": 4, "angle": 0 }]
}
```

For perspective correction substitute
`"calibration":{"corners":[[12,18],[132,18],[132,78],[12,78]],"size":[30,15]}`.
Use four corners of a known coplanar rectangle in clockwise order from top
left. The algorithm traces the largest region contrasted against the border.
Inspect the red contour. Adjust the RGB distance `contrast` (default 50) or
the simplification distance `simplify` (default 1.5 pixels). For complex scenes,
provide `outline` as an ordered pixel polygon, omitting the repeated last point.
Supply circular through-holes and named anchors explicitly. Mark heights and
clockwise angles use the reconstructed local frame.

Each hole must be fully inside the profile, separate from the others.
`mmPerViewPixelNearCenter` estimates horizontal and vertical resolution of
the supplied image near its outline center. It cannot establish fit tolerances.

The result is an editable, centered extrusion classified as reconstructed.
Its evidence stores the calibration, outline, image digest and visual signature.
Keep the original photo. JumperBench discards the temporary image after processing.
Perspective correction applies only in the reference plane. Hidden features,
undercuts, connectors and other heights need additional measurements or a STEP
model.

## Check measurements and apply

Use real measurements in the model's local coordinates. The following values
are illustrative. `measuredSize` covers the full XYZ bounds. Optional anchor
checks compare Euclidean distances to the supplied tolerances, all in mm.

```json
{
  "op": "verify", "key": "<reference key>",
  "measuredSize": [30,15,4], "tolerance": 0.1,
  "measuredAnchors": [{ "id": "port", "position": [0,7.5,4], "tolerance": 0.2 }],
  "instrument": "Calipers", "sample": "Carrier A1",
  "date": "2026-01-02", "source": "Inspection log, entry A1"
}
```

On success, the service returns a new immutable reference key with the supplied
evidence and differences. On failure, correct the geometry or investigate the
disagreement. Checking the envelope and selected positions does not verify every
detail of the model or the printer's accuracy.

Use `{"op":"apply","key":"…","componentId":"cpu"}` in the destination circuit.
This stages the STEP asset if needed and returns an **edit patch**. A conflicting
template is rejected. Review the mounting offset and anchor names, then use the
outer CAD actions `validate` and `render` with the returned patch. Submit it to
`edit` with the current assembly revision and call `preview` to share the result.
