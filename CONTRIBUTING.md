# Contributing to JumperBench

Thanks for your interest in improving **JumperBench**! JumperBench is designed around **open registries** in `@jumperbench/core` so you can add new physical board silhouettes, electronic components, and safety rules cleanly without editing giant `switch` statements or UI boilerplate.

---

## Workspace Layout

JumperBench is a 3-package TypeScript npm workspace:

```text
jumperbench/
├── packages/
│   ├── core/          # @jumperbench/core — schemas, open registries, layout, orthogonal A* router, safety linter, net tracer, SVG/Markdown renderers
│   │   └── src/
│   │       ├── silhouettes/   # Physical PCB silhouettes (esp32.ts, arduino.ts, modules.ts, registry.ts)
│   │       ├── parts/         # Per-family definitions, artwork, properties, models and starters
│   │       ├── components.ts  # Compatibility exports for the part registry
│   │       ├── componentGlyphs.ts # Shared dispatch to family artwork
│   │       ├── safety.ts      # Built-in + registerSafetyRule() registry
│   │       ├── layout.ts      # Auto-sizing & drag overrides
│   │       └── router.ts      # Orthogonal Manhattan A* wire router
│   ├── ui/            # @jumperbench/ui — Preact + Vite single-file interactive workbench
│   │   └── src/
│   │       ├── components/canvas/ # Modular SVG layers & pointer/zoom hook
│   │       ├── state/         # History (Undo/Redo), Lenses (Workbench/Build/Trace), diagram state
│   │       └── styles/        # Split CSS (tokens, layout, canvas, modals)
│   └── server/        # jumperbench — MCP Apps server, CLI, live SSE server, standalone HTML builder
└── examples/          # Ready-to-open JSON wiring specs
```

---

## Adding parts

Start with the typechecked examples under `packages/core/src/parts/examples/`.
Copy the closest starter, export a `PartPackage`, and register it in
`packages/core/src/parts/extensions.ts`. Board/module records automatically appear
in every catalog consumer. New families can supply properties, artwork, terminal
policies, simulation and safety hooks without adding consumer switch cases.

Run `npm run validate:parts` before the normal checks. Preserve historical kind,
template and terminal IDs; add a new revision for an incompatible pinout.
See [the complete authoring guide](docs/custom-boards-and-parts.md) for optional
capabilities, registration examples and physical driver boundaries.

## Local Development

Requires **Node.js ≥ 20** and **npm ≥ 10**.

```bash
npm install
npm run build        # Builds core -> ui -> copies viewer.html -> builds server
npm run typecheck    # Strict TypeScript check across all 3 packages
npm test             # Runs Vitest core + MCP server E2E test suites
npm run test:mcp     # Builds production app; tests real stdio and HTTP MCP transports
npm run test:components # Builds core; stresses catalog, rendering, simulation and persistence
npm run test:tokens   # Builds production app; measures reference token counts and workflow budgets
npm run test:acceptance # Builds production app; tests complex stock/custom circuits and reference sufficiency
```

The MCP integration runner uses isolated temporary storage and server processes.
It checks app resources, revision conflicts, atomic edits, restart persistence,
exports and concurrent clients. The component stress runner checks every catalog
entry and deterministic generated circuit topologies. Both clean up their own
temporary files. Run these checks separately from the unit suite to avoid
competing for CPU and disk during time-sensitive storage tests.

The token benchmark uses isolated circuit data and pinned `js-tiktoken` reference
encodings. It measures tool arguments, model-facing response fields and tool
definitions separately from app-only payloads. It does not contact a model API or
measure billing. Compare actual responses with the preserved baseline using
`npm run test:tokens -- --compare docs/benchmarks/mcp-token-optimized.json --output .local-artifacts/mcp-token-local.json`.
The original baseline includes historical projections; the comparison report
measures the implemented behavior and enforces response budgets for focused
lookups, edits and targeted reads. App-only payloads are reported separately.
Keep historical reports unchanged. After building, run
`node scripts/benchmark-group-tokens.mjs --output .local-artifacts/mcp-group-token-local.json`
to measure zero/one/six-group variants of the checked-in 24-component fixture.
See [token efficiency](docs/token-efficiency.md) for the methodology and measured
results. Use an isolated checkout when testing alongside a running installation.

Heavy acceptance runners exercise large stock/custom circuits with numerical and
topology oracles, discover terminal IDs through production MCP references, and
verify edits, exports and restart persistence. Reference parity checks compare
against the pre-optimization Git revision with registered extensions and a
populated saved library. They require repository history. These checks cover
declared steady-state models, not physical hardware or firmware emulation.

Preview any example in a live hot-reloading browser window:

```bash
node packages/server/dist/cli.js serve examples/esp32-gy521-tft.json --port 4173 --watch
```

## Validation and test evidence

The recorded application verification for `d4c48a2` passed 540 tests across
62 files, all workspace type checks and the production build. The
[verification summary](docs/benchmarks/postcommit-verification.json) identifies
that revision and its supporting reports; later documentation updates do not
constitute another application acceptance run.

The [browser acceptance](docs/benchmarks/postcommit-canvas-browser.json) covers
search/catalog, groups, arrangement, connection inspection, cutting, diagnostic
tool transitions, keyboard ownership and Build protections. Supplemental
[menu checks](docs/benchmarks/postcommit-canvas-menu-edges.json) cover four viewport
corners, submenu placement/pointer traversal and light theme. These reported zero
application runtime or console errors; the harness's missing favicon is tracked
separately. Some corner setup uses DOM context-menu dispatch before native input.

The [Build regression](docs/benchmarks/postcommit-build-regression.json) passed
four circuits up to 54 components and 123 wires, with 304 native heading checks
and 4,404 shared connection-counter checks. The
[connection/group regression](docs/benchmarks/postcommit-connections-regression.json)
also covers Inspector browsing, exact group spacing, undo, membership changes,
live MCP updates and reload. Larger extension tests register the checked-in
`workflowExample` and `topologyExample` packages in isolated test builds.

To run the checked-in browser acceptance after building, start
`node scripts/test-mcp-app-harness.mjs`, then in another terminal run:

```bash
node scripts/test-canvas-interactions-browser.mjs http://127.0.0.1:PORT --test-copy
```

Use the printed disposable host URL; the runner creates circuits and edits saved
state. The standard harness does not seed every historical complex fixture, and
not all supplemental audit runners are checked in. Reports retain their source
revision, build identifier and test limitations so that coverage is distinguishable.
Viewer fingerprints can differ with source-byte changes such as checkout line
endings; compare source revisions and modifications alongside build IDs.

The [software-model completion report](docs/benchmarks/software-models-completion.json)
records the validated implementation revision and local content fingerprint:
2,438 tests, 1,744 component stress simulations, 40 complex circuits, production
MCP/reference checks and 14 native browser flows. It also identifies the physical
measurements still needed; modeled coverage does not establish hardware accuracy.

Keep full logs and machine paths in ignored `.local-artifacts/`. Private working
instructions, planning, status and audit notes belong in local `agents_docs/`;
its local `README.md` indexes those notes and references the public guides.
That folder is not included in a normal clone or public documentation.
Publish sanitized reports with measurements and source provenance in
`docs/benchmarks/`; screenshot filenames identify run
artifacts and do not imply the image files are committed. Sanitization does not
change recorded token counts or test results.

These checks cover software behavior and declared electrical models, not every
browser/host combination or physical circuit behavior. Hardware acceptance and
limits are documented in the [firmware guide](docs/firmware-environments-and-projects.md)
and [backup/recovery guide](docs/firmware-flashing-and-backups.md).

## Preparing a release

Prepare one coordinated version per release batch. Add the release's entry to
[CHANGELOG.md](CHANGELOG.md), then run the stable-version preparation command:

```bash
npm run release:prepare -- 0.4.0
npm run version:check
```

The command synchronizes the root/workspace package versions, internal dependency
ranges and lockfile metadata. It is idempotent, rejects downgrades and requires a
matching changelog heading. It does not publish packages, create tags, build the
viewer or restart a running MCP process. It accepts stable `X.Y.Z` versions;
prerelease packaging needs a separate documented workflow.

Before publishing, verify that the intended version has not already been
published, validate a separate checkout, and review the release notes:

```bash
npm ci
npm run version:check
npm run build
npm run version:check -- --built
npm run typecheck
npm test
```

See [GitHub release checks and publication](docs/software-updates.md#github-release-workflow)
for the two-build upgrade rehearsal, artifact review and manual publication.
Stamp the release date when publishing. Never replace a published version's
contents. The viewer continues to use its automatic content fingerprint, without
a manually maintained build number. Circuit, storage and firmware versions have
their own compatibility rules and are not changed by this command.

---

## Extensibility Recipes

Registries live in `@jumperbench/core`. Catalog definitions and artwork can propagate to the UI and SVG renderer; electrical behavior, safety checks and simulation support require their own implementation. See the [component architecture guide](docs/custom-boards-and-parts.md#source-organization-and-starter-files).

### 1. Add a Physical Board Silhouette (`registerBoardSilhouette`)

Add your silhouette to a file in `packages/core/src/silhouettes/` (or register it at runtime in a plugin) and import it in `packages/core/src/silhouettes/index.ts`:

```ts
import { registerBoardSilhouette } from "@jumperbench/core";

registerBoardSilhouette({
  id: "teensy-4",
  label: "Teensy 4.0 / 4.1 (Green PCB + USB)",
  priority: 85,
  match: (_board, searchText) => /teensy/i.test(searchText),
  style: () => ({
    darkSurface: true,
    headerText: "#ECFDF5",
    badgeBg: "rgba(255,255,255,0.18)",
    badgeText: "#FFFFFF",
    pinLabelColor: "#F0FDF4",
  }),
  render: (pb) => {
    const { x, y, width, height } = pb.rect;
    return [
      `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="6" fill="#065F46" stroke="#10B981" stroke-width="2" />`,
      `<rect x="${x + width / 2 - 14}" y="${y - 5}" width="28" height="12" rx="2" fill="#CBD5E1" stroke="#475569" stroke-width="1.2" />`,
    ].join("");
  },
});
```

It immediately appears in **Edit Part → Physical Silhouette** and auto-detects when any board name contains `"Teensy"`.

---

### 2. Add a Custom Electronic Component (`registerComponent`)

Register a frameless discrete component (or boxed module) with default pins, a custom SVG graphic, and `+ Add Part` palette templates:

```ts
import { registerComponent } from "@jumperbench/core";

registerComponent({
  kind: "inductor",
  label: "Inductor / Coil",
  frameless: true,
  defaultPins: { left: ["A"], right: ["B"] },
  renderGlyph: (pb) => {
    const { x, y, width, height } = pb.rect;
    const cy = y + height / 2;
    const cx = x + width / 2;
    return `<path d="M ${x + 12} ${cy} H ${cx - 24} Q ${cx - 16} ${cy - 16} ${cx - 8} ${cy} Q ${cx} ${cy - 16} ${cx + 8} ${cy} Q ${cx + 16} ${cy - 16} ${cx + 24} ${cy} H ${x + width - 12}" fill="none" stroke="#B45309" stroke-width="3" stroke-linecap="round" />`;
  },
  templates: [
    {
      templateId: "inductor-100uh",
      category: "passive",
      label: "Inductor (100µH)",
      shortDesc: "Wire-wound coil",
      defaultValue: "100µH",
      spec: { name: "Inductor", kind: "inductor", value: "100µH" },
    },
  ],
});
```

Because `BoardKindSchema` is open, AI specs can immediately emit `{ "id": "l1", "kind": "inductor", "value": "100µH" }` with zero extra boilerplate — pins auto-populate to `A` and `B`, the glyph renders box-free, and it shows up in `+ Add Part` and `get_jumperbench_reference`.

---

### 3. Add a Custom Safety Rule (`registerSafetyRule`)

Safety rules receive the fully normalized `NormalizedDiagram` and return `SafetyIssue[]`:

```ts
import { registerSafetyRule } from "@jumperbench/core";

registerSafetyRule({
  id: "i2c-pullup-hint",
  evaluate(diagram) {
    const hasI2c = diagram.wires.some(
      (w) => w.inferredPresetId === "sda" || w.inferredPresetId === "scl",
    );
    const hasPullup = diagram.boards.some((b) => b.kind === "resistor");
    if (!hasI2c || hasPullup) return [];
    return [
      {
        id: "i2c-pullup-reminder",
        ruleId: "i2c-pullup-hint",
        severity: "info",
        title: "Verify I2C Pull-Up Resistors",
        message: "Ensure your I2C breakout board includes built-in 4.7kΩ pull-ups on SDA/SCL.",
        wireIds: [],
        boardIds: [],
      },
    ];
  },
});
```

---

## Pull Request Checklist

- Keep changes focused and modular — avoid monolithic files.
- Add unit tests in `packages/core/src/__tests__/core.test.ts` or `packages/server/src/__tests__/server.test.ts`.
- Run `npm run build && npm run typecheck && npm test` before opening a PR.
- Keep MCP tool schemas concise so LLM token overhead remains low.
