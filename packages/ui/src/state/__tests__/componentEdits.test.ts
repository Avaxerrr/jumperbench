import { expect, it } from "vitest";
import { computeDiagram, normalizeWiringSpec, renderDiagramSvg, WiringSpecSchema, type WiringSpecInput } from "@jumperbench/core";
import { copyParts, pasteParts, rotateParts } from "../componentEdits.js";
import { traceConnections } from "../connectionTrace.js";

const spec: WiringSpecInput = { title: "Daisy chain", boards: [
  { id: "controller", name: "C3", pins: { right: [{ id: "3V3", aliases: ["VDD"] }] } },
  { id: "lcd", pins: { left: ["VCC"] } },
  { id: "r3", kind: "resistor", value: "10kΩ", rotation: 90 },
  { id: "r5", kind: "resistor" },
], wires: [
  { id: "W22", from: "controller:VDD", to: "lcd.VCC", label: "LCD", note: "Keep" },
  { id: "W23", from: "lcd.VCC", to: "r3.B" },
  { id: "W24", from: "controller.3V3", to: "r5.B" },
  { id: "W25", from: "r3.A", to: "r5.A" },
] };
const computed = computeDiagram(normalizeWiringSpec(spec));

it.each([0, 90, 180, 270] as const)("finds clear space for repeated C3 copies at %i degrees", rotation => {
  let drawing: WiringSpecInput = { title: "C3", boards: [
    { id: "c3", template: "espressif/esp32-c3-supermini", rotation },
  ], wires: [] };
  let layout = computeDiagram(normalizeWiringSpec(drawing));
  const clip = copyParts(drawing, layout, new Set(["c3"]), {})!;
  for (let count = 0; count < 7; count++) {
    const result = pasteParts(drawing, layout, clip);
    drawing = result.spec;
    layout = computeDiagram(normalizeWiringSpec(drawing), { boardPositionOverrides: result.positions });
    const added = layout.boards.find(p => p.board.id === result.idMap.c3)!.rect;
    for (const { rect } of layout.boards) {
      if (rect === added) continue;
      expect(rect.x + rect.width + 20 <= added.x || added.x + added.width + 20 <= rect.x ||
        rect.y + rect.height + 20 <= added.y || added.y + added.height + 20 <= rect.y).toBe(true);
    }
  }
});

it("preserves pin identities, overrides and internal wires without leaking external wires or reusing IDs", () => {
  const clip = copyParts(spec, computed, new Set(["controller", "lcd", "r3"]),
    { [computed.diagram.wires[0]!.stableKey]: "blue" })!;
  const first = pasteParts(spec, computed, clip);
  expect(first.spec.boards[6]).toMatchObject({ rotation: 90, value: "10kΩ" });
  expect(first.spec.wires.slice(4)).toHaveLength(2);
  expect(first.spec.wires[4]).toMatchObject({ from: "controller_copy.3V3", to: "lcd_copy.VCC",
    label: "LCD", note: "Keep", color: "blue" });
  const second = pasteParts(first.spec, computeDiagram(normalizeWiringSpec(first.spec),
    { boardPositionOverrides: first.positions }), clip);
  expect(new Set(second.spec.wires.map(w => w.id)).size).toBe(8);
  expect(second.positions.controller_copy_2).not.toEqual(first.positions.controller_copy);
  expect(normalizeWiringSpec(second.spec).boards).toHaveLength(10);
});

it("separates direct solder joints, the whole shared rail and paths through resistors", () => {
  const trace = (scope: "net" | "direct" | "extended") => traceConnections(computed.diagram, "controller.3V3", scope);
  expect(trace("direct").wireIds).toEqual(new Set(["W22", "W24"]));
  expect(trace("net").wireIds).toEqual(new Set(["W22", "W23", "W24"]));
  expect(trace("extended").wireIds.size).toBe(4);
});

it("completes four turns around the same pivot with all routes on their original terminals", () => {
  const selected = new Set(["controller", "lcd", "r3"]);
  let current = computed;
  let working = spec;
  for (let turns = 0; turns < 4; turns++) {
    const result = rotateParts(working, current, selected, true);
    working = result.spec;
    current = computeDiagram(normalizeWiringSpec(working), { boardPositionOverrides: result.positions });
    for (const { wire, points } of current.wires) {
      const source = current.pinPositions.get(wire.fromRef)!;
      const target = current.pinPositions.get(wire.toRef)!;
      expect(points[0]).toMatchObject({ x: source.x, y: source.y });
      expect(points.at(-1)).toMatchObject({ x: target.x, y: target.y });
    }
  }
  expect(current.boards.map(p => p.rect)).toEqual(computed.boards.map(p => p.rect));
  expect(current.pinPositions).toEqual(computed.pinPositions);
});

it("rotates artwork, pin positions, stubs and route endpoints together and round-trips serialized specs", () => {
  const start = computed.pinPositions.get("controller.3V3")!;
  const { spec: rotated, positions } = rotateParts(spec, computed, new Set(["controller"]), true);
  const next = computeDiagram(normalizeWiringSpec(WiringSpecSchema.parse(rotated)), { boardPositionOverrides: positions });
  const pin = next.pinPositions.get("controller.3V3")!;
  expect(pin.dy).toBe(start.dx);
  expect(pin.stubY - pin.y).toBe(start.stubX - start.x);
  expect(next.wires.find(w => w.wire.id === "W22")!.points[0]).toEqual(expect.objectContaining({ x: pin.x, y: pin.y }));
  expect(renderDiagramSvg(next)).toMatch(/data-board-id="controller" transform="translate\([^)]+\) rotate\(90\)"/);
  expect(next.pinPositions.get("lcd.VCC")).toMatchObject({ x: computed.pinPositions.get("lcd.VCC")!.x });
});
