import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIMULATION_INPUT, getAllComponentTemplates, getDefaultComponentSettings, layoutBoards, measureMultimeter,
  normalizeWiringSpec, registerPartPackage, resolveComponentProps, simulateDiagram, updateBoardInSpec,
} from "../index.js";
import type { ComponentDefinition } from "../parts/types.js";
import type { NormalizedDiagram, WiringSpecInput } from "../schema.js";
import { moduleExample } from "../parts/examples/module.example.js";

function continuity(diagram: NormalizedDiagram, red: string, black: string) {
  const input = { ...DEFAULT_SIMULATION_INPUT, powered: false };
  return measureMultimeter(diagram, simulateDiagram(diagram, input), input, red, black);
}

const isolatedModel: NonNullable<ComponentDefinition["simulation"]> = {
  connections: () => [["VIN", "GND_IN"], ["VOUT", "GND_OUT"]],
  stamp: ({ source }) => { source("VIN", "GND_IN", 5); source("VOUT", "GND_OUT", 3.3); },
  continuity: () => [],
};
const isolatedPins: ComponentDefinition["defaultPins"] = {
  left: [{ id: "GND_IN", role: "gnd" }, { id: "VIN", role: "power_vcc" }],
  right: [{ id: "GND_OUT", role: "gnd" }, { id: "VOUT", role: "power_vcc" }],
};

describe("extension regression coverage", () => {
  it.each(["family", "rail override"])("preserves isolated ground domains in a %s model", mode => {
    const kind = "regression-isolated";
    const template = "regression/isolated-rail";
    if (mode === "family") registerPartPackage({ components: [{ kind, label: "Isolated supply", defaultPins: isolatedPins, simulation: isolatedModel }] });
    else registerPartPackage({ boards: [{ ...moduleExample.boards![0]!, id: template,
      spec: { kind: "rail", name: "Isolated rail", pins: isolatedPins }, simulation: isolatedModel }] });
    const part = mode === "family" ? { id: "part", kind } : { id: "part", template };
    const diagram = normalizeWiringSpec({ title: "Isolated grounds", boards: [part], wires: [] });
    const simulation = simulateDiagram(diagram);
    expect(simulation.pinIslandIds["part.GND_IN"]).not.toBe(simulation.pinIslandIds["part.GND_OUT"]);
    expect(continuity(diagram, "part.GND_IN", "part.GND_OUT"))
      .toMatchObject({ continuity: false, isolated: true });
    expect(continuity(diagram, "part.VIN", "part.VOUT").continuity).toBe(false);
    expect(measureMultimeter(diagram, simulation, DEFAULT_SIMULATION_INPUT, "part.GND_IN", "part.GND_OUT"))
      .toMatchObject({ voltageV: null, isolated: true });

    // Deliberately offset the output ground by the input voltage. An implicit
    // ground resistor would short the input source even if island IDs were fixed.
    const bridged = normalizeWiringSpec({ title: "Floating output", boards: [part],
      wires: [{ from: "part.VIN", to: "part.GND_OUT" }] });
    const result = simulateDiagram(bridged);
    const volts = (a: string, b: string) => result.pinVoltages[`part.${a}`]! - result.pinVoltages[`part.${b}`]!;
    expect(volts("GND_OUT", "GND_IN")).toBeCloseTo(5, 2);
    expect(volts("VOUT", "GND_OUT")).toBeCloseTo(3.3, 2);
    expect(result.totalCurrentMa).toBeLessThan(0.01);
  });

  it("retains automatic common grounds for boards using shared simulation", () => {
    const diagram = normalizeWiringSpec({ title: "Shared grounds", boards: [{ id: "part", kind: "mcu",
      pins: { left: [{ id: "GND1", role: "gnd" }], right: [{ id: "GND2", role: "gnd" }] } }], wires: [] });
    const simulation = simulateDiagram(diagram);
    expect(simulation.pinIslandIds["part.GND1"]).toBe(simulation.pinIslandIds["part.GND2"]);
    expect(continuity(diagram, "part.GND1", "part.GND2").continuity).toBe(true);
  });

  it("lets an explicit model declare common grounds", () => {
    registerPartPackage({ components: [{ kind: "regression-common-ground", label: "Common grounds", defaultPins: isolatedPins,
      simulation: { connections: () => [["GND_IN", "GND_OUT"]],
        stamp: ({ resistor }) => resistor("GND_IN", "GND_OUT", 0.1), continuity: () => [["GND_IN", "GND_OUT"]] } }] });
    const diagram = normalizeWiringSpec({ title: "Explicit common grounds", boards: [{ id: "part", kind: "regression-common-ground" }], wires: [] });
    const simulation = simulateDiagram(diagram);
    expect(simulation.pinIslandIds["part.GND_IN"]).toBe(simulation.pinIslandIds["part.GND_OUT"]);
    expect(continuity(diagram, "part.GND_IN", "part.GND_OUT").continuity).toBe(true);
  });

  it.each(["two-lead", "three-lead"] as const)("honors custom dimensions and pitch for %s layouts", layout => {
    const order = layout === "two-lead" ? ["A", "B"] : ["A", "B", "C"];
    for (const frameless of [true, false]) {
      const kind = `regression-size-${layout}-${frameless}`;
      registerPartPackage({ components: [{ kind, label: "Custom dimensions", frameless, defaultPins: { bottom: order },
        measure: () => ({ width: 360, height: 210 }), terminals: { layout, pitch: 100, order: () => order } }] });
      const diagram = normalizeWiringSpec({ title: "Custom size", boards: [{ id: "part", kind }], wires: [] });
      const positioned = layoutBoards(diagram).boards[0]!;
      expect(positioned.rect).toMatchObject({ width: 360, height: 210 });
      expect(positioned.pins[1]!.x - positioned.pins[0]!.x).toBe(100);
      for (const pin of positioned.pins) {
        expect(pin.x).toBeGreaterThanOrEqual(positioned.rect.x + 24);
        expect(pin.x).toBeLessThanOrEqual(positioned.rect.x + positioned.rect.width - 24);
        expect(pin.y).toBeGreaterThan(positioned.rect.y);
        expect(pin.y).toBeLessThan(positioned.rect.y + positioned.rect.height);
      }
    }
  });

  it.each(["two-lead", "three-lead"] as const)("sizes %s bounds to contain a large terminal pitch", layout => {
    const order = layout === "two-lead" ? ["A", "B"] : ["A", "B", "C"];
    for (const undersized of [false, true]) {
      const kind = `regression-pitch-${layout}-${undersized}`;
      registerPartPackage({ components: [{ kind, label: "Wide terminals", frameless: true, defaultPins: { bottom: order },
        ...(undersized ? { measure: () => ({ width: 30, height: 20 }) } : {}),
        terminals: { layout, pitch: 100, order: () => order } }] });
      const diagram = normalizeWiringSpec({ title: "Terminal bounds", boards: [{ id: "part", kind }], wires: [] });
      const positioned = layoutBoards(diagram).boards[0]!;
      expect(positioned.rect.width).toBeGreaterThanOrEqual((order.length - 1) * 100 + 48);
      expect(positioned.pins[1]!.x - positioned.pins[0]!.x).toBe(100);
      for (const pin of positioned.pins) {
        expect(pin.x).toBeGreaterThanOrEqual(positioned.rect.x + 24);
        expect(pin.x).toBeLessThanOrEqual(positioned.rect.x + positioned.rect.width - 24);
        expect(pin.y).toBeLessThan(positioned.rect.y + positioned.rect.height);
      }
    }
  });

  it("uses custom measurement on a board record without a new family", () => {
    registerPartPackage({ boards: [{ ...moduleExample.boards![0]!, id: "regression/measured-board",
      definition: { measure: () => ({ width: 360, height: 210 }) } }] });
    const diagram = normalizeWiringSpec({ title: "Measured board", boards: [{ id: "part", template: "regression/measured-board" }], wires: [] });
    expect(layoutBoards(diagram).boards[0]!.rect).toMatchObject({ width: 360, height: 210 });
  });

  it("preserves model-specific hydration and property patches when resetting built-in kinds", () => {
    registerPartPackage({ boards: [{ ...moduleExample.boards![0]!, id: "regression/custom-led", spec: { kind: "led" },
      definition: { hydrateProps: () => ({ color: "Purple", forwardVoltageV: 3.2 }) } },
      { ...moduleExample.boards![0]!, id: "regression/custom-cap", spec: { kind: "capacitor", props: { capType: "ceramic" } },
        definition: { propertyPatch: () => ({ polarized: true }) } }],
      templates: [{ templateId: "regression-lm7805", category: "power", label: "LM7805", shortDesc: "",
        spec: { kind: "regulator", value: "LM7805", voltage: "5V" } }] });
    expect(getDefaultComponentSettings(normalizeWiringSpec({ title: "LED override", boards: [{ id: "led", template: "regression/custom-led" }], wires: [] }).boards[0]!).props)
      .toMatchObject({ color: "Purple", forwardVoltageV: 3.2 });
    expect(getDefaultComponentSettings(normalizeWiringSpec({ title: "Cap override", boards: [{ id: "cap", template: "regression/custom-cap" }], wires: [] }).boards[0]!).polarized).toBe(true);
    const catalog = getAllComponentTemplates().find(item => item.templateId === "regression-lm7805")!;
    expect(getDefaultComponentSettings(normalizeWiringSpec({ title: "Regulator", boards: [{ ...catalog.spec, id: "part", catalogId: catalog.templateId }], wires: [] }).boards[0]!).props.partNumber).toBe("LM7805");
  });

  it.each([false, true])("resets voltage for a new family, with property policy: %s", withPolicy => {
    const kind = `regression-reset-${withPolicy}`;
    const templateId = `${kind}-preset`;
    registerPartPackage({ components: [{ kind, label: "New voltage family", defaultPins: { left: ["A"], right: ["B"] },
      ...(withPolicy ? { hydrateProps: board => ({ outputVoltageV: board.voltage?.min ?? 1.8 }),
        propertyPatch: props => ({ voltage: `${props.outputVoltageV}V` }) } : {}),
      templates: [{ templateId, category: "power", label: "Preset", shortDesc: "",
        spec: { kind, voltage: "3.7V", ...(withPolicy ? { props: { outputVoltageV: 7 } } : {}) } }] }] });
    const catalog = getAllComponentTemplates().find(item => item.templateId === templateId)!;
    const original: WiringSpecInput = { title: "Custom voltage reset", boards: [{ ...catalog.spec, id: "part", catalogId: templateId }], wires: [] };
    const changed = updateBoardInSpec(original, "part", { voltage: "12V", ...(withPolicy ? { props: { outputVoltageV: 12 } } : {}) });
    const board = normalizeWiringSpec(changed).boards[0]!;
    const reset = updateBoardInSpec(changed, "part", getDefaultComponentSettings(board));
    expect(normalizeWiringSpec(reset).boards[0]!.voltage?.min).toBe(withPolicy ? 7 : 3.7);
  });

  it.each(["battery", "psu", "regulator"])("resets a voltage-only %s variant to its registered default", kind => {
    const templateId = `regression-voltage-${kind}`;
    registerPartPackage({ templates: [{ templateId, category: "power", label: "3.7V part", shortDesc: "Voltage-only preset",
      spec: { kind, name: "3.7V part", voltage: "3.7V" } }] });
    const catalog = getAllComponentTemplates().find(item => item.templateId === templateId)!;
    const original: WiringSpecInput = { title: "Voltage defaults", boards: [{ ...catalog.spec, id: "part", catalogId: templateId }], wires: [] };
    const key = kind === "battery" ? "nominalVoltageV" : "outputVoltageV";
    const changed = updateBoardInSpec(original, "part", { props: { [key]: 12 } });
    const board = normalizeWiringSpec(changed).boards[0]!;
    const reset = updateBoardInSpec(changed, "part", getDefaultComponentSettings(board));
    const result = normalizeWiringSpec(reset).boards[0]!;
    expect(result.voltage?.min).toBe(3.7);
    expect(resolveComponentProps(result)[key]).toBe(3.7);
  });
});
