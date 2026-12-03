import { describe, expect, it } from "vitest";
import { normalizeWiringSpec } from "../schema.js";
import { DEFAULT_SIMULATION_INPUT, measureMultimeter, simulateDiagram } from "../simulate.js";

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

  it("models series and parallel resistors according to exact Ohm's law", () => {
    // Series: 5V across 1kΩ + 1kΩ => midpoint = 2.50V, current = 2.5 mA
    const series = normalizeWiringSpec({
      title: "Series Resistors",
      boards: [
        { id: "psu", name: "5V PSU", kind: "psu", props: { outputVoltageV: 5 } },
        { id: "r1", name: "R1", kind: "resistor", props: { resistanceOhms: 1000 } },
        { id: "r2", name: "R2", kind: "resistor", props: { resistanceOhms: 1000 } },
      ],
      wires: [
        { from: "psu.VOUT", to: "r1.A" },
        { from: "r1.B", to: "r2.A" },
        { from: "r2.B", to: "psu.GND" },
      ],
    });
    const sRes = simulateDiagram(series, DEFAULT_SIMULATION_INPUT);
    expect(sRes.pinVoltages["r1.B"]).toBeCloseTo(2.5, 1);
    expect(sRes.totalCurrentMa).toBeCloseTo(2.5, 1);

    // Parallel: 5V across two 1kΩ resistors => Req = 500Ω, total current = 10.0 mA (5 mA each)
    const parallel = normalizeWiringSpec({
      title: "Parallel Resistors",
      boards: [
        { id: "psu", name: "5V PSU", kind: "psu", props: { outputVoltageV: 5 } },
        { id: "r1", name: "R1", kind: "resistor", props: { resistanceOhms: 1000 } },
        { id: "r2", name: "R2", kind: "resistor", props: { resistanceOhms: 1000 } },
      ],
      wires: [
        { from: "psu.VOUT", to: "r1.A" },
        { from: "r1.B", to: "psu.GND" },
        { from: "psu.VOUT", to: "r2.A" },
        { from: "r2.B", to: "psu.GND" },
      ],
    });
    const pRes = simulateDiagram(parallel, DEFAULT_SIMULATION_INPUT);
    expect(pRes.boardStates["r1"]!.currentMa).toBeCloseTo(5.0, 1);
    expect(pRes.boardStates["r2"]!.currentMa).toBeCloseTo(5.0, 1);
    expect(pRes.totalCurrentMa).toBeCloseTo(10.0, 0);
  });

  it("models diode forward voltage drop and reverse-bias blocking", () => {
    const fwd = normalizeWiringSpec({
      title: "Forward Diode",
      boards: [
        { id: "psu", name: "5V PSU", kind: "psu", props: { outputVoltageV: 5 } },
        { id: "d1", name: "1N4007", kind: "diode", props: { forwardVoltageV: 0.7 } },
        { id: "r1", name: "R1", kind: "resistor", props: { resistanceOhms: 1000 } },
      ],
      wires: [
        { from: "psu.VOUT", to: "d1.A" },
        { from: "d1.K", to: "r1.A" },
        { from: "r1.B", to: "psu.GND" },
      ],
    });
    const fwdRes = simulateDiagram(fwd, DEFAULT_SIMULATION_INPUT);
    // (5.0 - 0.7) / 1005 ≈ 4.28 mA, cathode ≈ 4.28V
    expect(fwdRes.pinVoltages["d1.K"]).toBeCloseTo(4.28, 1);
    expect(fwdRes.boardStates["r1"]!.currentMa).toBeCloseTo(4.3, 0);

    const rev = normalizeWiringSpec({
      title: "Reverse Diode",
      boards: [
        { id: "psu", name: "5V PSU", kind: "psu", props: { outputVoltageV: 5 } },
        { id: "d1", name: "1N4007", kind: "diode", props: { forwardVoltageV: 0.7 } },
        { id: "r1", name: "R1", kind: "resistor", props: { resistanceOhms: 1000 } },
      ],
      wires: [
        { from: "psu.VOUT", to: "d1.K" },
        { from: "d1.A", to: "r1.A" },
        { from: "r1.B", to: "psu.GND" },
      ],
    });
    const revRes = simulateDiagram(rev, DEFAULT_SIMULATION_INPUT);
    expect(revRes.boardStates["r1"]!.currentMa).toBeLessThan(0.1);
  });

  it("switches a low-side N-MOSFET load based on Vgs threshold", () => {
    const diagram = normalizeWiringSpec({
      title: "MOSFET Switch",
      boards: [
        { id: "mcu", name: "ESP32-S3", kind: "mcu", template: "espressif/esp32-s3-devkitc-1-n16r8" },
        { id: "q1", name: "IRLZ44N", kind: "mosfet", props: { vgsThresholdV: 2.0, rdsOnOhms: 0.5 } },
        { id: "r1", name: "R1", kind: "resistor", props: { resistanceOhms: 220 } },
        { id: "led1", name: "Load LED", kind: "led", props: { color: "red", forwardVoltageV: 2.0, maxCurrentMa: 20 } },
      ],
      wires: [
        { from: "mcu.5V", to: "r1.A" },
        { from: "r1.B", to: "led1.A" },
        { from: "led1.K", to: "q1.D" },
        { from: "q1.S", to: "mcu.GND" },
        { from: "mcu.GPIO4", to: "q1.G" },
      ],
    });

    // Gate LOW (0V < 2.0V Vth) => MOSFET OFF, LED OFF
    const offRes = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      gpioDrive: { "mcu.GPIO4": "low" },
    });
    expect(offRes.boardStates["q1"]!.active).toBe(false);
    expect(offRes.boardStates["led1"]!.status).toBe("idle");

    // Gate HIGH (3.3V >= 2.0V Vth) => MOSFET ON, LED LIT (~12.7 mA)
    const onRes = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      gpioDrive: { "mcu.GPIO4": "high" },
    });
    expect(onRes.boardStates["q1"]!.active).toBe(true);
    expect(onRes.boardStates["led1"]!.status).toBe("lit");
    expect(onRes.boardStates["led1"]!.currentMa).toBeGreaterThan(10);
  });

  it("switches an NPN transistor low-side load when base is driven HIGH", () => {
    const diagram = normalizeWiringSpec({
      title: "NPN BJT Switch",
      boards: [
        { id: "mcu", name: "ESP32-S3", kind: "mcu", template: "espressif/esp32-s3-devkitc-1-n16r8" },
        { id: "rb", name: "R_base", kind: "resistor", props: { resistanceOhms: 1000 } },
        { id: "q1", name: "2N2222", kind: "transistor" },
        { id: "rl", name: "R_led", kind: "resistor", props: { resistanceOhms: 220 } },
        { id: "led1", name: "LED", kind: "led", props: { color: "green", forwardVoltageV: 2.2, maxCurrentMa: 20 } },
      ],
      wires: [
        { from: "mcu.GPIO5", to: "rb.A" },
        { from: "rb.B", to: "q1.B" },
        { from: "mcu.5V", to: "rl.A" },
        { from: "rl.B", to: "led1.A" },
        { from: "led1.K", to: "q1.C" },
        { from: "q1.E", to: "mcu.GND" },
      ],
    });

    const offRes = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      gpioDrive: { "mcu.GPIO5": "low" },
    });
    expect(offRes.boardStates["led1"]!.status).toBe("idle");

    const onRes = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      gpioDrive: { "mcu.GPIO5": "high" },
    });
    expect(onRes.boardStates["led1"]!.status).toBe("lit");
    expect(onRes.boardStates["led1"]!.currentMa).toBeGreaterThan(9);
  });

  it("detects a reversed LED and keeps it dark", () => {
    const diagram = normalizeWiringSpec({
      title: "Reversed LED",
      boards: [
        { id: "psu", name: "5V PSU", kind: "psu", props: { outputVoltageV: 5 } },
        { id: "r1", name: "R1", kind: "resistor", props: { resistanceOhms: 220 } },
        { id: "led1", name: "LED", kind: "led", props: { color: "red", forwardVoltageV: 2.0 } },
      ],
      wires: [
        { from: "psu.VOUT", to: "r1.A" },
        { from: "r1.B", to: "led1.K" },
        { from: "led1.A", to: "psu.GND" },
      ],
    });

    const res = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(res.boardStates["led1"]!.status).toBe("reversed");
    expect(res.boardStates["led1"]!.active).toBe(false);
    expect(res.boardStates["led1"]!.currentMa).toBe(0);
  });

  it("stacks two 9V batteries in series to 18.00V via true floating MNA and reads +18.00 V on multimeter", () => {
    const diagram = normalizeWiringSpec({
      title: "18V Series Batteries",
      boards: [
        { id: "b1", name: "9V Bat 1", kind: "battery", props: { nominalVoltageV: 9 } },
        { id: "b2", name: "9V Bat 2", kind: "battery", props: { nominalVoltageV: 9 } },
        { id: "r1", name: "Load", kind: "resistor", props: { resistanceOhms: 1000 } },
      ],
      wires: [
        { from: "b1.POS", to: "b2.NEG" },
        { from: "b2.POS", to: "r1.A" },
        { from: "r1.B", to: "b1.NEG" },
      ],
    });

    const sim = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(sim.shortCircuit).toBe(false);
    const reading = measureMultimeter(diagram, sim, DEFAULT_SIMULATION_INPUT, "b2.POS", "b1.NEG");
    expect(reading.isolated).toBe(false);
    expect(reading.voltageV).toBeCloseTo(18.0, 0);
    // 18V across 1kΩ ≈ 18 mA
    expect(sim.boardStates["r1"]!.currentMa).toBeCloseTo(18.0, 0);
  });

  it("enforces real missing-common-ground isolation (0 mA without return wire)", () => {
    const diagram = normalizeWiringSpec({
      title: "Missing Ground Loop",
      boards: [
        { id: "psu", name: "5V PSU", kind: "psu", props: { outputVoltageV: 5 } },
        { id: "mcu", name: "ESP32-S3", template: "espressif/esp32-s3-devkitc-1-n16r8" },
        { id: "r1", name: "R1", kind: "resistor", props: { resistanceOhms: 220 } },
        { id: "led1", name: "LED", kind: "led", props: { color: "red", forwardVoltageV: 2.0 } },
      ],
      wires: [
        // PSU +5V -> R1 -> LED -> MCU.GND, with NO wire from MCU.GND back to PSU.GND!
        { from: "psu.VOUT", to: "r1.A" },
        { from: "r1.B", to: "led1.A" },
        { from: "led1.K", to: "mcu.GND" },
      ],
    });

    const sim = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(sim.boardStates["led1"]!.status).toBe("idle");
    expect(sim.boardStates["led1"]!.currentMa).toBe(0);
  });

  it("models a 3.3V voltage regulator stepping down a 9V battery to drive an LED", () => {
    const diagram = normalizeWiringSpec({
      title: "9V -> 3.3V Regulator -> LED",
      boards: [
        { id: "bat", name: "9V Bat", kind: "battery", props: { nominalVoltageV: 9 } },
        { id: "reg", name: "AMS1117 3.3V", kind: "regulator", props: { outputVoltageV: 3.3 } },
        { id: "r1", name: "R1", kind: "resistor", props: { resistanceOhms: 220 } },
        { id: "led1", name: "Red LED", kind: "led", props: { color: "red", forwardVoltageV: 2.0 } },
      ],
      wires: [
        { from: "bat.POS", to: "reg.IN" },
        { from: "bat.NEG", to: "reg.GND" },
        { from: "reg.OUT", to: "r1.A" },
        { from: "r1.B", to: "led1.A" },
        { from: "led1.K", to: "reg.GND" },
      ],
    });

    const sim = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(sim.boardStates["reg"]!.active).toBe(true);
    const vReg = measureMultimeter(diagram, sim, DEFAULT_SIMULATION_INPUT, "reg.OUT", "reg.GND");
    expect(vReg.voltageV).toBeCloseTo(3.3, 1);
    expect(sim.boardStates["led1"]!.status).toBe("lit");
    // (3.3 - 2.0) / 235 ≈ 5.5 mA
    expect(sim.boardStates["led1"]!.currentMa).toBeGreaterThan(4);
    expect(sim.boardStates["led1"]!.currentMa).toBeLessThan(7);
  });

  it("converges cleanly with two Red LEDs wired in series", () => {
    const diagram = normalizeWiringSpec({
      title: "Two Series LEDs",
      boards: [
        { id: "bat", name: "9V Bat", kind: "battery", props: { nominalVoltageV: 9 } },
        { id: "r1", name: "R1", kind: "resistor", props: { resistanceOhms: 220 } },
        { id: "led1", name: "LED 1", kind: "led", props: { color: "red", forwardVoltageV: 2.0, maxCurrentMa: 25 } },
        { id: "led2", name: "LED 2", kind: "led", props: { color: "red", forwardVoltageV: 2.0, maxCurrentMa: 25 } },
      ],
      wires: [
        { from: "bat.POS", to: "r1.A" },
        { from: "r1.B", to: "led1.A" },
        { from: "led1.K", to: "led2.A" },
        { from: "led2.K", to: "bat.NEG" },
      ],
    });

    const sim = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(sim.boardStates["led1"]!.status).toBe("lit");
    expect(sim.boardStates["led2"]!.status).toBe("lit");
    // (9.0 - 4.0) / (220 + 15 + 15) ≈ 20 mA
    expect(sim.boardStates["led1"]!.currentMa).toBeGreaterThan(16);
    expect(sim.boardStates["led2"]!.currentMa).toBeGreaterThan(16);
  });

  it("energizes a 1-Ch 5V Relay to switch COM->NO and light an isolated 12V LED load", () => {
    const diagram = normalizeWiringSpec({
      title: "Isolated Relay Load",
      boards: [
        { id: "mcu", template: "espressif/esp32-s3-devkitc-1-n16r8" },
        { id: "relay", template: "songle/relay-1ch-5v" },
        { id: "bat12", name: "12V Bat", kind: "battery", props: { nominalVoltageV: 12 } },
        { id: "r_load", name: "R_load", kind: "resistor", props: { resistanceOhms: 680 } },
        { id: "lamp", name: "12V Lamp LED", kind: "led", props: { color: "green", forwardVoltageV: 2.2, maxCurrentMa: 25 } },
      ],
      wires: [
        { from: "mcu.5V", to: "relay.VCC" },
        { from: "mcu.GND", to: "relay.GND" },
        { from: "mcu.GPIO13", to: "relay.IN" },
        // Galvanically isolated 12V load side through COM -> NO
        { from: "bat12.POS", to: "relay.COM" },
        { from: "relay.NO", to: "r_load.A" },
        { from: "r_load.B", to: "lamp.A" },
        { from: "lamp.K", to: "bat12.NEG" },
      ],
    });

    const idleSim = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(idleSim.boardStates["relay"]!.active).toBe(false);
    expect(idleSim.boardStates["lamp"]!.status).toBe("idle");

    const onSim = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      gpioDrive: { "mcu.GPIO13": "high" },
    });
    expect(onSim.boardStates["relay"]!.active).toBe(true);
    expect(onSim.boardStates["relay"]!.detail).toContain("NO");
    expect(onSim.boardStates["lamp"]!.status).toBe("lit");
    expect(onSim.boardStates["lamp"]!.currentMa).toBeGreaterThan(10);
  });

  it("drives L298N motor outputs forward and reverse based on IN1/IN2 logic", () => {
    const diagram = normalizeWiringSpec({
      title: "L298N H-Bridge",
      boards: [
        { id: "mcu", template: "espressif/esp32-s3-devkitc-1-n16r8" },
        { id: "psu12", name: "12V PSU", kind: "psu", props: { outputVoltageV: 12 } },
        { id: "drv", template: "st/l298n-motor-driver" },
      ],
      wires: [
        { from: "psu12.VOUT", to: "drv.12V" },
        { from: "psu12.GND", to: "drv.GND" },
        { from: "mcu.GND", to: "drv.GND" },
        { from: "mcu.GPIO11", to: "drv.IN1" },
        { from: "mcu.GPIO12", to: "drv.IN2" },
      ],
    });

    const fwd = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      gpioDrive: { "mcu.GPIO11": "high", "mcu.GPIO12": "low" },
    });
    expect(fwd.boardStates["drv"]!.detail).toContain("M1 FWD");
    const vFwd = measureMultimeter(diagram, fwd, DEFAULT_SIMULATION_INPUT, "drv.OUT1", "drv.OUT2");
    expect(vFwd.voltageV).toBeGreaterThan(9);

    const rev = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      gpioDrive: { "mcu.GPIO11": "low", "mcu.GPIO12": "high" },
    });
    expect(rev.boardStates["drv"]!.detail).toContain("M1 REV");
    const vRev = measureMultimeter(diagram, rev, DEFAULT_SIMULATION_INPUT, "drv.OUT1", "drv.OUT2");
    expect(vRev.voltageV).toBeLessThan(-9);
  });

  it("reports Power-OFF multimeter continuity beep across wires and open across open switches", () => {
    const diagram = normalizeWiringSpec({
      title: "Continuity Check",
      boards: [
        { id: "btn", name: "Button", kind: "button" },
      ],
      wires: [],
    });

    const offInput = { ...DEFAULT_SIMULATION_INPUT, powered: false, switchClosed: { btn: false } };
    const offSim = simulateDiagram(diagram, offInput);
    const openBeep = measureMultimeter(diagram, offSim, offInput, "btn.A", "btn.B");
    expect(openBeep.mode).toBe("continuity");
    expect(openBeep.continuity).toBe(false);

    const closedInput = { ...DEFAULT_SIMULATION_INPUT, powered: false, switchClosed: { btn: true } };
    const closedSim = simulateDiagram(diagram, closedInput);
    const closedBeep = measureMultimeter(diagram, closedSim, closedInput, "btn.A", "btn.B");
    expect(closedBeep.continuity).toBe(true);
    expect(closedBeep.label).toContain("BEEP");
  });
});
