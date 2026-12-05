import { describe, expect, it } from "vitest";
import { arrangeBoards, computeDiagram, getDrawingBounds, normalizeWiringSpec } from "../index.js";

describe("part arrangement", () => {
  const diagram = normalizeWiringSpec({ title: "Mixed sizes", boards: [
    { id: "uno", template: "arduino/uno-r3" },
    { id: "r", kind: "resistor", value: "330Ω" },
    { id: "cap", kind: "capacitor", value: "100µF", polarized: true },
    { id: "psu", kind: "psu" },
    { id: "led", kind: "led" },
  ], wires: [{ from: "uno.D9", to: "r.A" }] });

  it.each(["grid", "row", "column"] as const)("keeps mixed parts and sockets apart in %s mode and reroutes wires", mode => {
    const original = computeDiagram(diagram);
    const positions = arrangeBoards(original.boards, mode);
    const result = computeDiagram(diagram, { boardPositionOverrides: positions });
    const boxes = result.boards.map(board => getDrawingBounds([board]));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!, b = boxes[j]!;
      expect(a.x + a.width < b.x || b.x + b.width < a.x || a.y + a.height < b.y || b.y + b.height < a.y).toBe(true);
    }
    expect(result.wires[0]!.points[0]).toEqual({ x: result.pinPositions.get("uno.D9")!.x, y: result.pinPositions.get("uno.D9")!.y });
    expect(result.wires[0]!.points.at(-1)).toEqual({ x: result.pinPositions.get("r.A")!.x, y: result.pinPositions.get("r.A")!.y });
    const byId = new Map(result.boards.map(b => [b.board.id, getDrawingBounds([b])]));
    const ordered = original.boards.map(b => byId.get(b.board.id)!);
    // Bodies have different socket overhangs; align occupied bounds within the 10px snap.
    if (mode === "column") expect(Math.max(...boxes.map(b => b.x)) - Math.min(...boxes.map(b => b.x))).toBeLessThan(10);
    if (mode === "row") expect(Math.max(...boxes.map(b => b.y)) - Math.min(...boxes.map(b => b.y))).toBeLessThan(10);
    if (mode === "grid") {
      expect(ordered[0]!.x).toBeLessThan(ordered[1]!.x);
      expect(ordered[1]!.x).toBeLessThan(ordered[2]!.x);
      expect(Math.abs(ordered[0]!.x - ordered[3]!.x)).toBeLessThan(10);
      expect(ordered[3]!.y).toBeGreaterThan(ordered[0]!.y + ordered[0]!.height);
    }
    expect(diagram.boards.map(b => b.id)).toEqual(["uno", "r", "cap", "psu", "led"]);
  });

  it("handles an empty canvas and a single part", () => {
    expect(arrangeBoards([])).toEqual({});
    const board = computeDiagram(diagram).boards[0]!;
    expect(Object.keys(arrangeBoards([board]))).toEqual([board.board.id]);
  });
});
