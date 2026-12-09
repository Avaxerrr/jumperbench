import { describe, expect, it } from "vitest";
import {
  computeDiagram, estimatePinLabelWidth, getBoardSilhouetteStyle, getFramelessChromeY, getPinDetails,
  getPinDisplayLabels, getPinLabelPlacement, normalizeWiringSpec, renderDiagramSvg,
} from "../index.js";
import type { BoardSpec } from "../schema.js";

const one = (board: BoardSpec) => normalizeWiringSpec({ title: "Readable pins", boards: [board] });
const nucleo = "stmicroelectronics/nucleo-g431kb-mb1430-a02";

describe("compact, source-preserving pin labels", () => {
  it.each([
    ["espressif/esp32-s3-devkitc-1-n16r8", "4", "4"],
    [nucleo, "CN4_7", "D4"],
    ["raspberrypi/pico-2", "GP4", "GP4"],
    ["pjrc/teensy-4-1", "14", "14 / A0"],
  ])("preserves authored naming for %s", (template, id, label) => {
    const b = one({ id: "m", template }).boards[0]!;
    const p = b.pins.find(p => p.id === id || p.label === label)!;
    expect(p).toBeDefined();
    expect(getPinDisplayLabels(b).get(p.id)).toBe(label);
  });

  it("keeps connector position, canonical endpoint and chip aliases in details", () => {
    const b = one({ id: "m", template: nucleo }).boards[0]!, p = b.pins.find(p => p.id === "CN4_7")!;
    expect(getPinDisplayLabels(b).get(p.id)).toBe("D4");
    expect(getPinDetails(p)).toContain("Terminal: m.CN4_7");
    expect(getPinDetails(p)).toContain("Position: CN4.7");
    expect(getPinDetails(p)).toContain("PB7");
  });

  it("distinguishes repeated reserved pads by their physical position", () => {
    const b = one({ id: "m", template: "tdk/icm-42688-p-lga14" }).boards[0]!, labels = getPinDisplayLabels(b);
    expect([2, 3, 10, 11].map(n => labels.get(`RESV_${n}`))).toEqual(["RESV 2", "RESV 3", "RESV 10", "RESV 11"]);
    expect(new Set(b.pins.map(p => p.id)).size).toBe(14);
  });

  it("keeps repeated supply labels compact while their endpoints stay distinct", () => {
    const b = one({ id: "m", template: "raspberrypi/pico-2" }).boards[0]!, labels = getPinDisplayLabels(b);
    const grounds = b.pins.filter(p => p.label === "GND");
    expect(grounds.length).toBeGreaterThan(1);
    expect(grounds.every(p => labels.get(p.id) === "GND")).toBe(true);
    expect(new Set(grounds.map(getPinDetails)).size).toBe(grounds.length);
  });

  it("does not inflate a board to fit aliases and hidden header metadata", () => {
    const spec: BoardSpec = { id: "m", kind: "mcu", visual: "controller-header", pins: { left: [{ id: "L", label: "D1", role: "gpio" }], right: [{ id: "R", label: "D2", role: "gpio" }] } };
    const detailed: BoardSpec = { ...spec, pins: { left: [{ id: "L", label: "D1", role: "gpio", row: "VERY-LONG-HEADER-POSITION", aliases: ["LONG_GPIO_FUNCTION_NAME_WITH_DETAILS"] }], right: spec.pins!.right } };
    expect(computeDiagram(one(detailed)).boards[0]!.rect).toEqual(computeDiagram(one(spec)).boards[0]!.rect);
  });

  it("puts top pin text below the title band", () => {
    const pb = computeDiagram(one({ id: "m", template: "nxp/mfrc52202hn1-hvqfn32" })).boards[0]!;
    const labels = getPinDisplayLabels(pb.board);
    for (const pin of pb.pins.filter(p => p.pin.side === "top")) {
      const label = getPinLabelPlacement(pb, pin, labels.get(pin.pin.id)!, false)!;
      expect(label.y - label.fontSize).toBeGreaterThan(pb.rect.y + pb.headerHeight);
    }
  });

  it("spaces long top and bottom labels apart instead of forcing 48px pitch", () => {
    const pb = computeDiagram(one({ id: "m", kind: "module", pins: {
      top: [{ id: "A", label: "EXT_CLOCK_INPUT" }, { id: "B", label: "DATA" }, { id: "C", label: "SYNCHRONIZATION" }],
      bottom: [{ id: "D", label: "LONG_OUTPUT_LABEL" }, { id: "E", label: "GROUND_REFERENCE" }],
    } })).boards[0]!;
    for (const side of ["top", "bottom"]) {
      const pins = pb.pins.filter(p => p.pin.side === side);
      for (let i = 1; i < pins.length; i++) {
        const a = pins[i - 1]!, b = pins[i]!;
        expect(b.x - a.x).toBeGreaterThan((estimatePinLabelWidth(a.pin.label, 10.5) + estimatePinLabelWidth(b.pin.label, 10.5)) / 2);
      }
    }
  });

  it("keeps all contacts inside a requested compact custom board", () => {
    const pb = computeDiagram(one({ id: "m", template: nucleo, sizeMode: "custom", width: 120, height: 100 })).boards[0]!;
    for (const pin of pb.pins) if (!pin.connector) {
      expect(pin.y).toBeGreaterThanOrEqual(pb.rect.y);
      expect(pin.y).toBeLessThanOrEqual(pb.rect.y + pb.rect.height);
    }
  });

  it("exports one compact label and a full accessible title for the same terminal", () => {
    const diagram = computeDiagram(one({ id: "m", template: nucleo })), svg = renderDiagramSvg(diagram);
    expect(svg).toContain('data-pin-label="m.CN4_7">D4</text>');
    expect(svg).toContain("Position: CN4.7");
    expect(svg).toContain("Terminal: m.CN4_7");
    expect(svg).not.toContain("D4 [CN4.7]");
    expect(svg).not.toContain('font-size="8.5"');
  });

  it("keeps unused labels readable without changing their unused restriction", () => {
    const diagram = computeDiagram(one({ id: "m", template: nucleo })), b = diagram.boards[0]!.board;
    const pin = b.pins.find(p => p.id === "CN4_10")!, svg = renderDiagramSvg(diagram, { theme: "dark" });
    expect(pin.unused).toBe(true);
    const group = svg.slice(svg.indexOf('data-pin-ref="m.CN4_10"'), svg.indexOf('data-pin-ref="m.CN4_11"'));
    expect(group).toContain('data-pin-unused="true"');
    expect(group).toContain(`fill="${getBoardSilhouetteStyle(b, "dark").pinLabelColor}"`);
    expect(getPinDetails(pin)).toContain("Unused / leave disconnected");
  });

  it("keeps breadboard legends and sockets instead of rendering hundreds of labels", () => {
    const pb = computeDiagram(one({ id: "m", catalogId: "breadboard-400" })).boards[0]!;
    expect(getPinLabelPlacement(pb, pb.pins[0]!, "A1", true)).toBeNull();
    expect(pb.pins).toHaveLength(400);
  });

  it("keeps wire endpoints attached after label-driven spacing changes", () => {
    const spec = { title: "Top connection", boards: [{ id: "m", kind: "module", pins: { top: [{ id: "A", label: "LONG_DATA_LABEL" }, { id: "B", label: "ANOTHER_LONG_LABEL" }] } }, { id: "r", kind: "resistor" }], wires: [{ from: "m.A", to: "r.A" }] };
    const d = normalizeWiringSpec(spec), before = JSON.stringify(d.boards[0]!.pins), computed = computeDiagram(d);
    expect(JSON.stringify(d.boards[0]!.pins)).toBe(before);
    const p = computed.pinPositions.get("m.A")!;
    expect(computed.wires[0]!.points[0]).toEqual({ x: p.x, y: p.y });
  });

  it("moves compact package hover controls clear of the cathode label", () => {
    const pb = computeDiagram(one({ id: "m", template: "vishay/1n5819-do41" })).boards[0]!;
    expect(getFramelessChromeY(pb, true) + 18).toBeLessThan(pb.rect.y);
  });

  it("preserves the normal hover-control position when labels do not intersect it", () => {
    const pb = computeDiagram(one({ id: "m", kind: "capacitor", polarized: true })).boards[0]!;
    expect(pb.rect.height).toBeGreaterThan(120);
    expect(getFramelessChromeY(pb, true)).toBe(pb.rect.y + 2);
  });
});
