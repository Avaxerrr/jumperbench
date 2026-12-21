import { describe, expect, it } from "vitest";
import {
  cadDesignSchema, cadFeatureSchema, cadProbeSchema, computeDiagram, defaultLayout,
  normalizeWiringSpec, resolveCadAssembly, type CadDesign,
} from "../index.js";

const computed = computeDiagram(normalizeWiringSpec({
  title: "Fixture",
  boards: [{ id: "cpu", template: "espressif/esp32-c3-supermini" }],
  wires: [],
}));
const design: CadDesign = {
  layout: { ...defaultLayout("Fixture"), edits: { cpu: { x: 1, y: 2, angle: 90 } } },
  bodies: [],
  enclosure: {
    wall: 2, lid: 2, floor: 2, cornerRadius: 3, posts: [], openings: [],
    lip: { width: 1.2, height: 2, gap: 0.25 },
    retention: [{ x: 26, y: 36, radius: 1.3, holeRadius: 0.6, clearanceRadius: 0.9 }],
  },
  probes: [
    { id: "port", kind: "connector", radius: 3, axis: "y", distance: 20, attachedTo: "cpu", anchor: "USB" },
    { id: "remove", kind: "disassembly", movingId: "case-lid", distance: 15 },
  ],
};

describe("CAD features and mechanical access", () => {
  it("recomputes attached clearance probes from current geometry", () => {
    const result = resolveCadAssembly(computed, design);
    expect(result.probes?.[0]).toMatchObject({
      attachedTo: "cpu", x: 12.5, y: 2, z: 5.79, angle: 90, distance: 20,
    });
    expect(result.probes?.[1]).toEqual(design.probes?.[1]);
    expect(design.probes?.[0]).not.toHaveProperty("x");
    expect(() => resolveCadAssembly(computed, { ...design, enclosure: undefined })).toThrow(/probe target/);
  });

  it("validates access shapes, contact references and ignored objects", () => {
    const probe = { id: "a", kind: "button", width: 4, depth: 2, distance: -3, reachId: "cpu" };
    expect(cadProbeSchema.parse(probe)).toEqual(probe);
    for (const patch of [
      { radius: 2 }, { distance: 0 }, { width: undefined }, { movingId: "cpu" }, { ignore: ["cpu"] },
      { reachTolerance: 1, reachId: undefined }, { anchor: "USB" },
    ]) expect(cadProbeSchema.safeParse({ ...probe, ...patch }).success).toBe(false);
    expect(cadDesignSchema.safeParse({ ...design, probes: [probe, probe] }).success).toBe(false);
    expect(() => resolveCadAssembly(computed, { ...design, probes: [
      { id: "a", kind: "tool", radius: 3, distance: 6, ignore: ["misspelled"] },
    ] })).toThrow(/Missing probe target/);
  });

  it("rejects impossible lip, pilot and retention sizes", () => {
    const existing = design.enclosure!;
    for (const patch of [
      { lip: { width: 1, height: 40, gap: 0.2 } },
      { lip: { width: 50, height: 1, gap: 0 } },
      { retention: [{ x: 2, y: 2, radius: 3, holeRadius: 2, clearanceRadius: 1 }] },
      { openings: [{ shape: "shell", op: "cut", thickness: 1 }] },
    ]) expect(cadDesignSchema.safeParse({ ...design, enclosure: { ...existing, ...patch } }).success).toBe(false);
  });

  it("requires dimensions and rejects unused or impossible parameters for every preset", () => {
    const presets = [
      { shape: "thread", radius: 2, pitch: 0.7, height: 5 },
      { shape: "fastener", radius: 2, headRadius: 3, height: 5, headHeight: 2 },
      { shape: "hinge", radius: 2, holeRadius: 1, width: 4, thickness: 1, height: 7 },
      { shape: "snap", width: 2, height: 6, thickness: 1, depth: 1 },
      { shape: "gear", module: 1, teeth: 20, holeRadius: 1.2, height: 4 },
      { shape: "sweep", radius: 1, path: [[0, 0, 0], [1, 4, 5]] },
      { shape: "spline", height: 4, points: [[0, 0], [2, 0], [0, 2]] },
      { shape: "shell", op: "cut", thickness: 1 },
    ];
    for (const part of presets) {
      const spec = { op: "add", ...part };
      expect(cadFeatureSchema.parse(spec)).toEqual(spec);
      expect(cadFeatureSchema.safeParse({ ...spec, fillet: 1 }).success).toBe(false);
      for (const k of Object.keys(part)) expect(cadFeatureSchema.safeParse({ ...spec, [k]: undefined }).success).toBe(false);
    }
    const invalidPatches = [
      { pitch: 0.01 }, { headRadius: 2 }, { holeRadius: 2.5 }, { thickness: 3 },
      { teeth: 3 }, { path: [[0, 1, 2], [0, 1, 2]] }, { height: -1 }, { op: "add" },
    ];
    presets.forEach((part, i) => {
      expect(cadFeatureSchema.safeParse({ op: "add", ...part, ...invalidPatches[i] }).success).toBe(false);
    });
  });
});
