import { describe, expect, it } from "vitest";
import { normalizeWiringSpec } from "../schema.js";
import { DEFAULT_SIMULATION_INPUT, simulateDiagram } from "../simulate.js";

describe("DC Nodal Simulation Engine", () => {
  it("returns unpowered zero state when powered is false", () => {
    const diagram = normalizeWiringSpec({
      title: "LED Circuit",
      boards: [
        {
          id: "psu",
          name: "5V Bench PSU",
          kind: "psu",
          props: { outputVoltageV: 5 },
          pins: {
            right: [
              { id: "VOUT", label: "+5V", role: "power_5v" },
              { id: "GND", label: "GND", role: "gnd" },
            ],
          },
        },
        {
          id: "r1",
          name: "R1",
          kind: "resistor",
          value: "220Ω",
          props: { resistanceOhms: 220 },
          pins: {
            left: [{ id: "A", label: "1", role: "other" }],
            right: [{ id: "B", label: "2", role: "other" }],
          },
        },
      ],
      wires: [
        { from: "psu.VOUT", to: "r1.A" },
        { from: "r1.B", to: "psu.GND" },
      ],
    });

    const res = simulateDiagram(diagram, { ...DEFAULT_SIMULATION_INPUT, powered: false });
    expect(res.powered).toBe(false);
    expect(res.totalCurrentMa).toBe(0);
    expect(res.pinVoltages["psu.VOUT"]).toBeNull();
    expect(res.wireStates[diagram.wires[0]!.id]!.energized).toBe(false);
  });

  it("computes accurate current and lights a red LED through a 220Ω resistor", () => {
    const diagram = normalizeWiringSpec({
      title: "5V LED + 220R",
      boards: [
        {
          id: "psu",
          name: "5V PSU",
          kind: "psu",
          props: { outputVoltageV: 5 },
          pins: {
            right: [
              { id: "VOUT", label: "+5V", role: "power_5v" },
              { id: "GND", label: "GND", role: "gnd" },
            ],
          },
        },
        {
          id: "r1",
          name: "R1",
          kind: "resistor",
          value: "220Ω",
          props: { resistanceOhms: 220 },
          pins: {
            left: [{ id: "1", label: "1", role: "other" }],
            right: [{ id: "2", label: "2", role: "other" }],
          },
        },
        {
          id: "led1",
          name: "Red LED",
          kind: "led",
          props: { color: "red", forwardVoltageV: 2.0, maxCurrentMa: 20 },
          pins: {
            left: [{ id: "A", label: "A (+)", role: "other" }],
            right: [{ id: "K", label: "K (-)", role: "other" }],
          },
        },
      ],
      wires: [
        { id: "w1", from: "psu.VOUT", to: "r1.1" },
        { id: "w2", from: "r1.2", to: "led1.A" },
        { id: "w3", from: "led1.K", to: "psu.GND" },
      ],
    });

    const res = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(res.powered).toBe(true);
    expect(res.shortCircuit).toBe(false);
    const led = res.boardStates["led1"]!;
    expect(led.status).toBe("lit");
    expect(led.active).toBe(true);
    // (5.0 - 2.0) / (220 + 15 + ~0.9) ≈ 12.7 mA
    expect(led.currentMa).toBeGreaterThan(10);
    expect(led.currentMa).toBeLessThan(15);
    expect(res.wireStates["w1"]!.energized).toBe(true);
    expect(res.wireStates["w1"]!.direction).toBe(1);
    expect(res.wireStates["w3"]!.direction).toBe(1);
  });

  it("blocks current when a pushbutton is open and conducts when closed", () => {
    const diagram = normalizeWiringSpec({
      title: "Button LED",
      boards: [
        {
          id: "psu",
          name: "5V PSU",
          kind: "psu",
          props: { outputVoltageV: 5 },
          pins: {
            right: [
              { id: "VOUT", label: "+5V", role: "power_5v" },
              { id: "GND", label: "GND", role: "gnd" },
            ],
          },
        },
        {
          id: "btn",
          name: "Button",
          kind: "button",
          pins: {
            left: [{ id: "1", label: "1", role: "other" }],
            right: [{ id: "2", label: "2", role: "other" }],
          },
        },
        {
          id: "r1",
          name: "R1",
          kind: "resistor",
          props: { resistanceOhms: 220 },
          pins: {
            left: [{ id: "1", label: "1", role: "other" }],
            right: [{ id: "2", label: "2", role: "other" }],
          },
        },
        {
          id: "led1",
          name: "LED",
          kind: "led",
          props: { color: "green", forwardVoltageV: 2.2, maxCurrentMa: 20 },
          pins: {
            left: [{ id: "A", label: "A", role: "other" }],
            right: [{ id: "K", label: "K", role: "other" }],
          },
        },
      ],
      wires: [
        { id: "w1", from: "psu.VOUT", to: "btn.1" },
        { id: "w2", from: "btn.2", to: "r1.1" },
        { id: "w3", from: "r1.2", to: "led1.A" },
        { id: "w4", from: "led1.K", to: "psu.GND" },
      ],
    });

    const openRes = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(openRes.boardStates["btn"]!.status).toBe("open");
    expect(openRes.boardStates["led1"]!.status).toBe("idle");
    expect(openRes.wireStates["w1"]!.energized).toBe(false);

    const closedRes = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      switchClosed: { btn: true },
    });
    expect(closedRes.boardStates["btn"]!.status).toBe("closed");
    expect(closedRes.boardStates["led1"]!.status).toBe("lit");
    expect(closedRes.wireStates["w1"]!.energized).toBe(true);
  });

  it("flags an overdriven LED as burnt when wired without a resistor", () => {
    const diagram = normalizeWiringSpec({
      title: "Unprotected LED",
      boards: [
        {
          id: "psu",
          name: "5V PSU",
          kind: "psu",
          props: { outputVoltageV: 5 },
          pins: {
            right: [
              { id: "VOUT", label: "+5V", role: "power_5v" },
              { id: "GND", label: "GND", role: "gnd" },
            ],
          },
        },
        {
          id: "led1",
          name: "Red LED",
          kind: "led",
          props: { color: "red", forwardVoltageV: 2.0, maxCurrentMa: 20 },
          pins: {
            left: [{ id: "A", label: "A", role: "other" }],
            right: [{ id: "K", label: "K", role: "other" }],
          },
        },
      ],
      wires: [
        { from: "psu.VOUT", to: "led1.A" },
        { from: "led1.K", to: "psu.GND" },
      ],
    });

    const res = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(res.boardStates["led1"]!.status).toBe("burnt");
    expect(res.alerts.some((a) => a.severity === "error" && a.boardId === "led1")).toBe(true);
  });

  it("computes accurate voltage divider output on a potentiometer", () => {
    const diagram = normalizeWiringSpec({
      title: "Potentiometer Divider",
      boards: [
        {
          id: "psu",
          name: "5V PSU",
          kind: "psu",
          props: { outputVoltageV: 5 },
          pins: {
            right: [
              { id: "VOUT", label: "+5V", role: "power_5v" },
              { id: "GND", label: "GND", role: "gnd" },
            ],
          },
        },
        {
          id: "pot",
          name: "10k Pot",
          kind: "potentiometer",
          props: { resistanceOhms: 10000 },
          pins: {
            left: [
              { id: "CW", label: "CW", role: "other" },
              { id: "CCW", label: "CCW", role: "other" },
            ],
            right: [{ id: "WIPER", label: "Wiper", role: "other" }],
          },
        },
      ],
      wires: [
        { from: "psu.VOUT", to: "pot.CW" },
        { from: "pot.CCW", to: "psu.GND" },
      ],
    });

    const res25 = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      potPosition: { pot: 0.25 },
    });
    expect(res25.pinVoltages["pot.WIPER"]).toBeCloseTo(1.25, 1);

    const res75 = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      potPosition: { pot: 0.75 },
    });
    expect(res75.pinVoltages["pot.WIPER"]).toBeCloseTo(3.75, 1);
  });

  it("drives an LED when an MCU GPIO pin is toggled HIGH", () => {
    const diagram = normalizeWiringSpec({
      title: "MCU GPIO LED",
      boards: [
        {
          id: "mcu",
          name: "ESP32-S3",
          kind: "mcu",
          template: "espressif/esp32-s3-devkitc-1-n16r8",
        },
        {
          id: "r1",
          name: "R1",
          kind: "resistor",
          props: { resistanceOhms: 220 },
          pins: {
            left: [{ id: "1", label: "1", role: "other" }],
            right: [{ id: "2", label: "2", role: "other" }],
          },
        },
        {
          id: "led1",
          name: "LED",
          kind: "led",
          props: { color: "red", forwardVoltageV: 2.0, maxCurrentMa: 20 },
          pins: {
            left: [{ id: "A", label: "A", role: "other" }],
            right: [{ id: "K", label: "K", role: "other" }],
          },
        },
      ],
      wires: [
        { from: "mcu.GPIO4", to: "r1.1" },
        { from: "r1.2", to: "led1.A" },
        { from: "led1.K", to: "mcu.GND" },
      ],
    });

    const offRes = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(offRes.boardStates["led1"]!.status).toBe("idle");

    const highRes = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      gpioDrive: { "mcu.GPIO4": "high" },
    });
    expect(highRes.boardStates["led1"]!.status).toBe("lit");
    expect(highRes.boardStates["led1"]!.currentMa).toBeGreaterThan(3);
  });

  it("detects a direct power-to-ground short circuit safely without NaN", () => {
    const diagram = normalizeWiringSpec({
      title: "Short Test",
      boards: [
        {
          id: "psu",
          name: "5V PSU",
          kind: "psu",
          props: { outputVoltageV: 5 },
          pins: {
            right: [
              { id: "VOUT", label: "+5V", role: "power_5v" },
              { id: "GND", label: "GND", role: "gnd" },
            ],
          },
        },
      ],
      wires: [{ from: "psu.VOUT", to: "psu.GND" }],
    });

    const res = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(res.shortCircuit).toBe(true);
    expect(Number.isFinite(res.totalCurrentMa)).toBe(true);
    expect(res.totalCurrentMa).toBeGreaterThan(2000);
    expect(res.alerts.some((a) => a.severity === "error")).toBe(true);
  });

  it("rejects invalid self-loop wires connecting a pin to itself", () => {
    expect(() =>
      normalizeWiringSpec({
        title: "Self-Loop",
        boards: [{ id: "r1", name: "R1", kind: "resistor" }],
        wires: [{ from: "r1.A", to: "r1.A" }],
      }),
    ).toThrow(/self-loop/i);
  });

  it("resolves potentiometer CW/WIPER/CCW aliases and matches exact Ohm's law divider math", () => {
    const diagram = normalizeWiringSpec({
      title: "Alias Divider",
      boards: [
        { id: "psu", name: "10V PSU", kind: "psu", props: { outputVoltageV: 10 } },
        { id: "pot", name: "10k Pot", kind: "potentiometer", props: { resistanceOhms: 10000 } },
      ],
      wires: [
        { from: "psu.VOUT", to: "pot.CW" },
        { from: "pot.CCW", to: "psu.GND" },
      ],
    });

    const res = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      potPosition: { pot: 0.3 },
    });
    // 10V * 0.3 = 3.00V, total current = 10V / 10kΩ = 1.0 mA
    expect(res.pinVoltages["pot.OUT"]).toBeCloseTo(3.0, 1);
    expect(res.totalCurrentMa).toBeCloseTo(1.0, 1);
  });

  it("detects capacitor overvoltage and reverse polarity accurately", () => {
    const overvolt = normalizeWiringSpec({
      title: "Cap Overvolt",
      boards: [
        { id: "psu", name: "12V PSU", kind: "psu", props: { outputVoltageV: 12 } },
        {
          id: "c1",
          name: "C1",
          kind: "capacitor",
          props: { capacitanceUf: 100, ratedVoltageV: 10, capType: "electrolytic" },
        },
      ],
      wires: [
        { from: "psu.VOUT", to: "c1.POS" },
        { from: "c1.NEG", to: "psu.GND" },
      ],
    });
    const ovRes = simulateDiagram(overvolt, DEFAULT_SIMULATION_INPUT);
    expect(ovRes.boardStates["c1"]!.status).toBe("overvoltage");

    const reversed = normalizeWiringSpec({
      title: "Cap Reversed",
      boards: [
        { id: "psu", name: "5V PSU", kind: "psu", props: { outputVoltageV: 5 } },
        {
          id: "c1",
          name: "C1",
          kind: "capacitor",
          props: { capacitanceUf: 100, ratedVoltageV: 16, capType: "electrolytic" },
        },
      ],
      wires: [
        { from: "psu.VOUT", to: "c1.NEG" },
        { from: "c1.POS", to: "psu.GND" },
      ],
    });
    const revRes = simulateDiagram(reversed, DEFAULT_SIMULATION_INPUT);
    expect(revRes.boardStates["c1"]!.status).toBe("reversed");
  });
});
