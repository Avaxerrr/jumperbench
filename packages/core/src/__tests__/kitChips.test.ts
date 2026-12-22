import { describe, expect, it } from "vitest";
import { computeDiagram, DEFAULT_SIMULATION_INPUT, defaultLayout, getAllComponentTemplates, getPartPowerSupport,
  normalizeWiringSpec, placeParts, renderDiagramSvg, simulateDiagram, traceElectricalNet } from "../index.js";

const fixture = (catalogId: string) => normalizeWiringSpec({ title: "Starter kit", boards: [{ id: "p", catalogId }] });
const physicalOrder = (catalogId: string) => [...fixture(catalogId).boards[0]!.pins]
  .sort((a, b) => Number(a.row) - Number(b.row)).map(p => p.id).join(" ");

describe("starter kit packages", () => {
  const quad = "1A 1B 1Y 2A 2B 2Y GND 3Y 3A 3B 4Y 4A 4B VCC";
  it.each([
    ["ne555p-pdip8", "GND TRIG OUT RESET CONT THRES DISCH VCC"],
    ["tlc555cp-pdip8", "GND TRIG OUT RESET CONT THRES DISCH VDD"],
    ["lm358p-pdip8", "OUT1 IN1_NEG IN1_POS VNEG IN2_POS IN2_NEG OUT2 VPOS"],
    ["lm393p-pdip8", "OUT1 IN1_NEG IN1_POS GND IN2_POS IN2_NEG OUT2 VCC"],
    ["lm386n-1-pdip8", "GAIN1 IN_NEG IN_POS GND OUT VS BYPASS GAIN8"],
    ["l293dne-pdip16", "EN12 1A 1Y GND4 GND5 2Y 2A VCC2 EN34 3A 3Y GND12 GND13 4Y 4A VCC1"],
    ["sn74hc00n-pdip14", quad], ["sn74hc08n-pdip14", quad], ["sn74hc32n-pdip14", quad], ["sn74hc86n-pdip14", quad],
    ["sn74hc04n-pdip14", "1A 1Y 2A 2Y 3A 3Y GND 4Y 4A 5Y 5A 6Y 6A VCC"],
    ["sn74hc02n-pdip14", "1Y 1A 1B 2Y 2A 2B GND 3A 3B 3Y 4A 4B 4Y VCC"],
  ])("orders the %s package counterclockwise from pin 1", (part, ids) => {
    const id = "ti/" + part;
    expect(physicalOrder(id)).toBe(ids);
    const board = fixture(id).boards[0]!;
    const { left, right } = board.pinsBySide;
    expect(left[0]!.row).toBe("1");
    expect(right[0]!.row).toBe(String(board.pins.length));
    expect([...left, ...right.slice().reverse()].map(p => p.id).join(" ")).toBe(ids);
    expect(getPartPowerSupport(board).sources[0]).toContain("ti.com/lit/");
    expect(renderDiagramSvg(computeDiagram(fixture(id)))).toContain('data-ic-case="PDIP"');
  });

  it("keeps L293D logic, motor supply and outputs isolated from bonded ground pins", () => {
    const d = fixture("ti/l293dne-pdip16");
    expect(getPartPowerSupport(d.boards[0]!)).toMatchObject({ status: "unknown", complete: false });
    expect(traceElectricalNet(d, "p.GND5").pinRefs).toEqual(new Set(["p.GND4", "p.GND5", "p.GND12", "p.GND13"]));
    expect(traceElectricalNet(d, "p.VCC1").pinRefs).toEqual(new Set(["p.VCC1"]));
  });

  it.each([
    ["ne555p", "VCC", "GND", 5, 3], ["tlc555cp", "VDD", "GND", 5, 0.18],
    ["lm358p", "VPOS", "VNEG", 5, 0.7], ["lm393p", "VCC", "GND", 5, 0.45],
    ["lm386n-1", "VS", "GND", 6, 4],
  ] as const)("estimates unloaded %s supply current at its test point", (part, positive, negative, volts, expected) => {
    const d = normalizeWiringSpec({ title: "No load", boards: [{ id: "p", catalogId: "ti/" + part + "-pdip8" },
      { id: "s", kind: "battery", voltage: volts + "V" }], wires: [
      { from: "s.POS", to: "p." + positive }, { from: "s.NEG", to: "p." + negative }] });
    const sim = simulateDiagram(d, DEFAULT_SIMULATION_INPUT);
    expect(Math.abs(sim.totalCurrentMa - expected)).toBeLessThan(0.051);
    const outputs = d.boards[0]!.pins.filter(p => p.id.startsWith("OUT"));
    expect(outputs.length).toBeGreaterThan(0);
    for (const output of outputs) expect(sim.pinVoltages[output.ref]).toBeNull();
  });

  it.each([[5, 9], [12, 18]])("models the %i V regulator with the TO-220 pin order", (out, input) => {
    const catalogId = "ti/lm78" + String(out).padStart(2, "0") + "-to220";
    expect(physicalOrder(catalogId)).toBe("IN GND OUT");
    const d = normalizeWiringSpec({ title: "Bench", boards: [{ id: "p", catalogId },
      { id: "s", kind: "battery", voltage: input + "V" }, { id: "r", kind: "resistor", props: { resistanceOhms: 1000 } }],
      wires: [{ from: "s.POS", to: "p.IN" }, { from: "s.NEG", to: "p.GND" },
        { from: "p.OUT", to: "r.A" }, { from: "r.B", to: "p.GND" }] });
    const sim = simulateDiagram(d, DEFAULT_SIMULATION_INPUT);
    expect(sim.pinVoltages["p.OUT"]).toBeCloseTo(out, 1);
    expect(sim.totalCurrentMa).toBeCloseTo(out + 8.5, 0);
    expect(placeParts(computeDiagram(d), defaultLayout("")).find(p => p.id === "p")?.model).toBe("to220");
    expect(renderDiagramSvg(computeDiagram(d))).toContain('data-ic-case="TO-220"');
  });

  it.each([
    ["sc56-11ewa", "A", "COM8"], ["sa56-11ewa", "COM3", "A"],
    ["cc56-12ewa", "DP", "DIG2"], ["ca56-12ewa", "DIG4", "B"], ["dc10ewa", "A1", "K1"],
  ])("applies correct polarity to %s and keeps the remaining segments off", (model, positive, negative) => {
    const catalogId = "kingbright/" + model;
    const d = normalizeWiringSpec({ title: "Static pattern", boards: [{ id: "p", catalogId },
      { id: "s", kind: "battery", voltage: "5V" }, { id: "r", kind: "resistor", props: { resistanceOhms: 330 } }],
      wires: [{ from: "s.POS", to: "r.A" }, { from: "r.B", to: "p." + positive }, { from: "p." + negative, to: "s.NEG" }] });
    const sim = simulateDiagram(d, DEFAULT_SIMULATION_INPUT);
    expect(sim.boardStates.p?.currentMa).toBeCloseTo(9.4, 0);
    expect(sim.totalCurrentMa).toBeCloseTo(9.4, 0);
    const computed = computeDiagram(d);
    const dimensions = placeParts(computed, defaultLayout("")).find(p => p.id === "p")!;
    expect(dimensions.accuracy).toBe("manufacturer");
    expect(dimensions.width).toBe(model[0] === "s" ? 12.7 : model[0] === "c" ? 50.3 : 25.4);
    for (const theme of ["light", "dark"] as const) expect(renderDiagramSvg(computed, { theme })).toContain("data-display-");
    expect(getAllComponentTemplates().find(p => p.templateId === catalogId)?.datasheetUrl).toContain("kingbrightusa.com/");
  });

  it.each([["K2", "idle"], ["K1", "overcurrent"]])("checks DC10EWA anode 1 against %s", (cathode, status) => {
    const d = normalizeWiringSpec({ title: "Bar", boards: [{ id: "p", catalogId: "kingbright/dc10ewa" },
      { id: "s", kind: "battery", voltage: "5V" }, { id: "r", kind: "resistor", props: { resistanceOhms: 68 } }],
      wires: [{ from: "s.POS", to: "r.A" }, { from: "r.B", to: "p.A1" }, { from: "p." + cathode, to: "s.NEG" }] });
    const sim = simulateDiagram(d, DEFAULT_SIMULATION_INPUT);
    expect(sim.boardStates.p?.status).toBe(status);
    expect(sim.alerts.some(a => a.message.includes("30 mA per-segment"))).toBe(status === "overcurrent");
  });

  it("keeps physical selects, paired commons and bar graph cathodes in drawing order", () => {
    expect(physicalOrder("kingbright/sc56-11ewa")).toBe("E D COM3 C DP B A COM8 F G");
    expect(physicalOrder("kingbright/ca56-12ewa")).toBe("E D DP C G DIG4 B DIG3 DIG2 F A DIG1");
    expect(physicalOrder("kingbright/dc10ewa")).toBe("A1 A2 A3 A4 A5 A6 A7 A8 A9 A10 K10 K9 K8 K7 K6 K5 K4 K3 K2 K1");
    expect(traceElectricalNet(fixture("kingbright/sa56-11ewa"), "p.COM3").pinRefs).toEqual(new Set(["p.COM3", "p.COM8"]));
    expect(traceElectricalNet(fixture("kingbright/cc56-12ewa"), "p.DIG1").pinRefs).toEqual(new Set(["p.DIG1"]));
  });
});
