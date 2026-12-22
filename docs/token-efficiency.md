# MCP token efficiency

JumperBench keeps model-facing references and edit acknowledgements compact while
retaining complete circuit data for the app and explicit reads. Manual canvas
interaction does not automatically invoke an AI model. Groups add useful circuit
metadata; they do not undo the earlier reference optimizations.

The measurements below were recorded for application source
`d4c48a2c5904619a3615a739901f3896cf418250` on 2026-12-09. They count actual MCP
payloads using `js-tiktoken` 1.0.21. Tables use `o200k_base`; the JSON reports also
contain `cl100k_base`. These are reference token counts, not billed usage or a
guarantee of a particular model's tokenizer, host serialization or caching.

## Find a part without loading the whole catalog

In v0.5.0 a broad component reference lists 217 cards covering 252 stock
presets. The `variants` field lists the exact IDs for a grouped family.
Query a specific ID such as `capacitor-100nf` to get the preset description,
editable property options and effective pin IDs. Use that ID as `catalogId`
when placing the part. See the [catalog guide](component-catalog.md).

The reference acceptance checks compare responses with the historical
server across five topic selections. They verify that each ID is still
discoverable and that focused lookups preserve individual descriptions,
pin order and manufacturer references.

## What is counted

| Payload | Treatment |
| --- | --- |
| Model-facing tool arguments | Counted separately as request tokens. Creating a larger circuit or describing groups increases these tokens. |
| Tool `content`, `structuredContent` and `isError` | Counted together as the visible response. This includes duplicated information if it occurs in both text and structured fields. |
| Model-facing tool definitions | Measured separately. Host tool loading, filtering and caching determine how they contribute to model input and billing. |
| App-only tool calls and `_meta` snapshots | Reported separately; excluded from model-facing response counts. A compatible MCP Apps host keeps these outside the model conversation. |
| Viewer HTML, SVG artwork, icons and styles | App resources; excluded from model payload counts. Download size is a different measurement. |
| Screenshots, explicit AI-context sync or another AI request | Can add model input when shared with the assistant; these are outside this benchmark. |

The benchmark excludes transport framing, host/model wrappers, conversation
history, model output and provider caching. It does not call a model API or
touch physical hardware.

## Measured reference improvements

The saved [baseline](benchmarks/mcp-token-baseline.json),
[optimized snapshot](benchmarks/mcp-token-optimized.json) and
[current measurement](benchmarks/mcp-token-current.json) use the same reference
encodings and case labels.

| Response | Before optimization | Optimized | Current |
| --- | ---: | ---: | ---: |
| Workflow reference | 3,333 | 305 | 305 |
| Color reference | 3,244 | 276 | 276 |
| Full component catalog | 4,581 | 4,521 | 4,521 |
| Targeted regulator reference | 208 | 168 | 168 |
| Small circuit edit | 96 | 96 | 96 |
| 80-component circuit render acknowledgement | 82 | 82 | 82 |
| 80-component full circuit read | 2,964 | 2,964 | 2,964 |
| Targeted read within that 80-component circuit | 135 | 135 | 135 |
| 80-component circuit edit | 100 | 100 | 100 |
| Diagnostic dry run | 2,780 | 2,780 | 2,780 |

Workflow references fell by **90.8%** and color references by **91.5%** because
they stopped returning unrelated catalog/reference data. The full catalog
remains available and its reduction is only **1.3%**. There is no claim that every
operation became 90% smaller.

A targeted read is **95.4% smaller** than the full read in the 80-component case.
That compares two operations in the same current implementation; it is not an
additional before/after optimization. Small edits were already compact and have
stayed compact.

The two historical snapshots both record source commit `410c55c4`; the optimized
snapshot also records uncommitted production-source changes. Use the report
contents and `modifiedProductionSources`, rather than the Git hash alone, to
distinguish those runs. The current report records `d4c48a2` with no modified
production sources. Generated IDs and other dynamic fields can cause small
count differences on another run.

## Cost of groups and later additions

The model-facing tool count remains **7**, with **8 app-only tools**. Across the
later additions, tool-definition tokens increased from **4,265 to 4,569**:
**304 tokens, or 7.1%**. This is a tool-schema measurement, not an extra cost for
each click and not necessarily a one-time charge per chat.

The [group benchmark](benchmarks/mcp-group-token-overhead.json) uses the checked-in
[24-component, 28-wire fixture](../examples/group-token-benchmark.json). Each
variant uses the same components and electrical wiring, with zero groups, one
group containing every component, or the fixture's six groups.

| MCP payload | No groups | One group | Six groups |
| --- | ---: | ---: | ---: |
| Full circuit render request | 1,684 | 1,791 | 1,920 |
| Render response | 83 | 83 | 83 |
| Full circuit read response | 1,730 | 1,838 | 1,967 |
| Targeted component read response | 212 | 244 | 245 |
| Circuit edit response | 109 | 109 | 109 |

Six groups add **236 request tokens** when sending the complete circuit and
**237 response tokens** to a full read, about **13.7%** above the ungrouped read.
The targeted read adds **33 tokens**. Names, IDs, colors, memberships and circuit
size affect the overhead; these are fixture results, not a fixed price per group.

Targeted reads retain only groups intersecting the requested board IDs and trim
their membership lists accordingly. Full reads preserve complete membership.
Render/edit responses remain compact because full app state is delivered through
app metadata instead of repeatedly included in the model acknowledgement.

Context-menu icons, shortcut hints, group-frame drawing, dragging and wire-cut
previews do not themselves generate model turns. Saving or polling app state can
still involve browser/server traffic. If the assistant subsequently requests the
updated spec, its response includes the relevant group metadata.

## Information and usability preserved

The existing token benchmark passes all **13 checks**, including:

- Focused workflow/color references exclude unrelated catalog payloads.
- Narrow component searches retain exact pin IDs and capabilities.
- Large targeted reads remain below one quarter of a full read.
- Render snapshots remain available to the app through metadata.
- Polling and viewer-release checks remain app-only.
- Diagnostic dry runs preserve every reported safety issue and message.

The group benchmark also checks that every component and wire remains unchanged
and that targeted group membership is filtered correctly. Token checks are
complemented by the stock/custom circuit and browser acceptance runs described in
[validation guidance](../CONTRIBUTING.md#validation-and-test-evidence). A small payload alone does not establish usability
or electrical correctness.

## Reproduce the measurements

Use a separate checkout when testing alongside a running installation. The
commands below build that checkout's assets; benchmark processes use their own
temporary data directories.

```bash
npm ci
npm run build
node scripts/benchmark-mcp-tokens.mjs --compare docs/benchmarks/mcp-token-optimized.json --output .local-artifacts/mcp-token-local.json
node scripts/benchmark-group-tokens.mjs --output .local-artifacts/mcp-group-token-local.json
```

Keep new reports separate from the historical baseline and optimized snapshots.
The main benchmark validates the tokenizer configuration before comparison and
fails if a workflow budget is exceeded. The group report records its fixture path
and SHA-256 so future runs can identify changes to the workload.

The [main runner](../scripts/benchmark-mcp-tokens.mjs) and
[group runner](../scripts/benchmark-group-tokens.mjs) are the executable sources
for these measurements. `npm run test:tokens` remains the build-and-run shortcut
for the main benchmark.

## Maintaining efficiency

Prefer focused reference queries, read the relevant components before editing,
and use incremental edits with revision checks. Request the full catalog or full
circuit when the task needs it. Do not remove pin IDs, capability metadata,
diagnostics, conflict information or group membership merely to reduce a count.

Recheck the benchmarks after changing MCP schemas, reference output, response
formatting or serialized circuit metadata. UI styling alone is not evidence of
a token regression. Assess richer responses together with task completion and
usability instead of treating the smallest possible response as the goal.


## Stateful models and behavior programs

The [software-model validation](benchmarks/software-models-completion.json) measured
5,485 model-tool-definition tokens (`o200k_base`), compared with 5,343 for the prior
board-model batch: an increase of 142 reference tokens. The strict full power and
behavior schemas are returned on demand by `topic:power`; ordinary discovery uses
compact validated wrappers. Workflow, small read and small edit responses remained
305, 179 and 96 tokens respectively. All benchmark budgets passed.

Simulation, knob changes, timed scenarios and saved program execution happen in
local software and do not call a model API. Sending program JSON to an assistant
adds the tokens in that request or explicit circuit read. These measurements do
not predict host billing, cache behavior or hidden serialization overhead.

## Mechanical design

The [CAD benchmark](../scripts/benchmark-cad-tokens.mjs) compares the full
response mode with the [compact agent workflow](agent-cad.md#choose-how-much-to-read).
After building, set `JUMPERBENCH_CAD_PYTHON` as described in the
[CAD setup](agent-cad.md#local-setup) and run
`node scripts/benchmark-cad-tokens.mjs`. Without that variable, the benchmark
stops after checking the edits. Both runs create disposable circuits.

A 0.4.0 development run with the geometric slicer measured **87,603** tokens
in full mode and **25,530** in compact mode, a **70.9% reduction**. Totals
include the tool name, arguments, and both model-facing result fields in
`o200k_base`. They exclude tool discovery, images, model output and host
processing. Generated file hashes can cause small differences across runs.

A v0.5.0 development run with CadQuery and the built-in slicer measured
**87,615** tokens in full mode and **25,570** in compact mode, a **70.8%
reduction**. The benchmark checked that both runs returned the same modeled
outcomes. The per-operation breakdown below is from the earlier v0.4.0 run.

| Operation | Full response tokens | Compact response tokens |
| --- | ---: | ---: |
| Guide including the requested layout and enclosure contracts | 26,680 | 5,282 |
| Initial inspection | 5,168 | 4,004 |
| Set up the assembly | 6,021 | 5,346 |
| Inspect the assembly and exact controller geometry | 6,021 | 5,661 |
| Move the controller | 6,033 | 1,581 |
| Validate fit | 4,750 | 523 |
| Publish preview | 13,500 | 577 |
| Review printable parts | 18,671 | 1,749 |

The compact run includes three extra tool calls for the two contracts and
controller details. It checks the placement, measurement source, USB anchor,
dependent opening and access probe after the move. The benchmark compares
the two runs' geometry diagnostics, probe results, print warnings, nominal
and predicted dimensions, and bed fit. Individual measurements and full
geometry remain available when the task needs them.
