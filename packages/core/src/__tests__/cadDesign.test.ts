import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  cadBodySchema, cadCaseSchema, cadDesignSchema, cadFeatureSchema, cadLayoutSchema, computeDiagram,
  defaultLayout, normalizeWiringSpec, resolveCadAssembly, restoreLayout, worldCadAnchors,
  type CadBody, type CadCase, type CadDesign,
} from "../index.js";

const computed = computeDiagram(normalizeWiringSpec({
  title: "C3 · 50 × 70 mm", description: "A–R left to right, 01–24 bottom up",
  boards: [
    { id: "cpu", template: "espressif/esp32-c3-supermini", subtitle: "B17–24 • H17–24" },
    { id: "switch", kind: "button", subtitle: "P03 Q03" },
  ],
  wires: [],
}));
const layout = defaultLayout(computed.diagram.title, computed.diagram.description);
const block: CadBody = {
  id: "bracket", label: "Side bracket", role: "printable", x: 1, y: 2, z: 3, angle: 90, accuracy: "estimated",
  features: [{ op: "add", shape: "box", width: 10, depth: 12, height: 3 }],
};
const enclosure: CadCase = {
  wall: 2, floor: 2, lid: 2, cornerRadius: 3, posts: [{ x: 20, y: 30, radius: 3, holeRadius: 1.5 }],
  openings: [{ op: "cut", shape: "box", axis: "y", width: 12, depth: 6, height: 20,
    attachedTo: "cpu", anchor: "USB", y: -0.5, angle: 10 }],
};
function build(bodies: CadBody[], patch: Partial<CadDesign> = {}) {
  return resolveCadAssembly(computed, { layout, bodies, ...patch });
}

describe("CAD placement and constraints", () => {
  it("builds estimated envelopes for the circuit and exposes nominal pin and connector positions", () => {
    const body = build([]).bodies.find(b => b.id === "cpu")!;
    expect(body).toMatchObject({ x: -11.43, y: 20.32, z: 3, angle: 0, accuracy: "estimated", role: "reference" });
    expect(body.features).toEqual([{ op: "add", shape: "box", width: 18, depth: 23, height: 4.5 }]);
    const anchors = worldCadAnchors(body);
    expect(anchors).toHaveLength(17);
    expect(anchors.find(a => a.id === "GPIO5")).toMatchObject({ x: -19.05, y: 29.21, z: 3 });
    expect(anchors.find(a => a.id === "USB")).toMatchObject({ x: -11.43, y: 31.82, z: 5.79 });
  });

  it("keeps upright and axial cylinder envelopes centered, falling back for noncircular dimensions", () => {
    const mixed = computeDiagram(normalizeWiringSpec({
      title: "Envelopes", boards: [
        { id: "c", kind: "capacitor", polarized: true },
        { id: "led", kind: "led" }, { id: "r", kind: "resistor" }, { id: "f", kind: "fuse" },
        { id: "d", kind: "diode" },
      ], wires: [],
    }));
    const result = resolveCadAssembly(mixed, { layout, bodies: [] });
    const envelope = (id: string) => result.bodies.find(b => b.id === id)?.features[0];
    expect(envelope("c")).toEqual({ op: "add", shape: "cylinder", radius: 4, height: 12 });
    expect(envelope("led")).toEqual({ op: "add", shape: "cylinder", radius: 2.5, height: 8.5 });
    for (const [id, length, r] of [["r", 6.5, 1.2], ["f", 20, 2.5], ["d", 6, 1.25]] as const) {
      expect(envelope(id)).toEqual({ op: "add", shape: "cylinder", axis: "x", height: length, radius: r, x: -length / 2, z: r });
    }
    const override = resolveCadAssembly(mixed, { layout: { ...layout, edits: { r: { depth: 2.8 } } }, bodies: [] });
    expect(override.bodies.find(b => b.id === "r")?.features[0]).toMatchObject({
      shape: "box", width: 6.5, height: 2.4, depth: 2.8,
    });
  });

  it("recomputes anchored cuts when the component rotates without modifying design inputs", () => {
    const before = JSON.stringify(enclosure);
    expect(build([], { enclosure }).enclosure?.openings[0]).toMatchObject({ x: -11.43, y: 31.32, z: 5.79, angle: 10 });
    const moved = build([], { enclosure, layout: { ...layout, edits: { cpu: { x: 0, y: 5, angle: 90 } } } });
    expect(moved.enclosure?.openings[0]).toEqual({
      x: 11, y: 5, z: 5.79, angle: 100, op: "cut", shape: "box", axis: "y", width: 12, depth: 6, height: 20,
    });
    expect(JSON.stringify(enclosure)).toEqual(before);
  });

  it("resolves attachment chains in any order including a rotated reference replacement", () => {
    const replacement: CadBody = { ...block, role: "reference", id: "cpu", x: 0, y: 0, z: 0,
      accuracy: "manufacturer", source: "drawing A",
      anchors: [{ id: "plug", x: 5, y: 0, z: 1, angle: -90 }] };
    const body: CadBody = { ...block, attachedTo: "cpu", anchor: "plug" };
    const follower: CadBody = { ...block, attachedTo: block.id, id: "lid" };
    const { bodies } = build([follower, body, replacement]);
    expect(bodies.filter(b => b.id === replacement.id)).toHaveLength(1);
    expect(bodies.find(b => b.id === "bracket")).toMatchObject({ x: -10.43, y: 17.32, z: 7, angle: 90 });
    expect(bodies.find(b => b.id === "lid")).toMatchObject({ x: -8.43, y: 16.32, z: 10, angle: 180 });
  });

  it("rejects ambiguous, dangling, excluded, circular or reserved links", () => {
    expect(() => build([block, block])).toThrow(/unique/);
    expect(() => build([{ ...block, id: "cpu" }])).toThrow(/reference/);
    expect(() => build([{ ...block, id: "case-lid" }])).toThrow(/reserved/);
    expect(() => build([{ ...block, id: "bad id" }])).toThrow(/Invalid/);
    expect(() => build([{ ...block, attachedTo: "anything" }])).toThrow(/Missing/);
    expect(() => build([{ ...block, attachedTo: "cpu", anchor: "none" }])).toThrow(/anchor/);
    expect(() => build([{ ...block, attachedTo: "b" }, { ...block, id: "b", attachedTo: block.id }])).toThrow(/Cyclic/);
    const without = { ...layout, edits: { cpu: { excluded: true } } };
    expect(build([], { layout: without }).bodies.map(b => b.id)).toEqual(["switch"]);
    expect(() => build([], { layout: without, enclosure })).toThrow(/excluded/);
  });
});

describe("CAD schema validation", () => {
  it("keeps user evidence through a browser layout round trip and rejects unsubstantiated accuracy", () => {
    const edits = { cpu: { width: 17.9, accuracy: "measured", source: "caliper notes",
      anchors: [{ id: "test", x: 1, y: 2, z: 3, angle: 0 }] } };
    const fromViewer = restoreLayout(layout, JSON.stringify({ version: 1, ...layout, edits }));
    expect(fromViewer.edits).toEqual(edits);
    expect(build([], { layout: fromViewer }).bodies.find(b => b.id === "cpu")).toMatchObject({
      accuracy: "measured", source: "caliper notes", anchors: edits.cpu.anchors,
    });
    expect(cadBodySchema.safeParse({ ...block, accuracy: "verified" }).success).toBe(false);
    expect(cadLayoutSchema.safeParse({ ...layout, edits: { cpu: { accuracy: "measured" } } }).success).toBe(false);
  });

  it("validates feature-specific dimensions and attachment scopes", () => {
    const circle = { op: "cut", shape: "cylinder", height: 3, radius: 1 };
    expect(cadFeatureSchema.parse(circle)).toEqual(circle);
    expect(cadFeatureSchema.safeParse({ ...circle, width: 2 }).success).toBe(false);
    expect(cadFeatureSchema.safeParse({ ...circle, fillet: 2 }).success).toBe(false);
    expect(cadFeatureSchema.safeParse({ ...circle, chamfer: 0.2, fillet: 0.2 }).success).toBe(false);
    const polygon = { op: "add", shape: "polygon", height: 4, points: [[0, 0], [2, 0], [0, 2]] };
    expect(cadFeatureSchema.parse(polygon)).toEqual(polygon);
    expect(cadFeatureSchema.safeParse({ ...polygon, points: [[0, 0], [1, 1], [2, 2]] }).success).toBe(false);
    expect(cadBodySchema.safeParse({ ...block, features: [circle] }).success).toBe(false);
    expect(cadBodySchema.safeParse({ ...block, features: [circle], assetId: "a".repeat(64) }).success).toBe(true);
    expect(cadBodySchema.safeParse({ ...block, features: [...block.features, ...enclosure.openings] }).success).toBe(false);
    expect(cadCaseSchema.safeParse({ ...enclosure, openings: block.features }).success).toBe(false);
    expect(cadCaseSchema.safeParse({ ...enclosure, posts: [{ x: 0, y: 1, radius: 1, holeRadius: 1 }] }).success).toBe(false);
    expect(cadLayoutSchema.safeParse({ ...layout, board: { ...layout.board, rows: 99 } }).success).toBe(false);
    expect(cadLayoutSchema.safeParse({ ...layout, edits: { cpu: { angle: 25 } } }).success).toBe(false);
    expect(() => build([], { enclosure: { ...enclosure, cornerRadius: 42 } })).toThrow(/radius/);
    const flat = { ...layout, board: { ...layout.board, standoff: 0 } };
    expect(() => build([], { layout: flat, enclosure })).toThrow(/Posts/);
  });

  it("validates loft sections, revolution profiles and incompatible parameters", () => {
    const points = [[0, 0], [2, 0], [2, 3], [0, 3]];
    const revolve = { op: "add", shape: "revolve", points };
    expect(cadFeatureSchema.parse(revolve)).toEqual(revolve);
    for (const patch of [{ points: [[-1, 0], [1, 0], [0, 1]] }, { height: 3 }, { fillet: 1 }, { topPoints: points }])
      expect(cadFeatureSchema.safeParse({ ...revolve, ...patch }).success).toBe(false);
    const loft = { op: "cut", shape: "loft", height: 10, points, topPoints: [[0, 0], [2, 0], [1, 2]] };
    expect(cadFeatureSchema.parse(loft)).toEqual(loft);
    for (const patch of [{ topPoints: undefined }, { topPoints: [[1, 1], [2, 2], [3, 3]] }, { height: undefined }, { chamfer: 1 }])
      expect(cadFeatureSchema.safeParse({ ...loft, ...patch }).success).toBe(false);
  });

  it("exposes JSON schemas for MCP clients and rejects unrecognized fields", () => {
    expect(z.toJSONSchema(cadDesignSchema, { target: "draft-7" })).toMatchObject({ type: "object" });
    expect(cadDesignSchema.safeParse({ layout, bodies: [], extra: 1 }).success).toBe(false);
  });
});
