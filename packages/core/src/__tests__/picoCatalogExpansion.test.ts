import { beforeAll, describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, canFlipBoardPins, computePowerBudget, DEFAULT_SIMULATION_INPUT,
  extractFirmwarePinMap, generateFirmwarePinMap, getBoardDatabaseEntry, lookupPinProfile,
  measureMultimeter, normalizeWiringSpec, registerBoardDatabaseEntry, resolveBoardPin, simulateDiagram,
} from "../index.js";
import { isPartGpioPin } from "../parts/registry.js";
import { board as picoW } from "../parts/boards/raspberrypi--pico-w.js";
import { board as pico2 } from "../parts/boards/raspberrypi--pico-2.js";
import { board as pico2W } from "../parts/boards/raspberrypi--pico-2-w.js";

const entries = [picoW, pico2, pico2W];
// Independent transcription of each official Figure 2, component side / USB up.
// Right-hand physical numbering descends 40→21; SWD is not part of the forty.
const left = ["GP0", "GP1", "GND_3", "GP2", "GP3", "GP4", "GP5", "GND_8", "GP6", "GP7", "GP8", "GP9", "GND_13", "GP10", "GP11", "GP12", "GP13", "GND_18", "GP14", "GP15"];
const right = ["VBUS", "VSYS", "GND", "3V3_EN", "3V3", "ADC_VREF", "GP28", "AGND", "GP27", "GP26", "RUN", "GP22", "GND_28", "GP21", "GP20", "GP19", "GP18", "GND_23", "GP17", "GP16"];
const special = ["3V3_EN", "RUN", "ADC_VREF", "SWCLK", "SWDIO"];
beforeAll(() => {
  for (const entry of entries) if (!getBoardDatabaseEntry(entry.id)) registerBoardDatabaseEntry(entry);
});
const normalized = (template: string) => normalizeWiringSpec({ title: "Pico family", boards: [{ id: "p", template }] });

describe.each(entries)("$model catalog", entry => {
  it("preserves forty physical header positions, three SWD pads and Micro-USB", () => {
    const board = normalized(entry.id).boards[0]!;
    expect(board.pins.filter(p => p.side === "left").map(p => p.id)).toEqual(left);
    expect(board.pins.filter(p => p.side === "right").map(p => p.id)).toEqual(right);
    expect(board.pins.filter(p => p.side === "bottom").map(p => p.id)).toEqual(["SWCLK", "GND_DBG", "SWDIO"]);
    expect(board.pins.filter(p => p.side === "top").map(p => p.id)).toEqual(["USB"]);
    expect(board.pins).toHaveLength(44);
    left.forEach((id, i) => expect(resolveBoardPin(board, id)?.row).toBe(String(i + 1)));
    right.forEach((id, i) => expect(resolveBoardPin(board, id)?.row).toBe(String(40 - i)));
    expect(canFlipBoardPins(board)).toBe(false);
    expect(board.pins.filter(p => p.role === "gnd")).toHaveLength(9);
  });

  it("keeps supply roles and 1.8–5.5V VSYS distinct from 3.3V signal pins", () => {
    const board = normalized(entry.id).boards[0]!;
    expect(resolveBoardPin(board, "VBUS")).toMatchObject({ role: "power_5v", voltage: { min: 5, max: 5 } });
    expect(resolveBoardPin(board, "VSYS")).toMatchObject({ role: "power_vin", voltage: { min: 1.8, max: 5.5 } });
    expect(resolveBoardPin(board, "3V3_EN")).toMatchObject({ role: "other", voltage: { min: 1.8, max: 5.5 } });
    expect(resolveBoardPin(board, "3V3")).toMatchObject({ role: "power_3v3", voltage: { min: 3.3, max: 3.3 } });
    expect(resolveBoardPin(board, "USB")?.role).toBe("usb_power");
    expect(resolveBoardPin(board, "ADC_VREF")?.role).toBe("analog");
    expect(board.pins.filter(p => lookupPinProfile(board, p)?.tags.some(t => t.category === "adc")).map(p => p.id)).toEqual(["GP28", "GP27", "GP26"]);
  });

  it("exposes only 26 real user GPIOs and excludes reset, enable, reference and SWD from outputs", () => {
    const board = normalized(entry.id).boards[0]!;
    expect(board.pins.filter(p => isPartGpioPin(board, p)).map(p => p.id).sort()).toEqual([...Array.from({ length: 23 }, (_, n) => `GP${n}`), "GP26", "GP27", "GP28"].sort());
    for (const id of special) {
      const pin = resolveBoardPin(board, id)!;
      expect(lookupPinProfile(board, pin)?.gpioOutput, id).toBe(false);
      expect(isPartGpioPin(board, pin), id).toBe(false);
      const diagram = normalizeWiringSpec({ title: "Special terminal", boards: [{ id: "p", template: entry.id }, { id: "r", kind: "resistor" }], wires: [{ from: `p.${id}`, to: "r.A" }, { from: "r.B", to: "p.GND" }] });
      expect(extractFirmwarePinMap(diagram), id).toEqual([]);
      const sim = simulateDiagram(diagram, { ...DEFAULT_SIMULATION_INPUT, gpioDrive: { [`p.${id}`]: "high" } });
      expect(Math.abs(sim.pinVoltages["r.A"] ?? 0), id).toBeLessThan(0.01);
    }
    for (const unavailable of ["GP23", "GP24", "GP25", "GP29", "GPIO29", "ADC3", "WL_GPIO0", "BOOTSEL"]) expect(resolveBoardPin(board, unavailable), unavailable).toBeUndefined();
    for (const pin of board.pins.filter(p => /^GP\d+$/.test(p.id))) expect(lookupPinProfile(board, pin)?.inputOnly, pin.id).not.toBe(true);
  });

  it("maps GP aliases to correct language constants and preserves them through save/reload", () => {
    const diagram = normalizeWiringSpec({ title: "Saved Pico", boards: [{ id: "p", template: entry.id }, { id: "r", kind: "resistor" }], wires: [{ from: "p.A0", to: "r.A" }] });
    expect(diagram.wires[0]!.fromRef).toBe("p.GP26");
    for (const language of ["arduino", "micropython", "circuitpython"] as const) {
      const pins = generateFirmwarePinMap(diagram, language).entries;
      expect(pins).toHaveLength(1);
      expect(pins[0]).toMatchObject({ pinCode: "26", circuitPyPin: "board.GP26" });
    }
    const saved = { title: "Saved Pico", boards: diagram.boards.map(board => ({ id: board.id, ...boardToLibrarySpec(board) })), wires: [{ from: "p.GP26", to: "r.A" }] };
    const reopened = normalizeWiringSpec(JSON.parse(JSON.stringify(saved)));
    expect(reopened.boards[0]!.pins).toEqual(diagram.boards[0]!.pins);
    expect(extractFirmwarePinMap(reopened)).toEqual(extractFirmwarePinMap(diagram));
  });

  it("shares grounds without equating USB VBUS, VSYS or the 3.3V rail", () => {
    const diagram = normalized(entry.id), input = { ...DEFAULT_SIMULATION_INPUT, powered: false }, sim = simulateDiagram(diagram, input);
    for (const pin of diagram.boards[0]!.pins.filter(p => p.role === "gnd")) expect(measureMultimeter(diagram, sim, input, "p.GND", pin.ref).continuity).toBe(true);
    expect(measureMultimeter(diagram, sim, input, "p.VBUS", "p.VSYS").continuity).toBe(false);
    expect(measureMultimeter(diagram, sim, input, "p.VBUS", "p.3V3").continuity).toBe(false);
  });

  it("leaves board power ratings and physical hardware execution unspecified", () => {
    const diagram = normalized(entry.id);
    expect(entry.electrical).toBeUndefined();
    expect(entry.hardware).toBeUndefined();
    const profile=diagram.boards[0]!.powerProfile;
    expect(profile).toMatchObject({kind:"system",evidence:{basis:"estimate",source:entry.datasheetUrl}});
    if(profile?.kind!=="system")throw new Error("Missing explicit assembly scope");
    const selected=profile.modes.find(mode=>mode.id===profile.selectedMode)!;
    if(selected.loads.some(load=>load.model.type==="unknown"))expect(computePowerBudget(diagram).unknownLoads?.map(load=>load.boardId)).toEqual(["p"]);
    else{
      expect(selected).toMatchObject({id:"usb-hello-serial-typical",loads:[{pinId:"VSYS",model:{type:"constant-current",typicalMa:12.427,peakMa:12.427}}]});
      expect(profile.evidence?.conditions).toContain("not maximum ratings");
    }
    const unknown=structuredClone(profile);unknown.selectedMode="uncharacterized-workload";
    const uncharacterized=normalizeWiringSpec({title:"Firmware demand unknown",boards:[{id:"p",template:entry.id,powerProfile:unknown}]});
    expect(computePowerBudget(uncharacterized).unknownLoads?.map(load=>load.boardId)).toEqual(["p"]);
    expect(entry.definition?.power?.usb).toBe(true);
  });
});

it("distinguishes RP2040 wireless and RP2350 memory / internal radio wiring without changing legacy Pico identity", () => {
  expect(picoW.profile.memory).toMatch(/2 MB.*264 KB/);
  for (const entry of [pico2, pico2W]) {
    expect(entry.profile.memory).toMatch(/4 MB.*520 KB/);
    expect(entry.profile.notes.join(" ")).toMatch(/PCN32.*A4.*A3/);
  }
  for (const entry of [picoW, pico2W]) expect(entry.profile.notes.join(" ")).toMatch(/GP25 is not the user LED/);
  expect(pico2.profile.notes.join(" ")).toContain("GP25 drives the onboard LED");
  expect(getBoardDatabaseEntry("raspberrypi/pico")?.sku).toBe("SC0915");
});
