import { beforeAll, describe, expect, it } from "vitest";
import { boardToLibrarySpec, DEFAULT_SIMULATION_INPUT, getBoardDatabaseEntry, normalizeWiringSpec, registerBoardDatabaseEntry, resolveBoardPin, simulateDiagram, measureMultimeter, resolveComponentProps } from "../index.js";
import { getPartCapabilities, getPartSimulation, isPartController } from "../parts/registry.js";
import { board as a4988 } from "../parts/boards/pololu--a4988-carrier-1182.js";
import { board as drv8833 } from "../parts/boards/pololu--drv8833-carrier-2130.js";
import { board as tb6612 } from "../parts/boards/adafruit--tb6612-breakout-2448.js";
import { board as uln2003 } from "../parts/boards/ti--uln2003an-pdip16.js";
import { board as opto } from "../parts/boards/vishay--4n35-dip6.js";
import { board as mosfet } from "../parts/boards/infineon--irlz44npbf-to220.js";
import { board as ldo } from "../parts/boards/ti--lm1117mp-3v3-sot223.js";
import { board as diode } from "../parts/boards/vishay--1n5819-do41.js";

const entries = [a4988, drv8833, tb6612, uln2003, opto, mosfet, ldo, diode];
beforeAll(() => {
  for (const entry of entries) if (!getBoardDatabaseEntry(entry.id)) registerBoardDatabaseEntry(entry);
});
const normalized = (template: string) => normalizeWiringSpec({ title: "Power references", boards: [{ id: "part", template }] });

// Expected tables independently transcribed from Pololu dimensional drawings,
// Adafruit Eagle JP1/JP3/J1 nets and manufacturer package pin-function tables.
const expected = [
  { entry: a4988, left: ["EN", "MS1", "MS2", "MS3", "RST", "SLP", "STEP", "DIR"], right: ["VMOT", "GND_M", "2B", "2A", "1A", "1B", "VDD", "GND"] },
  { entry: drv8833, left: ["GND", "VMM", "BIN1", "BIN2", "AIN2", "AIN1", "SLP", "FLT"], right: ["GND_R", "VIN", "BOUT1", "BOUT2", "AOUT2", "AOUT1", "AISEN", "BISEN"] },
  { entry: tb6612, left: ["VM", "VCC", "GND", "PWMB", "BIN2", "BIN1", "STBY", "AIN1", "AIN2", "PWMA"], right: ["B1", "B2", "GND_R4", "GND_R3", "A2", "A1"], top: ["VM_TERM", "GND_TERM"] },
  { entry: uln2003, left: ["IN1", "IN2", "IN3", "IN4", "IN5", "IN6", "IN7", "GND"], right: ["OUT1", "OUT2", "OUT3", "OUT4", "OUT5", "OUT6", "OUT7", "COM"] },
  { entry: opto, left: ["A", "K", "NC"], right: ["B", "C", "E"] },
  { entry: mosfet, bottom: ["G", "D", "S"] },
  { entry: ldo, bottom: ["GND", "OUT", "IN"], top: ["OUT_TAB"] },
  { entry: diode, left: ["A"], right: ["K"] },
];
describe.each(expected)("$entry.model source pinout", row => {
  it("preserves the complete physical terminal sequence without a clone pinout assumption", () => {
    const board = normalized(row.entry.id).boards[0]!;
    for (const side of ["left", "right", "top", "bottom"] as const) expect(board.pins.filter(p => p.side === side).map(p => p.id), side).toEqual(row[side as keyof typeof row] ?? []);
    expect(new Set(board.pins.map(p => p.id)).size).toBe(board.pins.length);
  });
  it("persists identities, aliases and supply roles without adding firmware or hardware execution", () => {
    const diagram = normalized(row.entry.id), board = diagram.boards[0]!;
    const reopened = normalizeWiringSpec(JSON.parse(JSON.stringify({ title: "Reopened", boards: [{ id: "part", ...boardToLibrarySpec(board) }] })));
    expect(reopened.boards[0]!.pins).toEqual(board.pins);
    expect(isPartController(board)).toBe(false);
    expect(row.entry.firmware).toBeUndefined();
    expect(getPartCapabilities(board).hardwareAdapter).toBeNull();
    expect(row.entry.electrical).toBeUndefined();
  });
});

it("uses reference capability for unmodelled drivers, optocoupler and MOSFET while the LDO has an explicit estimated model", () => {
  for (const entry of entries.filter(entry => entry !== diode && entry !== ldo)) {
    const board = normalized(entry.id).boards[0]!;
    const hasSupplyProfile=[a4988,drv8833,tb6612].includes(entry);
    expect(getPartCapabilities(board).simulation, entry.id).toBe(hasSupplyProfile?"profile-dc":"unsupported");
    if(hasSupplyProfile)expect(board.powerProfile).toMatchObject({kind:"system",evidence:{basis:"estimate"}});
    if(hasSupplyProfile)expect(getPartSimulation(board),entry.id).toBeDefined();
    else expect(getPartSimulation(board),entry.id).toBeUndefined();
    expect(entry.profile.notes.join(" "), entry.id).toContain("Reference only:");
  }
  expect(normalized(ldo.id).boards[0]!.powerProfile).toMatchObject({ kind: "converter", topology: "linear", evidence: { basis: "estimate" } });
  expect(getPartCapabilities(normalized(ldo.id).boards[0]!).simulation).toBe("profile-dc");
});

it("keeps motor and logic supply domains, active-low controls and physical package functions distinct", () => {
  const stepper = normalized(a4988.id).boards[0]!;
  expect(resolveBoardPin(stepper, "VMOT")).toMatchObject({ role: "power_vin", voltage: { min: 8, max: 35 } });
  expect(resolveBoardPin(stepper, "VDD")).toMatchObject({ role: "power_vcc", voltage: { min: 3, max: 5.5 } });
  expect(resolveBoardPin(stepper, "nRESET")?.id).toBe("RST");
  const dual = normalized(drv8833.id).boards[0]!;
  expect(resolveBoardPin(dual, "VIN")?.voltage).toMatchObject({ min: 2.7, max: 10.8 });
  expect(resolveBoardPin(dual, "nFAULT")?.note).toMatch(/open-drain/);
  expect(resolveBoardPin(dual, "AISEN")?.note).toMatch(/ground/);
  const bridge = normalized(tb6612.id).boards[0]!;
  expect(resolveBoardPin(bridge, "VM")?.voltage).toMatchObject({ min: 4.5, max: 13.5 });
  expect(resolveBoardPin(bridge, "VCC")?.voltage).toMatchObject({ min: 2.7, max: 5.5 });
  expect(resolveBoardPin(bridge, "INA1")?.id).toBe("AIN1");
  expect(resolveBoardPin(normalized(uln2003.id).boards[0]!, "COM")?.role).toBe("other");
  const transistor = normalized(mosfet.id).boards[0]!;
  expect(resolveBoardPin(transistor, "TAB")?.id).toBe("D");
  const regulator = normalized(ldo.id).boards[0]!;
  expect(resolveBoardPin(regulator, "OUT_TAB")?.row).toBe("4");
  expect(resolveBoardPin(regulator, "IN")?.row).toBe("3");
});

it("does not invent an electrical connection across the optocoupler isolation barrier", () => {
  const diagram = normalized(opto.id), input = { ...DEFAULT_SIMULATION_INPUT, powered: false }, sim = simulateDiagram(diagram, input);
  for (const a of ["A", "K"]) for (const b of ["B", "C", "E"]) expect(measureMultimeter(diagram, sim, input, `part.${a}`, `part.${b}`).continuity).toBe(false);
  const board = diagram.boards[0]!;
  expect(resolveBoardPin(board, "NC")?.unused).toBe(true);
  expect(resolveBoardPin(board, "LED_CATHODE")?.id).toBe("K");
  expect(board.pins.some(p => p.role === "gnd")).toBe(false);
});

it.each([
  { entry: a4988, input: "VMOT", output: "1A", volts: 12 },
  { entry: drv8833, input: "VIN", output: "AOUT1", volts: 6 },
  { entry: tb6612, input: "VM", output: "A1", volts: 6 },
  { entry: ldo, input: "IN", output: "OUT", volts: 5 },
])("does not fabricate a powered output or mechanical action for $entry.model", ({ entry, input: inputId, output, volts }) => {
  const diagram = normalizeWiringSpec({ title: "Reference transfer absent", boards: [
    { id: "part", template: entry.id }, { id: "source", kind: "psu", props: { outputVoltageV: volts } }, { id: "load", kind: "resistor", props: { resistanceOhms: 1000 } },
  ], wires: [{ from: "source.VCC", to: `part.${inputId}` }, { from: "source.GND", to: "part.GND" }, { from: `part.${output}`, to: "load.A" }, { from: "load.B", to: "source.GND" }] });
  const sim = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
  if (entry === ldo) expect(sim.pinVoltages["load.A"]).toBeCloseTo(3.3, 1);
  else expect(Math.abs(sim.pinVoltages["load.A"] ?? 0)).toBeLessThan(0.01);
  expect(sim.boardStates.part?.detail ?? "").not.toMatch(/RPM|step|clockwise|rotat|regulated/i);
});

it("uses the explicitly bounded 1N5819 DC approximation with correct cathode polarity", () => {
  const board = normalized(diode.id).boards[0]!;
  expect(getPartCapabilities(board).simulation).toBe("model");
  expect(resolveComponentProps(board)).toMatchObject({ forwardVoltageV: 0.6, maxReverseVoltageV: 40, maxCurrentA: 1 });
  expect(resolveBoardPin(board, "CATHODE")?.id).toBe("K");
  expect(diode.profile.notes.join(" ")).toContain("does not reproduce switching transients");
});
