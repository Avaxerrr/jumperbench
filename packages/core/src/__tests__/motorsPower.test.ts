import { describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, computeDiagram, DEFAULT_SIMULATION_INPUT, defaultLayout,
  getDefaultComponentSettings, getPartPowerSupport, normalizeWiringSpec, placeParts,
  renderDiagramSvg, searchComponentTemplates, simulateDiagram, traceElectricalNet,
} from "../index.js";

const input = { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true };
const one = (catalogId: string) => normalizeWiringSpec({ title: "Catalog", boards: [{ id: "p", catalogId }] });

describe("three-phase motor catalog", () => {
  const cases = [
    ["iflight/xing2-2207-1855kv", 1855, 29.08, 32.6, 35.08],
    ["iflight/xing2-2207-2755kv", 2755, 29.08, 32.6, 40.35],
    ["emax/eco-ii-2207-1700kv", 1700, 27.5, 33.2, 38],
    ["emax/eco-ii-2207-1900kv", 1900, 27.5, 33.2, 45],
    ["emax/eco-ii-2207-2400kv", 2400, 27.5, 33.2, 43],
    ["betafpv/1103-8000kv", 8000, 14, 14, undefined],
    ["betafpv/1103-11000kv", 11000, 14, 14, undefined],
    ["betafpv/1103-15000kv", 15000, 14, 14, undefined],
    ["betafpv/0802se-2022-19500kv", 19500, 10.5, 13.8, undefined],
  ] as const;
  it.each(cases)("keeps winding data and mechanical evidence for %s", (id, kv, width, height, peakA) => {
    const d = one(id), b = d.boards[0]!;
    const tpl = searchComponentTemplates("drone " + kv + "KV").find(t => t.templateId === id)!;
    expect(tpl.manufacturer?.toLowerCase()).toBe(id.split("/")[0]);
    expect(tpl.datasheetUrl).toMatch(/^https:\/\//);
    expect(b.props?.kv).toBe(kv);
    expect(b.props?.peakA).toBe(peakA);
    expect(b.pins.map(p => p.id)).toEqual(["U", "V", "W"]);
    expect([...traceElectricalNet(d, "p.U").pinRefs]).toEqual(["p.U"]);
    expect(getPartPowerSupport(b)).toMatchObject({ status: "reference", complete: false, sources: [tpl.datasheetUrl] });
    expect(simulateDiagram(d, input).totalCurrentMa).toBe(0);
    const computed = computeDiagram(d);
    expect(placeParts(computed, defaultLayout(""))[0]).toMatchObject({
      model: "brushless", width, depth: width, height, source: tpl.datasheetUrl,
      accuracy: id.includes("1103") ? "estimated" : "manufacturer",
    });
    expect(renderDiagramSvg(computed)).toContain('data-physical-package="brushless-motor"');
    const copy = normalizeWiringSpec({ title: "Restored", boards: [{ id: "copy", ...boardToLibrarySpec(b) }] }).boards[0]!;
    expect(copy.props).toEqual(b.props);
    expect(copy.powerProfile).toEqual(b.powerProfile);
  });

  it("keeps custom dimensions separate from the stator code, dropping manufacturer accuracy on overrides", () => {
    for (const catalogId of ["motor-brushless", "emax/eco-ii-2207-2400kv"]) {
      const d = normalizeWiringSpec({ title: "Motor", boards: [{ id: "m", catalogId,
        props: { size: "2306", kv: 1760, diameterMm: 28.7, heightMm: 34.25 }, rotation: 90 }] });
      const computed = computeDiagram(d);
      expect(placeParts(computed, defaultLayout(""))[0]).toMatchObject({
        width: 28.7, depth: 28.7, height: 34.25, accuracy: "estimated", angle: 90,
      });
      expect(getDefaultComponentSettings(d.boards[0]!).props.kv).toBe(catalogId === "motor-brushless" ? 1900 : 2400);
    }
  });
});

describe("nominal LiPo sources and distribution", () => {
  it.each([1, 2, 3, 4, 5, 6])("exposes a %iS source and the original battery contacts", cells => {
    const id = cells === 1 ? "battery-lipo" : "battery-lipo-" + cells + "s";
    const d = one(id), v = 37 * cells / 10;
    expect(searchComponentTemplates("LiPo " + cells + "S").map(t => t.templateId)).toContain(id);
    expect(getDefaultComponentSettings(d.boards[0]!).props.nominalVoltageV).toBe(v);
    expect(simulateDiagram(d, input).pinVoltages["p.POS"]).toBeCloseTo(v, 3);
    expect(renderDiagramSvg(computeDiagram(d))).toContain("LiPo " + v + "V");
    expect(d.pinMap.get("p.NEG")?.role).toBe("gnd");
    expect(d.pinMap.get("p.POS")?.voltage?.min).toBe(v);
  });

  it("keeps raw positive and return taps independent, with no implicit regulator", () => {
    const d = one("pdb-quad");
    expect(traceElectricalNet(d, "p.V4", { throughPassives: false }).pinRefs)
      .toEqual(new Set(["p.VBAT", "p.V1", "p.V2", "p.V3", "p.V4"]));
    expect(traceElectricalNet(d, "p.G2").pinRefs)
      .toEqual(new Set(["p.GND", "p.G1", "p.G2", "p.G3", "p.G4"]));
  });

  it("routes a 4S pack through the PDB and a configured UBEC into a resistor", () => {
    const d = normalizeWiringSpec({ title: "Supply", boards: [
      { id: "pack", catalogId: "battery-lipo-4s" }, { id: "bus", catalogId: "pdb-quad" },
      { id: "bec", catalogId: "bec-ubec-configured" }, { id: "load", catalogId: "resistor-1k" },
    ], wires: [
      { from: "pack.POS", to: "bus.VBAT" }, { from: "pack.NEG", to: "bus.GND" },
      { id: "in", from: "bus.V1", to: "bec.VIN" }, { from: "bus.G1", to: "bec.GND" },
      { id: "out", from: "bec.VOUT", to: "load.A" }, { from: "load.B", to: "bec.OUT_GND" },
    ] });
    const bec = d.boardMap.get("bec")!;
    expect(getPartPowerSupport(bec)).toMatchObject({ status: "estimated", basis: "configured" });
    const sim = simulateDiagram(d, input);
    expect(sim.converged).toBe(true);
    expect(sim.shortCircuit).toBe(false);
    expect(sim.pinVoltages["bus.V4"]).toBeCloseTo(14.8, 1);
    expect(sim.pinVoltages["bec.VOUT"]).toBeCloseTo(5, 2);
    expect(sim.wireStates.out!.currentMa).toBeCloseTo(5, 1);
    expect(sim.sourcePower).toHaveLength(1);
    const vin = sim.pinVoltages["bec.VIN"]! - sim.pinVoltages["bec.GND"]!;
    expect(sim.wireStates.in!.currentMa).toBeCloseTo(5 + 25 / (vin * 0.9), 1);
  });
});

describe("basic power kit", () => {
  it("switches MB102 rail contacts independently while keeping both returns connected", () => {
    const id = "mb102-breadboard-supply";
    const off = one(id);
    expect([...traceElectricalNet(off, "p.RAIL1").pinRefs]).toEqual(["p.RAIL1"]);
    for (const [jumper1, jumper2] of [["5v", "3v3"], ["3v3", "3v3"], ["off", "5v"]] as const) {
      const d = normalizeWiringSpec({ title: "Jumpers", boards: [{ id: "p", catalogId: id, props: { jumper1, jumper2 } }] });
      const net = (pin: string) => traceElectricalNet(d, "p." + pin, { throughPassives: false }).pinRefs;
      expect(net("V5").has("p.RAIL1")).toBe(jumper1 === "5v");
      expect(net("V3V3").has("p.RAIL1")).toBe(jumper1 === "3v3");
      expect(net("V5").has("p.RAIL2")).toBe(jumper2 === "5v");
      expect(net("V3V3").has("p.RAIL2")).toBe(jumper2 === "3v3");
      expect(net("RAIL1").has("p.RAIL2")).toBe(jumper1 === jumper2);
      expect(net("GND")).toEqual(new Set(["p.GND", "p.G1", "p.G2"]));
      expect(getPartPowerSupport(d.boards[0]!)).toMatchObject({ status: "reference", complete: false });
      expect(simulateDiagram(d, input).sourcePower ?? []).toHaveLength(0);
    }
  });

  it.each([["AC1", "AC2"], ["AC2", "AC1"]])("rectifies the DC case %s positive and %s negative", (positive, negative) => {
    const d = normalizeWiringSpec({ title: "Bridge", boards: [
      { id: "pack", catalogId: "battery-9v" }, { id: "br", catalogId: "bridge-rectifier" },
      { id: "load", catalogId: "resistor-1k" },
    ], wires: [
      { from: "pack.POS", to: "br." + positive }, { from: "pack.NEG", to: "br." + negative },
      { from: "br.POS", to: "load.A" }, { from: "br.NEG", to: "load.B" },
    ] });
    const result = simulateDiagram(d, input);
    expect(result.shortCircuit).toBe(false);
    expect(result.converged).toBe(true);
    expect(result.pinVoltages["load.A"]! - result.pinVoltages["load.B"]!).toBeCloseTo(7.6, 1);
    expect(result.totalCurrentMa).toBeCloseTo(7.6, 1);
  });
});

it("rejects out-of-range input on a configured UBEC", () => {
  const d = normalizeWiringSpec({ title: "Undervoltage", boards: [
    { id: "pack", catalogId: "battery-lipo" },
    { id: "bec", catalogId: "bec-ubec-configured" },
    { id: "load", catalogId: "resistor-1k" },
  ], wires: [
    { from: "pack.POS", to: "bec.VIN" }, { from: "pack.NEG", to: "bec.GND" },
    { id: "out", from: "bec.VOUT", to: "load.A" }, { from: "load.B", to: "bec.OUT_GND" },
  ] });
  const result = simulateDiagram(d, input);
  expect(result.alerts.some(a => a.boardId === "bec" && a.code === "profile-range")).toBe(true);
  expect(result.wireStates.out!.currentMa).toBeCloseTo(0, 2);
});
