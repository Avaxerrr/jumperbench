import { describe, expect, it } from "vitest";
import { computeDiagram, getDrawingBounds, normalizeWiringSpec, renderDiagramSvg } from "../index.js";

describe("Open canvas coordinates", () => {
  const diagram = normalizeWiringSpec({ title: "Negative coordinates", boards: [
    { id: "uno", template: "arduino/uno-r3" },
    { id: "r", kind: "resistor", value: "330Ω" },
  ], wires: [{ from: "uno.D9", to: "r.A" }] });

  it("preserves negative positions through layout and routes to the moved terminals", () => {
    const positions = { uno: { x: -920, y: -610 }, r: { x: -220, y: -100 } };
    const computed = computeDiagram(diagram, { boardPositionOverrides: positions });
    for (const board of computed.boards) {
      expect(board.rect.x).toBe(positions[board.board.id as keyof typeof positions].x);
      expect(board.rect.y).toBe(positions[board.board.id as keyof typeof positions].y);
    }
    const wire = computed.wires[0]!;
    const from = computed.pinPositions.get("uno.D9")!;
    const to = computed.pinPositions.get("r.A")!;
    expect(wire.points[0]).toEqual({ x: from.x, y: from.y });
    expect(wire.points.at(-1)).toEqual({ x: to.x, y: to.y });
    expect(wire.pathD).not.toContain("NaN");
  });

  it.each([
    { uno: { x: -920, y: -610 }, r: { x: -220, y: -100 } },
    { uno: { x: -920, y: 300 }, r: { x: 600, y: -600 } },
  ])("frames sockets and routed wires across the origin in SVG exports", (positions) => {
    const computed = computeDiagram(diagram, { boardPositionOverrides: positions });
    const bounds = getDrawingBounds(computed.boards, computed.wires);
    const svg = renderDiagramSvg(computed);
    const [x, y, width, height] = svg.match(/viewBox="([^"]+)"/)![1]!.split(" ").map(Number) as [number, number, number, number];
    expect(x).toBeLessThan(bounds.x);
    expect(y + 50).toBeLessThan(bounds.y);
    expect(x + width).toBeGreaterThan(bounds.x + bounds.width);
    expect(y + height).toBeGreaterThan(bounds.y + bounds.height);
    expect(svg).not.toContain("NaN");
  });
});
