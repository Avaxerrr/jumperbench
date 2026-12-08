import { describe, expect, it, vi } from "vitest";

// Exercise the public entry point with only the registration manifest replaced.
// No core API is imported before startup, matching a freshly loaded viewer/server.
vi.mock("../parts/extensions.js", async () => {
  const { registerPartPackage } = await import("../parts/register.js");
  const packages = await Promise.all([
    import("../parts/examples/variant.example.js").then(m => m.variantExample),
    import("../parts/examples/module.example.js").then(m => m.moduleExample),
    import("../parts/examples/board.example.js").then(m => m.boardExample),
    import("../parts/examples/component.example.js").then(m => m.componentExample),
    import("../parts/examples/source.example.js").then(m => m.sourceExample),
    import("../parts/examples/topology.example.js").then(m => m.topologyExample),
    import("../parts/examples/workflow.example.js").then(m => m.workflowExample),
  ]);
  for (const part of packages) registerPartPackage(part);
  return {};
});

describe("registration through the shared startup manifest", () => {
  it("discovers, renders, edits, resets and simulates new parts without consumer changes", async () => {
    const core = await import("../index.js");
    expect(core.validatePartCatalog()).toEqual([]);
    const ids = core.getAllComponentTemplates().map(item => item.templateId);
    for (const id of ["example-resistor-4k7", "example/i2c-sensor", "example/dev-board", "example-load-1k", "example-source-5v", "example-topology-source", "example-topology-bridge", "example/workflow-controller", "example-workflow-peripheral", "example-workflow-isolation"]) {
      expect(ids).toContain(id);
    }
    expect(core.searchComponentTemplates("example i2c").map(item => item.templateId)).toContain("example/i2c-sensor");
    const spec = { title: "Fresh extension startup", boards: [{ id: "supply", kind: "example-source" }, { id: "load", kind: "example-load" }],
      wires: [{ from: "supply.POS", to: "load.A" }, { from: "load.B", to: "supply.NEG" }] };
    const diagram = core.normalizeWiringSpec(spec);
    expect(core.renderDiagramSvg(core.computeDiagram(diagram))).toContain('data-example-load="true"');
    expect(core.simulateDiagram(diagram).boardStates.load?.currentMa).toBeCloseTo(5, 1);
    expect(core.traceElectricalNet(diagram, "load.A").pinRefs.has("load.B")).toBe(true);
    const changed = core.updateBoardInSpec(spec, "load", { props: { resistanceOhms: 2000 } });
    const load = core.normalizeWiringSpec(changed).boardMap.get("load")!;
    expect(load.value).toBe("2000Ω");
    expect(core.getDefaultComponentSettings(load).props.resistanceOhms).toBe(1000);
    const board = core.normalizeWiringSpec({ title: "Board startup", boards: [{ id: "part", template: "example/dev-board" }], wires: [] }).boards[0]!;
    expect(core.getPartCapabilities(board)).toMatchObject({ artwork: true, controls: { gpio: true, usbPower: true }, hardwareAdapter: null });
  });
});
