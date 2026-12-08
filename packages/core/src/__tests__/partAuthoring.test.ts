import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import {
  boardToLibrarySpec, computeDiagram, DEFAULT_SIMULATION_INPUT, extractFirmwarePinMap,
  getAllComponentTemplates, getBoardConnectors, getComponentDefinition, getComponentGuide,
  getDefaultComponentSettings, getDefaultPinsForKind, getPartCapabilities, normalizeWiringSpec, registerComponent,
  registerPartPackage, renderDiagramSvg, resolveComponentProps, runSafetyChecks,
  searchComponentTemplates, simulateDiagram, traceElectricalNet, updateBoardInSpec, validatePartCatalog,
} from "../index.js";
import { variantExample } from "../parts/examples/variant.example.js";
import { moduleExample } from "../parts/examples/module.example.js";
import { boardExample } from "../parts/examples/board.example.js";
import { componentExample } from "../parts/examples/component.example.js";
import type { WiringSpecInput } from "../schema.js";

describe("part authoring and compatibility", () => {
  beforeAll(() => {
    for (const starter of [variantExample, moduleExample, boardExample, componentExample]) registerPartPackage(starter);
  });

  it("registers every starter and validates the same catalog used by UI and MCP", () => {
    expect(validatePartCatalog()).toEqual([]);
    expect(searchComponentTemplates("example i2c").map(t => t.templateId)).toContain("example/i2c-sensor");
    expect(getAllComponentTemplates().filter(t => t.spec.template === "example/i2c-sensor")).toHaveLength(1);
    expect(getAllComponentTemplates().some(t => t.templateId === "example-resistor-4k7")).toBe(true);
  });

  it("hydrates properties, renders and simulates a new family without consumer edits", () => {
    const spec: WiringSpecInput = { title: "Starter circuit", boards: [
      { id: "supply", kind: "battery", voltage: "5V", value: "5V" },
      { id: "load", kind: "example-load", props: { resistanceOhms: 1000 } },
    ], wires: [{ from: "supply.POS", to: "load.A" }, { from: "load.B", to: "supply.NEG" }] };
    const diagram = normalizeWiringSpec(spec), load = diagram.boardMap.get("load")!;
    expect(getComponentGuide(load)?.properties[0]?.key).toBe("resistanceOhms");
    expect(resolveComponentProps(load).resistanceOhms).toBe(1000);
    expect(getPartCapabilities(load).simulation).toBe("model");
    expect(renderDiagramSvg(computeDiagram(diagram))).toContain('data-example-load="true"');
    const simulation = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(simulation.boardStates.load?.currentMa).toBeCloseTo(5, 1);
    expect(traceElectricalNet(diagram, "load.A").pinRefs.has("load.B")).toBe(true);
    const changed = updateBoardInSpec(spec, "load", { props: { resistanceOhms: 2000 } });
    expect(changed.boards[1]?.value).toBe("2000Ω");
    expect(getDefaultComponentSettings(normalizeWiringSpec(changed).boards[1]!).props.resistanceOhms).toBe(1000);
  });

  it("uses registered connector centers and explicit firmware mappings for a new board", () => {
    const diagram = normalizeWiringSpec({ title: "Board starter", boards: [
      { id: "mcu", template: "example/dev-board" }, { id: "load", kind: "resistor" },
    ], wires: [{ from: "mcu.IO1", to: "load.A" }] });
    const board = computeDiagram(diagram).boards.find(b => b.board.id === "mcu")!;
    const connector = getBoardConnectors(board).find(c => c.pinId === "USB")!;
    const pin = board.pins.find(p => p.pin.id === "USB")!;
    expect([pin.x, pin.y]).toEqual([connector.x, connector.y]);
    expect(extractFirmwarePinMap(diagram)[0]?.circuitPyPin).toBe("board.EXAMPLE1");
    expect(getPartCapabilities(board.board).hardwareAdapter).toBeNull();
  });

  it("applies property-dependent voltage and polarity changes through core edits", () => {
    const spec: WiringSpecInput = { title: "Properties", boards: [
      { id: "battery", kind: "battery", voltage: "9V" }, { id: "cap", kind: "capacitor", polarized: true },
    ], wires: [] };
    const changed = updateBoardInSpec(updateBoardInSpec(spec, "battery", { props: { nominalVoltageV: 5 } }), "cap", { props: { capType: "ceramic" } });
    const diagram = normalizeWiringSpec(changed);
    expect(diagram.boardMap.get("battery")?.voltage?.min).toBe(5);
    expect(diagram.pinMap.get("battery.POS")?.voltage?.min).toBe(5);
    expect(diagram.boardMap.get("cap")?.polarized).toBe(false);
  });

  it("rejects duplicate packages atomically and allows deliberate family replacement", () => {
    const before = getAllComponentTemplates().map(t => t.templateId);
    expect(() => registerPartPackage({ components: [{ kind: "should-not-register", label: "Invalid package" }],
      templates: [{ templateId: "resistor-220", label: "Duplicate", category: "passive", shortDesc: "", spec: {} }] })).toThrow(/Duplicate/);
    expect(getComponentDefinition("should-not-register")).toBeUndefined();
    expect(getAllComponentTemplates().map(t => t.templateId)).toEqual(before);
    registerComponent({ kind: "replacement-test", label: "Old", frameless: true });
    expect(() => registerComponent({ kind: "replacement-test", label: "New" })).toThrow(/already registered/);
    registerComponent({ kind: "replacement-test", label: "New", frameless: false }, { replace: true });
    expect(getComponentDefinition("replacement-test")?.frameless).toBe(false);
  });

  it("runs scoped component safety hooks", () => {
    registerComponent({ kind: "example-safety", label: "Safety example", defaultPins: { left: ["A"] },
      safety: board => [{ id: `example-${board.id}`, ruleId: "example-safety", severity: "info", title: "Example", message: "Registered check", wireIds: [], boardIds: [board.id] }] });
    const diagram = normalizeWiringSpec({ title: "Safety", boards: [{ id: "part", kind: "example-safety" }], wires: [] });
    expect(runSafetyChecks(diagram).filter(issue => issue.ruleId === "example-safety")).toHaveLength(1);
  });

  it("supports model-specific settings and resets without introducing another kind", () => {
    const original = moduleExample.boards![0]!;
    registerPartPackage({ boards: [{ ...original, id: "example/configurable-sensor",
      definition: {
        guide: { kind:"sensor", title:"Configurable sensor", designator:"U", category:"active", summary:"Example", howItWorks:"Example", tips:[], pinGuide:[],
          properties:[{key:"gain",label:"Gain",type:"number",defaultValue:2,min:1,max:10}] },
        formatValue: props => `Gain ${props.gain}`,
      },
    }] });
    const spec: WiringSpecInput = { title:"Per-model properties", boards:[{id:"sensor",template:"example/configurable-sensor"}],wires:[] };
    const changed = updateBoardInSpec(spec, "sensor", {props:{gain:7}});
    const board = normalizeWiringSpec(changed).boards[0]!;
    expect(board.kind).toBe("sensor");
    expect(board.value).toBe("Gain 7");
    expect(getComponentGuide(board)?.properties[0]?.key).toBe("gain");
    expect(getDefaultComponentSettings(board).props.gain).toBe(2);
  });

  it("keeps every historical catalog ID, kind and default terminal ID", () => {
    const historical = JSON.parse(readFileSync(new URL("./fixtures/part-identities.json", import.meta.url), "utf8"));
    const pins = (value: Record<string, Array<string | {id:string}>> | undefined) => Object.fromEntries(Object.entries(value ?? {}).map(([side, items]) => [side, items.map(pin => typeof pin === "string" ? pin : pin.id)]));
    for (const [kind, expected] of Object.entries(historical.defaults)) expect(pins(getDefaultPinsForKind(kind))).toEqual(expected);
    for (const old of historical.templates) {
      const current = getAllComponentTemplates().find(item => item.templateId === old.id)!;
      expect(current, old.id).toBeDefined();
      expect({id: current.templateId, kind: current.spec.kind, template: current.spec.template ?? null, pins: pins(current.spec.pins)}).toEqual(old);
    }
  });

  it("preserves existing example circuits, pin references and library round trips", () => {
    const folder = new URL("../../../../examples/", import.meta.url);
    for (const file of readdirSync(folder).filter(name => name.endsWith(".json"))) {
      const spec = JSON.parse(readFileSync(new URL(file, folder), "utf8"));
      const original = normalizeWiringSpec(spec);
      const reopened = normalizeWiringSpec({ ...spec, boards: original.boards.map(board => ({ id: board.id, ...boardToLibrarySpec(board) })) });
      expect([...reopened.pinMap.keys()]).toEqual([...original.pinMap.keys()]);
      expect(reopened.wires.map(w => [w.id, w.fromRef, w.toRef, w.stableKey])).toEqual(original.wires.map(w => [w.id, w.fromRef, w.toRef, w.stableKey]));
      expect(renderDiagramSvg(computeDiagram(reopened))).not.toMatch(/NaN|Infinity/);
    }
  });
});
