import { describe, expect, it } from "vitest";
import { computeDiagram, flipBoardPinsInSpec, getAllComponentTemplates, normalizeWiringSpec, renderDiagramSvg } from "../index.js";
import type { WiringSpecInput } from "../index.js";

const catalog = getAllComponentTemplates();
describe("servo and polarized package terminals", () => {
  it("keeps servo power in the middle of the connector even for legacy mirrored pin arrays", () => {
    const model = catalog.find((item) => item.templateId === "servo-sg90")!;
    const board = { ...model.spec, id: "servo" };
    const legacy = { ...board, pins: { right: board.pins!.left } };
    for (const spec of [board, legacy]) {
      const computed = computeDiagram(normalizeWiringSpec({ title: "Servo", boards: [spec], wires: [] }));
      const pins = computed.boards[0]!.pins;
      expect(pins.map((p) => p.pin.id)).toEqual(["GND", "VCC", "SIG"]);
      expect(new Set(pins.map((p) => p.y)).size).toBe(1);
      expect(pins[0]!.x).toBeLessThan(pins[1]!.x);
      expect(pins[1]!.x).toBeLessThan(pins[2]!.x);
      expect(pins[1]!.pin.role).toBe("power_5v");
    }
  });
  it.each(["capacitor-100uf", "battery-lipo"])("%s routes attached wires to the new bottom contacts", (id) => {
    const model = catalog.find((item) => item.templateId === id)!;
    const spec: WiringSpecInput = { title: "Polarized terminals", boards: [{ ...model.spec, id: "part" }, { id: "r", kind: "resistor" }], wires: [{ from: "part.POS", to: "r.A" }] };
    const computed = computeDiagram(normalizeWiringSpec(spec));
    const pins = computed.boards.find((b) => b.board.id === "part")!.pins;
    expect(pins.every((p) => p.dy === 1 && p.pin.side === "bottom")).toBe(true);
    expect(pins[0]!.y).toBe(pins[1]!.y);
    const positive = computed.pinPositions.get("part.POS")!;
    expect(computed.wires[0]!.points[0]).toEqual({ x: positive.x, y: positive.y });
  });
});
describe("three-lead component contacts", () => {
  for (const id of ["transistor-npn", "mosfet-n", "regulator-3v3", "potentiometer-10k"]) {
    const model = catalog.find((item) => item.templateId === id)!;
    const firstPin = Object.values(model.spec.pins!).flat()[0]!;
    const spec: WiringSpecInput = { title: "Terminal routing", boards: [{ ...model.spec, id: "part" }, { id: "r", kind: "resistor" }],
      wires: [{ from: `part.${(typeof firstPin === "string" ? firstPin : firstPin.id)}`, to: "r.A" }] };
    it(`${id}: moving the body reroutes wires to the three bottom contacts`, () => {
      const computed = computeDiagram(normalizeWiringSpec(spec), { boardPositionOverrides: { part: { x: -120, y: 240 } } });
      const part = computed.boards.find((board) => board.board.id === "part")!;
      expect(new Set(part.pins.map((pin) => pin.y)).size).toBe(1);
      expect(part.pins.every((pin) => pin.dy === 1 && pin.dx === 0 && pin.y > part.rect.y + part.rect.height / 2)).toBe(true);
      const terminal = computed.pinPositions.get(spec.wires![0]!.from)!;
      expect(computed.wires[0]!.points[0]).toEqual({ x: terminal.x, y: terminal.y });
      const svg = renderDiagramSvg(computed, { theme: "dark" });
      for (const pin of part.pins) {
        expect(svg).toContain(`<text x="${pin.x}" y="${pin.y + 18}" text-anchor="middle"`);
        expect(pin.y + 18).toBeLessThan(part.rect.y + part.rect.height - 12);
      }
    });
    it(`${id}: physical terminal identities cannot be arbitrarily mirrored`, () => {
      const flipped = flipBoardPinsInSpec(spec, "part");
      const before = computeDiagram(normalizeWiringSpec(spec)).boards.find((board) => board.board.id === "part")!;
      const after = computeDiagram(normalizeWiringSpec(flipped)).boards.find((board) => board.board.id === "part")!;
      expect(after.pins.map((pin) => pin.pin.id)).toEqual(before.pins.map((pin) => pin.pin.id));
      expect(flipped).toBe(spec);
      expect(flipped.wires).toEqual(spec.wires);
    });
  }
});
