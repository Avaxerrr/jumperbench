import { describe, expect, it } from "vitest";
import {
  checkStockChanges, getAllComponentTemplates, inspectStockGeometry, normalizeWiringSpec,
  restoreStockGeometry, stockAdvice, swapComponentPolarityInSpec, type WiringSpecInput,
} from "../index.js";

const example: WiringSpecInput = { title: "C3 resistor geometry", boards: [
  { id: "r2", kind: "resistor", value: "10kΩ", pins: { left: ["A"], top: [{ id: "B", label: "2", aliases: ["OUT"] }] } },
  { id: "r4", kind: "resistor", value: "10kΩ", rotation: 90, pins: {
    left: [{ id: "B", label: "1", note: "Tach" }], top: [{ id: "A", label: "2" }],
  } },
], wires: [{ from: "r2.OUT", to: "r4.B", id: "w" }] };

describe("Stock part geometry", () => {
  it("accepts the complete stock catalog, including expanded older presets", () => {
    const catalog = getAllComponentTemplates();
    for (const { templateId, spec } of catalog) {
      for (const source of [{ catalogId: templateId }, spec]) {
        const board = normalizeWiringSpec({ title: "Check", boards: [{ ...source, id: "part" }] }).boards[0]!;
        expect(inspectStockGeometry(board, catalog), templateId).toBeUndefined();
      }
    }
  });

  it("permits supported polarity swaps and rotations", () => {
    for (const catalogId of ["led-red", "diode-1n4007", "battery-9v"]) {
      const next = swapComponentPolarityInSpec({ title: "Swap", boards: [{ id: "p", catalogId, rotation: 90 }] }, "p");
      expect(stockAdvice(normalizeWiringSpec(next))).toEqual({});
    }
  });

  it("restores both unusual terminal layouts by ID and retains custom metadata and aliases", () => {
    const original = structuredClone(example);
    const diagram = normalizeWiringSpec(example);
    expect(stockAdvice(diagram, ["r4"])).toMatchObject({ stock: [{ id: "r4", canRestore: true }] });
    expect(() => checkStockChanges(undefined, diagram)).toThrow("allowCustomGeometry");
    expect(() => checkStockChanges(undefined, diagram, true)).not.toThrow();
    expect(() => checkStockChanges(example, diagram)).not.toThrow();
    const next = restoreStockGeometry(example, ["r2", "r4"]);
    expect(example).toEqual(original);
    expect(next.boards[1]).toMatchObject({ rotation: 90, value: "10kΩ", pins: {
      left: [{ id: "A", label: "2" }], right: [{ id: "B", label: "1", note: "Tach" }],
    } });
    expect(next.wires).toEqual(example.wires);
    expect(normalizeWiringSpec(next).wires).toEqual(diagram.wires);
    expect(stockAdvice(normalizeWiringSpec(next))).toEqual({});
  });

  it("detects stock appearance changes and refuses to guess a pin mapping", () => {
    const cpu = { id: "cpu", template: "espressif/esp32-c3-supermini", sizeMode: "custom" as const, width: 284, height: 355 };
    const resized = { title: "Canvas sizing", boards: [cpu] };
    expect(() => checkStockChanges(undefined, normalizeWiringSpec(resized))).not.toThrow();
    const spec = { title: "Appearance", boards: [{ ...cpu, visual: "unknown" }] };
    expect(() => checkStockChanges(undefined, normalizeWiringSpec(spec))).toThrow("artwork");
    expect(restoreStockGeometry(spec, ["cpu"]).boards[0]).toEqual(cpu);
    const custom = { title: "Custom contacts", boards: [{ id: "r", catalogId: "resistor-220", pins: { left: ["X"], right: ["Y"] } }] };
    expect(stockAdvice(normalizeWiringSpec(custom))).toMatchObject({ stock: [{ canRestore: false }] });
    expect(() => restoreStockGeometry(custom, ["r"])).toThrow("terminal IDs");
  });

  it("suggests a matching preset without changing custom boards or guessing ambiguous matches", () => {
    const pins = { left: ["X"], right: ["Y"] };
    const diagram = normalizeWiringSpec({ title: "Custom", boards: [
      { id: "c", name: "ESP32-C3 Super Mini", pins },
      { id: "r", name: "Resistor", value: "10k", pins },
      { id: "unknown", name: "Resistor", pins },
    ] });
    expect(() => checkStockChanges(undefined, diagram)).not.toThrow();
    expect(stockAdvice(diagram)).toEqual({ stock: [
      { id: "c", suggestedCatalogId: "mcu-esp32-c3-supermini" },
      { id: "r", suggestedCatalogId: "resistor-10k" },
    ] });
  });
});
