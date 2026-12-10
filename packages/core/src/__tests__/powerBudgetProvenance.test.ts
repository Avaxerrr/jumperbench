import { beforeAll, describe, expect, it } from "vitest";
import { computePowerBudget, normalizeWiringSpec, registerBoardDatabaseEntry, runSafetyChecks } from "../index.js";
import { board as uno } from "../parts/boards/arduino--uno-r3.js";

beforeAll(() => {
  // These synthetic extension fixtures exercise legacy metadata fallback. Do not
  // accidentally inherit the stock UNO's independently authored system profile.
  const legacyUno = { ...uno, powerSupport: undefined, spec: { ...uno.spec, powerProfile: null } };
  registerBoardDatabaseEntry({ ...legacyUno, id: "power-test/legacy-controller", electrical: { ...uno.electrical, ratingBasis: "documented" } });
  registerBoardDatabaseEntry({ ...legacyUno, id: "power-test/unknown-controller", electrical: undefined });
  registerBoardDatabaseEntry({ ...legacyUno, id: "power-test/estimated-controller", electrical: {
    typicalMa: 40, peakMa: 100, railOutputMaxMa: { "3v3": 10 }, ratingBasis: "estimate", hasUsbPower: true,
  } });
  registerBoardDatabaseEntry({ ...legacyUno, id: "power-test/documented-controller", electrical: {
    typicalMa: 40, peakMa: 100, railOutputMaxMa: { "3v3": 10 }, ratingBasis: "documented", hasUsbPower: true,
  } });
});

describe("power budget provenance", () => {
  it("identifies unknown controller draw without inventing zero consumption", () => {
    const diagram = normalizeWiringSpec({ title: "Unspecified board", boards: [
      { id: "controller", template: "power-test/unknown-controller", name: "Unrated controller" },
    ], wires: [] });
    const budget = computePowerBudget(diagram);
    expect(budget.totalTypicalMa).toBe(0);
    expect(budget.totalPeakMa).toBe(0);
    expect(budget.unknownLoads).toEqual([{ boardId: "controller", boardName: "Unrated controller" }]);
  });

  it("retains a supplied rail when its only load has unspecified current", () => {
    const diagram = normalizeWiringSpec({ title: "Unknown downstream draw", boards: [
      { id: "source", template: "power-test/legacy-controller" },
      { id: "controller", template: "power-test/unknown-controller", name: "Unrated controller" },
    ], wires: [{ from: "source.3V3", to: "controller.VIN" }, { from: "source.GND", to: "controller.GND" }] });
    const budget = computePowerBudget(diagram);
    const rail = budget.rails.find(item => item.sourceBoardId === "source" && item.railId === "3v3");
    expect(rail).toMatchObject({ loadPeakMa: 0, limitMa: 50, limitBasis: "documented",
      unknownLoads: [{ boardId: "controller", boardName: "Unrated controller" }] });
    expect(budget.totalTypicalMa).toBe(45);
  });

  it("labels fallback MCU capacities as estimates and keeps unrated generic loads unknown", () => {
    const diagram = normalizeWiringSpec({ title: "Assumed capacity", boards: [
      { id: "controller", template: "power-test/unknown-controller" }, { id: "servo", kind: "servo" },
    ], wires: [{ from: "controller.3V3", to: "servo.VCC" }] });
    const budget = computePowerBudget(diagram);
    expect(budget.rails[0]).toMatchObject({ limitMa: 300, limitBasis: "estimate", overloadedPeak: false });
    expect(budget.unknownLoads!.map(item => item.boardId)).toContain("servo");
    expect(budget.rails[0]!.loads).toEqual([]);
    expect(budget.accounting!.complete).toBe(false);
  });

  it.each(["estimated", "documented"] as const)("preserves %s source provenance and appropriate overload severity", basis => {
    const diagram = normalizeWiringSpec({ title: "Source provenance", boards: [
      { id: "source", template: `power-test/${basis}-controller` },
      { id: "load", template: "sitronix/st7789-tft-13" },
    ], wires: [{ from: "source.3V3", to: "load.VCC" }, { from: "source.GND", to: "load.GND" }] });
    const budget = computePowerBudget(diagram);
    const expected = basis === "estimated" ? "estimate" : "documented";
    expect(budget.rails.find(rail => rail.railId === "3v3")!.limitBasis).toBe(expected);
    // No 5 V capacity was declared: USB fallback remains an estimate even on a documented board.
    expect(budget.activeSources[0]).toMatchObject({ kind: "usb", maxMa: 500, limitBasis: "estimate" });
    const issue = runSafetyChecks(diagram).find(item => item.ruleId === "power-budget-limit");
    expect(issue?.severity).toBe(basis === "estimated" ? "warning" : "error");
    expect(issue?.message).toContain(basis === "estimated" ? "not a verified hardware rating" : "documented limit of 10 mA");
    expect(issue?.message).not.toContain("rated for");
  });
});
