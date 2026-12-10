import { describe, expect, it } from "vitest";
import { computePowerBudget, DEFAULT_SIMULATION_INPUT, getPartCapabilities, normalizeWiringSpec, registerBoardDatabaseEntry, runSafetyChecks, simulateDiagram } from "../index.js";
import { board as bme } from "../parts/boards/bosch--bme280-breakout.js";

describe("independent protocol and current metadata", () => {
  it("checks an address without inventing a load, supply model or NaN current", () => {
    registerBoardDatabaseEntry({ ...bme, id: "metadata/address-only", spec: { ...bme.spec, powerProfile: null }, electrical: { defaultI2cAddress: "0x76" } });
    const diagram = normalizeWiringSpec({ title: "Address-only metadata", boards: [
      { id: "m", template: "arduino/uno-r3" },
      { id: "a", template: "metadata/address-only" }, { id: "b", template: "metadata/address-only" },
    ], wires: ["a", "b"].flatMap(id => [
      { from: "m.3V3", to: `${id}.VCC` }, { from: "m.GND", to: `${id}.GND` },
      { from: "m.SDA", to: `${id}.SDA` }, { from: "m.SCL", to: `${id}.SCL` },
    ]) });
    expect(getPartCapabilities(diagram.boards[1]!).simulation).toBe("unsupported");
    const budget = computePowerBudget(diagram);
    // The controller now explicitly retains its uncharacterized input auxiliary
    // draw; address-only peripherals still acquire no fabricated current.
    expect(budget.unknownLoads?.map(b => b.boardId)).toEqual(["m", "a", "b"]);
    expect(budget.totalTypicalMa).toBe(45);
    expect(runSafetyChecks(diagram).some(i => i.ruleId === "i2c-address-conflict")).toBe(true);
    const sim = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(Number.isFinite(sim.totalCurrentMa)).toBe(true);
    expect(Object.values(sim.pinVoltages).every(v => v === null || Number.isFinite(v))).toBe(true);
  });
});
