import { describe, expect, it } from "vitest";
import { DEFAULT_SIMULATION_INPUT, computeDiagram, measureMultimeter, normalizeWiringSpec, runSafetyChecks, simulateDiagram } from "@jumperbench/core";
import { GREENHOUSE_POSITIONS, GREENHOUSE_SPEC } from "../greenhouse.js";

describe("greenhouse website project", () => {
  const diagram = normalizeWiringSpec(GREENHOUSE_SPEC);
  const powered = { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true };

  it("uses stock components with valid wiring, safe power domains and a complete layout", () => {
    expect(GREENHOUSE_SPEC.boards.every(board => board.catalogId)).toBe(true);
    expect(runSafetyChecks(diagram).filter(issue => issue.severity !== "info")).toEqual([]);
    const computed = computeDiagram(diagram, { boardPositionOverrides: GREENHOUSE_POSITIONS });
    expect(computed.boards).toHaveLength(GREENHOUSE_SPEC.boards.length);
    expect(Object.keys(GREENHOUSE_POSITIONS).sort()).toEqual(diagram.boards.map(board => board.id).sort());
    const result = simulateDiagram(diagram, powered);
    expect(result.shortCircuit).toBe(false);
    expect(result.alerts.filter(alert => alert.severity === "error")).toEqual([]);
    expect(result.pinVoltages["climate.VCC"]).toBeCloseTo(3.3, 1);
    expect(result.pinVoltages["vent.VCC"]).toBeCloseTo(5, 1);
  });

  it("shifts the servo command to 5V and inverts the GPIO waveform", () => {
    const low = simulateDiagram(diagram, { ...powered, gpioDrive: { "esp32.GPIO25": "low" } });
    const high = simulateDiagram(diagram, { ...powered, gpioDrive: { "esp32.GPIO25": "high" } });
    expect(low.pinVoltages["vent.SIG"]).toBeGreaterThan(4.8);
    expect(high.pinVoltages["vent.SIG"]).toBeLessThan(0.2);
    expect(high.pinVoltages["esp32.GPIO25"]).toBeLessThan(3.4);
  });

  it("lets visitors exercise the status indicators and the transistor-switched alarm", () => {
    const off = simulateDiagram(diagram, { ...powered, gpioDrive: { "esp32.GPIO26": "low", "esp32.GPIO27": "low", "esp32.GPIO33": "low" } });
    expect(off.boardStates.ready?.active).toBe(false);
    expect(off.boardStates.alarm?.active).toBe(false);
    expect(off.boardStates.buzzer?.active).toBe(false);
    const on = simulateDiagram(diagram, { ...powered, gpioDrive: { "esp32.GPIO26": "high", "esp32.GPIO27": "high", "esp32.GPIO33": "high" } });
    expect(on.boardStates.ready?.status).toBe("lit");
    expect(on.boardStates.alarm?.status).toBe("lit");
    expect(on.boardStates.buzzer?.active).toBe(true);
    expect(on.alerts.filter(alert => alert.severity === "error")).toEqual([]);
  });

  it("provides a measurable setpoint and a defined acknowledge-button input", () => {
    const low = simulateDiagram(diagram, { ...powered, potPosition: { threshold: 0.2 } });
    const high = simulateDiagram(diagram, { ...powered, potPosition: { threshold: 0.8 } });
    const lowReading = measureMultimeter(diagram, low, powered, "threshold.OUT", "esp32.GND");
    const highReading = measureMultimeter(diagram, high, powered, "threshold.OUT", "esp32.GND");
    expect(lowReading.voltageV).toBeCloseTo(0.66, 1);
    expect(highReading.voltageV).toBeCloseTo(2.64, 1);
    expect(high.pinVoltages["esp32.GPIO32"]).toBeGreaterThan(3);
    const pressed = simulateDiagram(diagram, { ...powered, switchClosed: { ack: true } });
    expect(pressed.pinVoltages["esp32.GPIO32"]).toBeLessThan(0.1);
  });
});
