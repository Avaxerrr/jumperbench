import { describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, buildContinuityGraph, checkStockChanges, computeDiagram, DEFAULT_SIMULATION_INPUT,
  getComponentGuide, getPartPowerSupport, getPartTraceConnections, normalizeWiringSpec,
  renderDiagramSvg, resolveComponentProps, searchComponentTemplates, simulateDiagram,
} from "../index.js";
import { formatValueFromProps } from "../parts/properties.js";
import { getPartPowerSources } from "../parts/registry.js";

describe("kit parts", () => {
  it.each([4, 8])("keeps %i DIP channels independent across save, rendering, trace and continuity", count => {
    const catalogId = "dip-switch-" + count;
    const board = { id: "sw", catalogId };
    const open = normalizeWiringSpec({ title: "Open", boards: [board] }).boards[0]!;
    expect(open.pins).toHaveLength(2 * count);
    expect(getComponentGuide(open)?.properties).toHaveLength(count);
    expect(getPartTraceConnections(open)).toEqual([]);
    const props = { switch1: "on", ["switch" + count]: "on" };
    const edited = normalizeWiringSpec({ title: "Closed", boards: [{ ...board, props, rotation: 90 }] });
    const saved = boardToLibrarySpec(edited.boards[0]!);
    const d = normalizeWiringSpec({ title: "Saved", boards: [{ ...saved, id: "sw" }] });
    checkStockChanges(undefined, d);
    expect(resolveComponentProps(d.boards[0]!)).toMatchObject(props);
    expect(getPartTraceConnections(d.boards[0]!)).toEqual([["A1", "B1"], ["A" + count, "B" + count]]);
    const graph = buildContinuityGraph(d, DEFAULT_SIMULATION_INPUT);
    for (let n = 1; n <= count; n++) {
      const a = "sw.A" + n, b = "sw.B" + n;
      expect(graph.walk([a]).refs).toEqual(new Set(n === 1 || n === count ? [a, b] : [a]));
    }
    const svg = renderDiagramSvg(computeDiagram(d), { theme: "dark" });
    expect(svg.match(/data-closed="true"/g)).toHaveLength(2);
    expect(svg.match(/data-closed="false"/g)).toHaveLength(count - 2);
    expect(svg).not.toMatch(/NaN|Infinity/);
  });

  it("changes DC short detection only when the wired contact closes", () => {
    const short = (switch2: string) => simulateDiagram(normalizeWiringSpec({
      title: "Contact test",
      boards: [{ id: "sw", catalogId: "dip-switch-4", props: { switch1: "on", switch2 } },
        { id: "b", catalogId: "battery-9v" }],
      wires: [{ from: "b.POS", to: "sw.A2" }, { from: "b.NEG", to: "sw.B2" }],
    }), DEFAULT_SIMULATION_INPUT).shortCircuit;
    expect(short("off")).toBe(false);
    expect(short("on")).toBe(true);
  });

  it.each([
    ["speaker", "loudspeaker", ["POS", "NEG"], { impedanceOhm: 4, ratedW: 1 }, "4 Ω"],
    ["crystal", "XTAL", ["A", "B"], { frequencyMHz: 8, loadPf: 12 }, "8 MHz"],
  ] as const)("preserves %s ratings without inventing a DC model", (catalogId, term, pins, props, expected) => {
    expect(searchComponentTemplates(term).some(t => t.templateId === catalogId)).toBe(true);
    const d = normalizeWiringSpec({ title: "Kit", boards: [{ id: "p", catalogId, props }] });
    checkStockChanges(undefined, d);
    const b = d.boards[0]!;
    expect(b.pins.map(p => p.id)).toEqual(pins);
    expect(resolveComponentProps(b)).toMatchObject(props);
    expect(formatValueFromProps(b, resolveComponentProps(b))).toBe(expected);
    expect(getPartPowerSupport(b)).toMatchObject({ status: "reference", complete: false });
    expect(getPartPowerSources(b)).toEqual([]);
    const start = "p." + pins[0];
    expect(buildContinuityGraph(d, DEFAULT_SIMULATION_INPUT).walk([start]).refs).toEqual(new Set([start]));
    for (const theme of ["light", "dark"] as const) {
      const svg = renderDiagramSvg(computeDiagram(d), { theme });
      expect(svg).toContain("data-" + catalogId);
      expect(svg).not.toMatch(/NaN|Infinity/);
    }
  });
});
