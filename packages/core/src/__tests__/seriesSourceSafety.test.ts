import { beforeAll, describe, expect, it } from "vitest";
import {
  DEFAULT_SIMULATION_INPUT, evaluateProposedWire, normalizeWiringSpec,
  registerPartPackage, runSafetyChecks, simulateDiagram,
} from "../index.js";
import { sourceExample } from "../parts/examples/source.example.js";
import type { WiringSpecInput } from "../schema.js";

const relevant = (spec: WiringSpecInput) => runSafetyChecks(normalizeWiringSpec(spec))
  .filter(issue => issue.ruleId === "direct-power-short" || issue.ruleId === "psu-port-voltage");

function stack(kind: "battery" | "example-source", count: number, loadVoltage: number, reverse = false): WiringSpecInput {
  const boards: WiringSpecInput["boards"] = [
    ...Array.from({ length: count }, (_, i) => ({ id: `s${i}`, kind, ...(kind === "battery" ? { voltage: "5V", props: { nominalVoltageV: 5 } } : {}) })),
    { id: "load", kind: "series-test-load", pins: { left: [{ id: "VCC", role: "power_vcc", voltage: `${loadVoltage}V` }, { id: "GND", role: "gnd" }] } },
  ];
  if (reverse) boards.reverse();
  return { title: "Series source references", boards, wires: [
    ...Array.from({ length: count - 1 }, (_, i) => ({ from: `s${i}.POS`, to: `s${i + 1}.NEG` })),
    { from: `s${count - 1}.POS`, to: "load.VCC" }, { from: "load.GND", to: "s0.NEG" },
  ] };
}

describe("floating series-source safety", () => {
  beforeAll(() => {
    registerPartPackage(sourceExample);
    registerPartPackage({ components: [{ kind: "series-test-load", label: "Rated load",
      simulation: { connections: () => [["VCC", "GND"]], stamp: ({ resistor }) => resistor("VCC", "GND", 1000) } }] });
  });

  it.each(["battery", "example-source"] as const)("accepts series %s sources and compares to the load's own return", kind => {
    for (const count of [2, 3]) for (const reverse of [false, true]) {
      const spec = stack(kind, count, count * 5, reverse);
      expect(relevant(spec)).toEqual([]);
      const sim = simulateDiagram(normalizeWiringSpec(spec), DEFAULT_SIMULATION_INPUT);
      expect(sim.shortCircuit).toBe(false);
      expect(sim.pinVoltages["load.VCC"]! - sim.pinVoltages["load.GND"]!).toBeCloseTo(count * 5, 1);
    }
  });

  it.each(["battery", "example-source"] as const)("still flags an excessive stacked %s voltage", kind => {
    const issues = relevant(stack(kind, 2, 5));
    expect(issues.filter(issue => issue.ruleId === "direct-power-short")).toEqual([]);
    expect(issues).toContainEqual(expect.objectContaining({ ruleId: "psu-port-voltage", message: expect.stringContaining("10V relative to the target return") }));
  });

  it("accepts a proposed series connection and still blocks own-return and common-return shorts", () => {
    const complete = stack("example-source", 2, 10);
    const open = { ...complete, wires: complete.wires!.slice(1) };
    expect(evaluateProposedWire(normalizeWiringSpec(open), "s0.POS", "s1.NEG").status).toBe("ok");
    const bare: WiringSpecInput = { title: "Common source returns", boards: [{ id: "a", kind: "example-source" }, { id: "b", kind: "example-source" }], wires: [{ from: "a.NEG", to: "b.NEG" }] };
    const diagram = normalizeWiringSpec(bare);
    expect(evaluateProposedWire(diagram, "a.POS", "a.NEG")).toMatchObject({ status: "block", ruleId: "direct-power-short" });
    expect(evaluateProposedWire(diagram, "a.POS", "b.NEG")).toMatchObject({ status: "block", ruleId: "direct-power-short" });
    expect(relevant({ ...bare, wires: [...bare.wires!, { from: "a.POS", to: "b.NEG" }] })).toContainEqual(expect.objectContaining({ ruleId: "direct-power-short" }));
  });

  it("does not hide a closed source-only loop or output-to-load-ground error", () => {
    const loop: WiringSpecInput = { title: "Source loop", boards: [{ id: "a", kind: "example-source" }, { id: "b", kind: "example-source" }], wires: [{ from: "a.POS", to: "b.NEG" }, { from: "b.POS", to: "a.NEG" }] };
    expect(relevant(loop).some(issue => issue.ruleId === "direct-power-short")).toBe(true);
    expect(simulateDiagram(normalizeWiringSpec(loop)).shortCircuit).toBe(true);
    const bad = stack("example-source", 2, 10);
    bad.wires!.push({ from: "s1.POS", to: "load.GND" });
    expect(relevant(bad).some(issue => issue.ruleId === "direct-power-short")).toBe(true);
  });
});
