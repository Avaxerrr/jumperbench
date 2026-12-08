import { describe, expect, it } from "vitest";
import { arrangeSelectedBoards, computeDiagram, getCanvasGroupBounds, getDrawingBounds, normalizeWiringSpec } from "../index.js";

const diagram = normalizeWiringSpec({ title: "Scoped layout", boards: [
  { id: "uno", template: "arduino/uno-r3" },
  { id: "r", kind: "resistor", value: "330Ω" },
  { id: "cap", kind: "capacitor", value: "100µF", polarized: true },
  { id: "led", kind: "led" },
  { id: "outside", kind: "module", pins: { left: ["P", "Q"] } },
], wires: [
  { id: "internal", from: "uno.D9", to: "r.A" },
  { id: "boundary", from: "outside.P", to: "uno.GND" },
] });

describe("arranging group contents or an explicit selection", () => {
  it.each(["grid", "row", "column"] as const)("arranges targets without moving other parts or changing wires in %s mode", mode => {
    const initialPositions = {
      uno: { x: 1200, y: -200 }, r: { x: 1200, y: -200 }, cap: { x: 1200, y: -200 },
      led: { x: 1200, y: -200 }, outside: { x: -500, y: -700 },
    };
    const original = computeDiagram(diagram, { boardPositionOverrides: initialPositions });
    const targets = new Set(["uno", "r", "cap", "led", "missing"]);
    const moves = arrangeSelectedBoards(original.boards, targets, mode);
    expect(Object.keys(moves)).toEqual(["uno", "r", "cap", "led"]);
    const result = computeDiagram(diagram, { boardPositionOverrides: { ...initialPositions, ...moves } });
    expect(result.boards.find(board => board.board.id === "outside")!.rect)
      .toEqual(original.boards.find(board => board.board.id === "outside")!.rect);
    expect(result.diagram).toBe(diagram);
    expect(result.wires.map(item => item.wire)).toEqual(original.wires.map(item => item.wire));
    const boxes = result.boards.filter(board => targets.has(board.board.id)).map(board => getDrawingBounds([board]));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!, b = boxes[j]!;
      expect(a.x + a.width < b.x || b.x + b.width < a.x || a.y + a.height < b.y || b.y + b.height < a.y).toBe(true);
    }
    const bounds = getDrawingBounds(result.boards.filter(board => targets.has(board.board.id)));
    const before = getDrawingBounds(original.boards.filter(board => targets.has(board.board.id)));
    expect(Math.abs(bounds.x - before.x)).toBeLessThanOrEqual(5);
    expect(Math.abs(bounds.y - before.y)).toBeLessThanOrEqual(5);
    for (const wire of result.wires) {
      expect(wire.points[0]).toEqual({ x: result.pinPositions.get(wire.wire.fromRef)!.x, y: result.pinPositions.get(wire.wire.fromRef)!.y });
      expect(wire.points.at(-1)).toEqual({ x: result.pinPositions.get(wire.wire.toRef)!.x, y: result.pinPositions.get(wire.wire.toRef)!.y });
    }
  });

  it("finds clear space for expanded contents without shifting an obstructing component", () => {
    const original = computeDiagram(diagram, { boardPositionOverrides: {
      uno: { x: 0, y: 0 }, r: { x: 0, y: 0 }, cap: { x: 0, y: 0 }, led: { x: 0, y: 0 },
      outside: { x: 250, y: 0 },
    } });
    const targets = new Set(["uno", "r", "cap", "led"]);
    const before = structuredClone(original.boards);
    const moves = arrangeSelectedBoards(original.boards, targets, "row");
    const result = computeDiagram(diagram, { boardPositionOverrides: { outside: { x: 250, y: 0 }, ...moves } });
    const arranged = getDrawingBounds(result.boards.filter(board => targets.has(board.board.id)));
    const obstacle = getDrawingBounds(result.boards.filter(board => board.board.id === "outside"));
    expect(arranged.y).toBeGreaterThanOrEqual(obstacle.y + obstacle.height + 40);
    expect(original.boards).toEqual(before);
    expect(moves.outside).toBeUndefined();
  });

  it("is a no-op for an empty or stale selection", () => {
    const original = computeDiagram(diagram);
    expect(arrangeSelectedBoards(original.boards, new Set())).toEqual({});
    expect(arrangeSelectedBoards(original.boards, new Set(["missing"]))).toEqual({});
    expect(arrangeSelectedBoards([], new Set(["uno"]))).toEqual({});
  });

  it("keeps a rearranged group's heading clear of a fixed outside component", () => {
    const framed = normalizeWiringSpec({ title: "Group heading clearance", boards: ["a", "b", "outside"].map(id => ({ id, kind: "module", pins: { left: ["P"] } })),
      wires: [], canvasGroups: [{ id: "g", name: "Group", boardIds: ["a", "b"] }] });
    const positions = { a: { x: 0, y: 0 }, b: { x: 0, y: 0 }, outside: { x: 250, y: 0 } };
    const original = computeDiagram(framed, { boardPositionOverrides: positions });
    const moves = arrangeSelectedBoards(original.boards, new Set(["a", "b"]), "row", framed.canvasGroups);
    const result = computeDiagram(framed, { boardPositionOverrides: { ...positions, ...moves } });
    const frame = getCanvasGroupBounds(framed.canvasGroups![0]!, result.boards)!;
    const obstacle = getDrawingBounds(result.boards.filter(board => board.board.id === "outside"));
    expect(frame.y).toBeGreaterThanOrEqual(obstacle.y + obstacle.height + 40);
    expect(result.boards.find(board => board.board.id === "outside")!.rect).toEqual(original.boards.find(board => board.board.id === "outside")!.rect);
    expect(moves.outside).toBeUndefined();
  });

  it("keeps arranged contents clear of fixed group frames as well as their components", () => {
    const framed = normalizeWiringSpec({ title: "Fixed frame clearance", boards: ["a", "b", "outside"].map(id => ({ id, kind: "module", pins: { left: ["P"] } })),
      wires: [], canvasGroups: [{ id: "g", name: "Moving group", boardIds: ["a", "b"] }, { id: "other", name: "Fixed group", boardIds: ["outside"] }] });
    const positions = { a: { x: 0, y: 0 }, b: { x: 0, y: 0 }, outside: { x: 250, y: 0 } };
    const original = computeDiagram(framed, { boardPositionOverrides: positions });
    const moves = arrangeSelectedBoards(original.boards, new Set(["a", "b"]), "row", framed.canvasGroups);
    const result = computeDiagram(framed, { boardPositionOverrides: { ...positions, ...moves } });
    const moving = getCanvasGroupBounds(framed.canvasGroups![0]!, result.boards)!;
    const fixed = getCanvasGroupBounds(framed.canvasGroups![1]!, result.boards)!;
    expect(moving.y).toBeGreaterThanOrEqual(fixed.y + fixed.height + 40);
    expect(getCanvasGroupBounds(framed.canvasGroups![1]!, original.boards)).toEqual(fixed);
    expect(moves.outside).toBeUndefined();
  });

  it("keeps partial-member and ordinary selections scoped to the chosen components", () => {
    const original = computeDiagram(diagram, { boardPositionOverrides: { uno: { x: 0, y: 0 }, r: { x: 900, y: 0 }, cap: { x: 1800, y: 0 } } });
    const ids = new Set(["uno"]);
    const ordinary = arrangeSelectedBoards(original.boards, ids, "grid");
    const partial = arrangeSelectedBoards(original.boards, ids, "grid", [{ id: "g", name: "Partial", boardIds: ["uno", "r"] }]);
    expect(partial).toEqual(ordinary);
    expect(Object.keys(partial)).toEqual(["uno"]);
  });
});
