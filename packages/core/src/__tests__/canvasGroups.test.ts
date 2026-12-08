import { expect, it } from "vitest";
import { CanvasGroupSchema, WiringSpecSchema, computeDiagram, getBoardConnections, getCanvasGroupBounds, getCanvasDrawingBounds,
  normalizeWiringSpec, removeBoardsFromSpec, removeCanvasGroupFromSpec, renderDiagramSvg, setCanvasGroupInSpec, simulateDiagram, type WiringSpecInput } from "../index.js";

const fixture = (): WiringSpecInput => ({ title: "Frames", boards: [
  { id: "hub", kind: "module", pins: { left: ["P", "Q"] } },
  { id: "a", kind: "resistor" }, { id: "b", kind: "led" }, { id: "c", kind: "module", pins: { left: ["P", "Q"] } },
], wires: [{ id: "out", from: "hub.P", to: "a.A" }, { id: "in", from: "b.A", to: "hub.Q" },
  { id: "internal", from: "hub.P", to: "hub.Q" }, { id: "other", from: "c.P", to: "c.Q" }] });
const group = { id: "g", name: "Sensor cluster", color: "#3B82F6", boardIds: ["a", "b"] };

it("round-trips optional frames without changing wires, simulation or auto-layout", () => {
  const original = fixture(), grouped = setCanvasGroupInSpec(original, group);
  const a = normalizeWiringSpec(original), b = normalizeWiringSpec(JSON.parse(JSON.stringify(WiringSpecSchema.parse(grouped))));
  expect(b.canvasGroups).toEqual([group]); expect(original.canvasGroups).toBeUndefined();
  expect(b.wires).toEqual(a.wires); expect(b.tabs).toEqual(a.tabs);
  expect(computeDiagram(b).boards).toEqual(computeDiagram(a).boards);
  expect(simulateDiagram(b)).toEqual(simulateDiagram(a));
});
it("explicitly transfers members and drops emptied frames without duplicating boards", () => {
  const first = setCanvasGroupInSpec(fixture(), group);
  const next = setCanvasGroupInSpec(first, { id: "second", name: "Other", boardIds: ["a", "a", "c"] });
  expect(next.canvasGroups).toEqual([{ ...group, boardIds: ["b"] }, { id: "second", name: "Other", boardIds: ["a", "c"] }]);
  expect(first.canvasGroups?.[0]?.boardIds).toEqual(["a", "b"]);
  expect(setCanvasGroupInSpec(next, { id: "second", name: "All", boardIds: ["a", "b", "c"] }).canvasGroups).toHaveLength(1);
});
it("ungrouping preserves components and wires, and missing frame removal is a no-op", () => {
  const spec = setCanvasGroupInSpec(fixture(), group), next = removeCanvasGroupFromSpec(spec, "g");
  expect(next.boards).toEqual(spec.boards); expect(next.wires).toEqual(spec.wires); expect(next.canvasGroups).toEqual([]);
  expect(removeCanvasGroupFromSpec(spec, "missing")).toBe(spec);
});
it("board deletion removes stale membership and cleans empty frames", () => {
  const spec = setCanvasGroupInSpec(fixture(), group);
  expect(removeBoardsFromSpec(spec, ["a"]).canvasGroups).toEqual([{ ...group, boardIds: ["b"] }]);
  const next = removeBoardsFromSpec(spec, ["a", "b"]);
  expect(next.canvasGroups).toEqual([]); expect(next.boards.map(board => board.id)).toEqual(["hub", "c"]);
});
it("rejects dangling, repeated or overlapping membership and duplicate frame identities", () => {
  for (const groups of [[{ ...group, boardIds: ["missing"] }], [{ ...group, boardIds: ["a", "a"] }],
    [group, { ...group, id: "other" }], [group, { ...group, boardIds: ["c"] }]]) {
    expect(() => normalizeWiringSpec({ ...fixture(), canvasGroups: groups })).toThrow();
  }
  expect(() => setCanvasGroupInSpec(fixture(), { ...group, boardIds: ["missing"] })).toThrow();
});
it("validates names, nonempty membership and safe colors", () => {
  for (const patch of [{ name: "  " }, { name: "a".repeat(81) }, { boardIds: [] }, { color: 'red\" onload=\"alert(1)' }])
    expect(CanvasGroupSchema.safeParse({ ...group, ...patch }).success).toBe(false);
});
it("derives frames around physical terminals and tracks exact common drag offsets", () => {
  const computed = computeDiagram(normalizeWiringSpec(setCanvasGroupInSpec(fixture(), group)));
  const before = getCanvasGroupBounds(group, computed.boards)!;
  const after = getCanvasGroupBounds(group, computed.boards, { a: { x: 37, y: -120 }, b: { x: 37, y: -120 } })!;
  expect(after).toEqual({ ...before, x: before.x + 37, y: before.y - 120 });
  expect(getCanvasGroupBounds({ ...group, boardIds: ["missing"] }, computed.boards)).toBeNull();
  const bounds = getCanvasDrawingBounds(computed.boards, computed.wires, [group]);
  expect(bounds.x).toBeLessThanOrEqual(before.x); expect(bounds.y).toBeLessThanOrEqual(before.y);
  expect(bounds.x + bounds.width).toBeGreaterThanOrEqual(before.x + before.width);
});
it("exports escaped, colored group frames behind wires and inside the SVG viewport", () => {
  const spec = setCanvasGroupInSpec(fixture(), { ...group, name: '<script>"&' });
  const svg = renderDiagramSvg(computeDiagram(normalizeWiringSpec(spec)));
  expect(svg).toContain('&lt;script&gt;&quot;&amp;'); expect(svg).not.toContain('<script>'); expect(svg).toContain('stroke="#3B82F6"');
  expect(svg.indexOf('id="jb-canvas-groups"')).toBeLessThan(svg.indexOf('id="jb-wires"'));
  expect(svg.indexOf('data-canvas-group-header-id')).toBeGreaterThan(svg.indexOf('id="jb-wires"'));
  expect(svg.indexOf('data-canvas-group-header-id')).toBeLessThan(svg.indexOf('id="jb-boards"'));
});
it("returns every direct wire once in either direction and excludes unrelated wires", () => {
  const computed = computeDiagram(normalizeWiringSpec(fixture()));
  expect(getBoardConnections(computed, new Set(["hub"])).map(w => w.wire.id)).toEqual(["out", "in", "internal"]);
  expect(getBoardConnections(computed, new Set(["hub", "a"]))).toHaveLength(3);
  expect(getBoardConnections(computed, new Set())).toEqual([]);
  expect(getBoardConnections(computed, new Set(["missing"]))).toEqual([]);
});
