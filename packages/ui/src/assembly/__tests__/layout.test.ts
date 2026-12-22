import { describe, expect, it } from "vitest";
import { computeDiagram, normalizeWiringSpec } from "@jumperbench/core";
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { defaultLayout, footprint, holeHints, inspectFit, placeParts, restoreLayout, updateBoard, type Part } from "../layout.js";
import { disposeObject, partModel } from "../geometry.js";

const diagram = normalizeWiringSpec({
  title: "Bench · 50 × 70 mm", description: "A–R left to right, 01–24 bottom up",
  boards: [
    { id: "cpu", template: "espressif/esp32-c3-supermini", subtitle: "B17–24 • H17–24" },
    { id: "r", kind: "resistor", subtitle: "A13 / E13", value: "10kΩ" },
    { id: "q", kind: "transistor", subtitle: "P18 E Q18 B R18 C" },
    { id: "link", kind: "module", subtitle: "D05 to D06", pins: { left: ["A", "B"] } },
  ], wires: [{ from: "cpu.3V3", to: "r.A" }],
});
const computed = computeDiagram(diagram);
const layout = defaultLayout(diagram.title, diagram.description);
const original = placeParts(computed, layout);
const cpu = original.find(p => p.id === "cpu")!;
const generic: Part = { ...cpu, width: 10, depth: 20, x: 0, y: 0, lift: 0, height: 5 };

describe("mechanical planning", () => {
  it("uses the configured two-lead LED diameter and color in the 3D model", () => {
    const spec = normalizeWiringSpec({ title: "LED", boards: [
      { id: "d1", catalogId: "led-blue", value: "#47BD93", props: { color: "#47BD93", diameterMm: "10" } },
    ] });
    const part = placeParts(computeDiagram(spec), layout)[0]!;
    expect(part).toMatchObject({ model: "led", width: 10, depth: 10 });
    const model = partModel(part);
    const lens = model.children[0]!.children[0] as Mesh;
    expect((lens.material as MeshStandardMaterial).color.getHexString()).toBe("47bd93");
    disposeObject(model);
  });

  it.each(["iflight/xing2-2207-1855kv", "barrel-jack-5521-switched", "ti/lm7805-to220",
    "potentiometer-10k", "trimmer-10k"])("keeps the %s illustration inside its millimeter envelope", catalogId => {
      const spec = normalizeWiringSpec({ title: "Scale", boards: [{ id: "p", catalogId }] });
      const part = placeParts(computeDiagram(spec), layout)[0]!;
      for (const angle of [0, 90, 180, 270] as const) {
        const group = partModel({ ...part, angle });
        const bounds = new Box3().setFromObject(group);
        const size = bounds.getSize(new Vector3());
        expect(size.x).toBeCloseTo(angle % 180 ? part.depth : part.width);
        expect(size.z).toBeCloseTo(angle % 180 ? part.width : part.depth);
        expect(bounds.max.y).toBeCloseTo(part.lift + part.height);
        disposeObject(group);
      }
    });

  it("decodes perfboard notes with the front row first and a centered grid", () => {
    expect(layout.board).toMatchObject({ width: 50, depth: 70, columns: 18, rows: 24, pitch: 2.54 });
    expect(cpu).toMatchObject({ x: -11.43, y: 20.32, model: "controller", width: 18 });
    expect(original.find(p => p.id === "r")).toMatchObject({ x: -16.51, y: 1.27, model: "resistor" });
    expect(original.find(p => p.id === "link")).toMatchObject({ model: "header", angle: 90 });
    expect(holeHints("P18 E Q18 B R18 C", layout.board)).toMatchObject({ x: 19.05, y: 13.97 });
    expect(holeHints("R12", layout.board)).toBeNull();
    expect(holeHints("A17–29", layout.board)).toBeNull();
  });

  it("keeps edits separate from schematic properties, rotation and endpoints", () => {
    const before = JSON.stringify(diagram);
    const parts = placeParts(computed, { ...layout, edits: { cpu: { angle: 90, height: 12, x: 8 } } });
    const edited = parts.find(p => p.id === "cpu")!;
    expect(footprint(edited)).toEqual({ w: 23, d: 18 });
    expect(edited.height).toBe(12);
    expect(JSON.stringify(diagram)).toBe(before);
  });

  it("checks centered wall and lid clearances, including lift, standoff and board thickness", () => {
    const fit = inspectFit(layout.board, [{ ...generic, x: 24, height: 20, lift: 3 }]);
    expect(fit).toMatchObject({ side: -1, end: 3, width: 58, height: 27.6, lid: -2.6 });
    expect(fit.issues).toHaveLength(3);
    expect(inspectFit(layout.board, [{ ...generic, excluded: true, x: 400 }]).issues).toEqual([]);
    expect(inspectFit({ ...layout.board, caseWidth: 49 }, []).issues).toHaveLength(1);
  });

  it("distinguishes edge contact, overlap and vertically separated parts", () => {
    const other = { ...generic, id: "second" };
    expect(inspectFit(layout.board, [generic, other]).issues).toHaveLength(1);
    expect(inspectFit(layout.board, [generic, { ...other, x: 10 }]).issues).toHaveLength(0);
    expect(inspectFit(layout.board, [generic, { ...other, lift: 5 }]).issues).toHaveLength(0);
    expect(inspectFit(layout.board, [generic, { ...other, angle: 90, x: 10 }]).issues).toHaveLength(1);
  });

  it("round trips layout files and bounds malformed grid values", () => {
    const current = { ...layout, edits: { cpu: { angle: 270, lift: 8, excluded: true } } };
    expect(restoreLayout(layout, JSON.stringify({ version: 1, ...current }))).toEqual(current);
    expect(updateBoard(layout.board, "width", 10).columns).toBe(3);
    expect(updateBoard(layout.board, "rows", Infinity)).toEqual(layout.board);
    expect(() => restoreLayout(layout, "{}")).toThrow();
    expect(() => restoreLayout(layout, '{"version":1,"board":"bad","edits":[]}')).toThrow();
    const bad = restoreLayout(layout, JSON.stringify({ version: 1, board: { pitch: -5, columns: 800 },
      edits: { cpu: { angle: 45, height: -1, model: "unknown" } } }));
    expect(bad.board.columns).toBe(50);
    expect(bad.edits.cpu).toEqual({ height: 0.1 });
  });

  it("scales physical controller geometry in mm and turns it around its center", () => {
    const group = partModel({ ...cpu, angle: 90 });
    const bounds = new Box3().setFromObject(group);
    const size = bounds.getSize(new Vector3());
    expect(size.x).toBeCloseTo(cpu.depth);
    expect(size.z).toBeCloseTo(cpu.width);
    expect(bounds.max.y).toBeCloseTo(cpu.lift + cpu.height);
    disposeObject(group);
  });
});
