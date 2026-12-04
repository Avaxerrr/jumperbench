import { describe, expect, it } from "vitest";
import {
  canFlipBoardPins, canSwapComponentPolarity, computeDiagram, getAllComponentTemplates,
  getDefaultComponentSettings, normalizeWiringSpec, renderDiagramSvg,
  swapComponentPolarityInSpec, updateBoardInSpec,
  flipBoardPinsInSpec,
} from "../index.js";
import type { WiringSpecInput } from "../index.js";

function example(templateId: string): WiringSpecInput {
  const model = getAllComponentTemplates().find((item) => item.templateId === templateId)!;
  return { title: "Component controls", boards: [{ ...model.spec, catalogId: templateId, id: "part" }], wires: [] };
}

function svgFor(spec: WiringSpecInput): string {
  return renderDiagramSvg(computeDiagram(normalizeWiringSpec(spec)), { theme: "dark" });
}

describe("component polarity orientation", () => {
  it("locks physical catalog pinouts while allowing custom logical board mirroring", () => {
    for (const templateId of ["servo-sg90", "mcu-uno", "sensor-gy521", "display-ssd1306", "bench-psu", "rail-bus"]) {
      const spec = example(templateId);
      const board = normalizeWiringSpec(spec).boards[0]!;
      expect(canFlipBoardPins(board)).toBe(false);
      expect(flipBoardPinsInSpec(spec, "part")).toBe(spec);
    }
    const custom: WiringSpecInput = { title: "Custom", boards: [{ id: "part", kind: "module", pins: { left: ["IN"], right: ["OUT"] } }], wires: [] };
    expect(canFlipBoardPins(normalizeWiringSpec(custom).boards[0]!)).toBe(true);
    expect(flipBoardPinsInSpec(custom, "part").boards[0]!.pins).toMatchObject({ left: ["OUT"], right: ["IN"] });
  });
  it.each(["led-red", "battery-9v", "battery-lipo", "capacitor-100uf", "diode-1n4007", "buzzer"])(
    "swaps %s slots without changing terminal identities or wires", (templateId) => {
      const spec = example(templateId);
      spec.boards.push({ id: "r", kind: "resistor" });
      const before = normalizeWiringSpec(spec).boards[0]!;
      spec.wires = [{ from: before.pins[0]!.ref, to: "r.A" }];
      const next = swapComponentPolarityInSpec(spec, "part");
      const after = normalizeWiringSpec(next).boards[0]!;
      expect(after.pins.map((pin) => pin.id)).toEqual(before.pins.map((pin) => pin.id).reverse());
      expect(next.wires).toEqual(spec.wires);
      expect(swapComponentPolarityInSpec(next, "part")).toEqual(spec);
    },
  );
  it("rejects non-polarized and multi-terminal parts", () => {
    for (const id of ["resistor-220", "bench-psu", "transistor-npn", "mcu-uno"]) {
      const spec = example(id);
      expect(canSwapComponentPolarity(normalizeWiringSpec(spec).boards[0]!)).toBe(false);
      expect(swapComponentPolarityInSpec(spec, "part")).toBe(spec);
    }
    const ceramic = example("capacitor-100uf");
    ceramic.boards[0]!.polarized = false;
    ceramic.boards[0]!.props = { capType: "ceramic" };
    expect(swapComponentPolarityInSpec(ceramic, "part")).toBe(ceramic);
    expect(canFlipBoardPins(normalizeWiringSpec(example("bench-psu")).boards[0]!)).toBe(false);
    expect(canFlipBoardPins(normalizeWiringSpec(ceramic).boards[0]!)).toBe(false);
  });
  it.each(["capacitor-100uf", "diode-1n4007", "battery-lipo"])("rotates %s body markings with its terminals", (id) => {
    const spec = example(id);
    const before = svgFor(spec);
    const after = svgFor(swapComponentPolarityInSpec(spec, "part"));
    expect(before).toContain('data-polarity-angle="0"');
    expect(after).toMatch(/data-polarity-angle="-?180"/);
  });
  it("mirrors the LED leadframe and cathode flat", () => {
    const spec = example("led-red");
    expect(svgFor(spec)).toContain('data-cathode-side="right"');
    expect(svgFor(swapComponentPolarityInSpec(spec, "part")))
      .toContain('data-cathode-side="left"');
  });
});

describe("component electrical defaults", () => {
  it.each([
    ["battery-9v", "nominalVoltageV", 9],
    ["battery-lipo", "nominalVoltageV", 3.7],
    ["resistor-10k", "resistanceOhms", 10000],
    ["led-red", "forwardVoltageV", 2],
    ["bench-psu", "barrelVoltageV", 9],
    ["regulator-3v3", "outputVoltageV", 3.3],
  ])("restores %s defaults and preserves wiring/layout", (id, key, expected) => {
    const original = example(id);
    const changed = updateBoardInSpec(original, "part", { name: "Custom name", props: { [key]: 12 } });
    const board = normalizeWiringSpec(changed).boards[0]!;
    const reset = updateBoardInSpec(changed, "part", getDefaultComponentSettings(board));
    const result = normalizeWiringSpec(reset).boards[0]!;
    expect(result.props?.[key]).toBe(expected);
    expect(result.name).toBe("Custom name");
    expect(result.pins.map((pin) => [pin.id, pin.side])).toEqual(board.pins.map((pin) => [pin.id, pin.side]));
    expect(reset.wires).toEqual(changed.wires);
    if (result.kind === "battery") expect(result.pins.find((pin) => pin.id === "POS")?.voltage?.min).toBe(expected);
  });
  it("restores every bench channel and its enable switch", () => {
    const spec = example("bench-psu");
    spec.boards[0]!.props = { ...spec.boards[0]!.props, dcVoltageV: 28, usbCurrentA: 4, masterEnabled: false, dcEnabled: false };
    const defaults = getDefaultComponentSettings(normalizeWiringSpec(spec).boards[0]!);
    expect(defaults.props).toMatchObject({ dcVoltageV: 5, usbCurrentA: 0.5, masterEnabled: true, dcEnabled: true, barrelCurrentA: 1 });
  });
  it("preserves a swapped orientation and resets LED color and capacitor type", () => {
    const led = swapComponentPolarityInSpec(example("led-red"), "part");
    led.boards[0]!.props = { color: "Blue", forwardVoltageV: 3.2 };
    const board = normalizeWiringSpec(led).boards[0]!;
    const reset = updateBoardInSpec(led, "part", getDefaultComponentSettings(board));
    expect(reset.boards[0]!.props).toMatchObject({ color: "Red", forwardVoltageV: 2 });
    expect(reset.boards[0]!.pins).toEqual(led.boards[0]!.pins);
    const cap = example("capacitor-100uf");
    cap.boards[0]!.polarized = false;
    cap.boards[0]!.props = { capType: "ceramic", capacitanceUf: 0.1 };
    expect(getDefaultComponentSettings(normalizeWiringSpec(cap).boards[0]!))
      .toMatchObject({ polarized: true, props: { capType: "electrolytic", capacitanceUf: 100 } });
  });
});
