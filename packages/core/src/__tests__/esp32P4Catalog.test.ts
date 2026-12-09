import { describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, canFlipBoardPins, computeDiagram, computePowerBudget,
  DEFAULT_SIMULATION_INPUT, evaluateProposedWire, extractFirmwarePinMap,
  generateFirmwarePinMap, getBoardConnectors, getBoardDatabaseEntry, layoutBoards,
  lookupPinProfile, measureMultimeter, normalizeWiringSpec, renderBoardSilhouetteMarkup,
  renderDiagramSvg, resolveBoardPin, runSafetyChecks, simulateDiagram,
} from "../index.js";
import { getPartCapabilities, isPartGpioPin } from "../parts/registry.js";

const template = "espressif/esp32-p4x-function-ev-board-sch-v1-7";
// Independent transcription of current P4X J1, cross-checked with the official
// reference ZIP's SCH_ESP32-P4X_FUNCTION_EV_BOARD_V1.7_20260203.pdf, sheet 3.
// This is ONE 2x20 connector: odd/even positions are displayed as two logical
// columns, not two physical edge headers. Stock resistors isolate positions
// 22/23/40; positions 27/28 are NC. Legacy P4 v1.4 differs at 27/28.
const odd = ["3V3", "GPIO7", "GPIO8", "GPIO23", "GND_J1_9", "GPIO21", "GPIO20", "GPIO6", "3V3_J1_17", "GPIO3", "GPIO2", "NC_J1_23", "GND_J1_25", "NC_J1_27", "GPIO33", "GPIO26", "GPIO48", "GPIO53", "GPIO47", "GND_J1_39"];
const even = ["5V", "5V_J1_4", "GND_J1_6", "GPIO37", "GPIO38", "GPIO22", "GND_J1_14", "GPIO5", "GPIO4", "GND_J1_20", "NC_J1_22", "GPIO36", "GPIO32", "NC_J1_28", "GND_J1_30", "GPIO54", "GND_J1_34", "GPIO46", "GPIO27", "NC_J1_40"];
const variableBank = ["GPIO46", "GPIO47", "GPIO48"];
const nc = ["NC_J1_22", "NC_J1_23", "NC_J1_27", "NC_J1_28", "NC_J1_40"];
const usb = ["USB", "USB_FS", "USB_HS"];

function normalized() {
  return normalizeWiringSpec({ title: "P4X carrier", boards: [{ id: "p4", template }] });
}

describe("current ESP32-P4X Function EV board assembly", () => {
  it("preserves all 40 physical J1 positions in explicit odd/even logical columns", () => {
    const board = normalized().boards[0]!;
    expect(board.pins.filter(p => p.side === "left").map(p => p.id)).toEqual(odd);
    expect(board.pins.filter(p => p.side === "right").map(p => p.id)).toEqual(even);
    expect(board.pins.filter(p => p.role === "usb_power").map(p => p.id)).toEqual(usb);
    expect(board.pins).toHaveLength(43);
    expect(new Set(board.pins.map(p => p.id)).size).toBe(43);
    expect(board.pins.filter(p => p.role === "gnd")).toHaveLength(8);
    expect(board.pins.filter(p => /^GPIO\d+$/.test(p.id))).toHaveLength(23);
    expect(canFlipBoardPins(board)).toBe(false);
    for (const [column, parity] of [[odd, 1], [even, 2]] as const) {
      column.forEach((id, i) => expect(board.pins.find(p => p.id === id)!.row, id).toBe(`J1.${i * 2 + parity}`));
    }
  });

  it("keeps stock crystal / SD-power routing isolated without inventing GPIO aliases", () => {
    const board = normalized().boards[0]!;
    for (const id of nc) {
      const pin = board.pins.find(p => p.id === id)!;
      expect(pin.unused, id).toBe(true);
      expect(pin.role, id).toBe("other");
      expect(pin.aliases.some(a => /^(?:GPIO|IO)?\d+$/.test(a)), id).toBe(false);
      expect(isPartGpioPin(board, pin), id).toBe(false);
      expect(lookupPinProfile(board, pin)?.gpioOutput, id).toBe(false);
    }
    for (const unavailable of ["GPIO0", "GPIO1", "GPIO24", "GPIO25", "GPIO45", "0", "1", "45"]) {
      expect(resolveBoardPin(board, unavailable), unavailable).toBeUndefined();
    }
  });

  it("resolves numeric silk, GPIO and UART aliases to the same canonical physical terminal", () => {
    const board = normalized().boards[0]!;
    for (const pin of board.pins.filter(p => /^GPIO\d+$/.test(p.id))) {
      const number = pin.id.replace("GPIO", "");
      expect(resolveBoardPin(board, number)?.id, number).toBe(pin.id);
      expect(resolveBoardPin(board, `io${number}`)?.id, number).toBe(pin.id);
    }
    expect(resolveBoardPin(board, "tx")?.id).toBe("GPIO37");
    expect(resolveBoardPin(board, "rx")?.id).toBe("GPIO38");
  });

  it("distinguishes the three exposed boot straps from hidden chip boot pins", () => {
    const board = normalized().boards[0]!;
    expect(board.pins.filter(p => lookupPinProfile(board, p)?.strapping).map(p => p.id).sort()).toEqual(["GPIO36", "GPIO37", "GPIO38"]);
    expect(resolveBoardPin(board, "GPIO34")).toBeUndefined();
    expect(resolveBoardPin(board, "GPIO35")).toBeUndefined();
    expect(lookupPinProfile(board, board.pins.find(p => p.id === "GPIO46")!)?.inputOnly).not.toBe(true);
  });

  it("exposes only real J1 ADC channels and retains fixed onboard peripheral sharing notes", () => {
    const board = normalized().boards[0]!;
    const adc = board.pins.filter(p => lookupPinProfile(board, p)?.tags.some(t => t.category === "adc")).map(p => p.id).sort();
    expect(adc).toEqual(["GPIO20", "GPIO21", "GPIO22", "GPIO23", "GPIO53", "GPIO54"]);
    for (const id of ["GPIO6", "GPIO7", "GPIO8", "GPIO26", "GPIO27", "GPIO53", "GPIO54"]) {
      const pin = board.pins.find(p => p.id === id)!;
      expect(`${pin.note ?? ""} ${lookupPinProfile(board, pin)?.note ?? ""}`, id).toMatch(/C6|I2C|audio|codec|camera|DSI|CSI|LCD|USB|amplifier|PA[_ ]?CTRL|wake/i);
    }
  });

  it("treats firmware-controlled GPIO46–48 as connected pins with a conservative 1.8V ceiling", () => {
    const d = normalizeWiringSpec({ title: "P4X voltage banks", boards: [
      { id: "p4", template }, { id: "low", kind: "battery", voltage: "1.8V", props: { nominalVoltageV: 1.8 } },
    ] });
    const board = d.boardMap.get("p4")!;
    for (const id of variableBank) {
      const pin = board.pins.find(p => p.id === id)!;
      expect(pin.unused, id).toBe(false);
      expect(pin.voltage?.max, id).toBe(1.8);
      expect(lookupPinProfile(board, pin)?.maxVoltage, id).toBe("1.8V");
      expect(lookupPinProfile(board, pin)?.inputOnly, id).not.toBe(true);
      expect(isPartGpioPin(board, pin), id).toBe(false);
      expect(evaluateProposedWire(d, "p4.3V3", `p4.${id}`).status, id).toBe("block");
      expect(evaluateProposedWire(d, "low.POS", `p4.${id}`).status, id).not.toBe("block");
    }
  });

  it("warns about a 3.3V signal entering the restricted bank before and after wiring", () => {
    const d = normalized();
    for (const [from, to] of [["GPIO3", "GPIO46"], ["GPIO46", "GPIO3"]]) {
      expect(evaluateProposedWire(d, `p4.${from}`, `p4.${to}`)).toMatchObject({ status: "warn", ruleId: "overvoltage-mismatch" });
    }
    const wired = normalizeWiringSpec({ title: "P4X incompatible signal banks", boards: [{ id: "p4", template }], wires: [{ from: "p4.GPIO3", to: "p4.GPIO46" }] });
    expect(runSafetyChecks(wired).filter(issue => issue.ruleId === "overvoltage-mismatch")).toContainEqual(expect.objectContaining({ severity: "warning" }));

    expect(evaluateProposedWire(d, "p4.GPIO46", "p4.GPIO47").ruleId).not.toBe("overvoltage-mismatch");
    const equal = normalizeWiringSpec({ title: "P4X equal signal banks", boards: [{ id: "p4", template }], wires: [{ from: "p4.GPIO46", to: "p4.GPIO47" }] });
    expect(runSafetyChecks(equal).filter(issue => issue.ruleId === "overvoltage-mismatch")).toEqual([]);
  });

  it("exports numeric constants for ordinary J1 signals without exporting decorative interfaces", () => {
    for (const [alias, number] of [["3", "3"], ["TX", "37"], ["RX", "38"], ["GPIO26", "26"]]) {
      const d = normalizeWiringSpec({ title: "P4X pin constants", boards: [{ id: "p4", template }, { id: "r", kind: "resistor" }], wires: [{ from: `p4.${alias}`, to: "r.A" }] });
      for (const language of ["arduino", "micropython", "circuitpython"] as const) {
        const entries = generateFirmwarePinMap(d, language).entries;
        expect(entries).toHaveLength(1);
        expect(entries[0]!.pinCode).toBe(number);
        expect(entries[0]!.circuitPyPin).toBe(`board.IO${number}`);
      }
    }
    const board = normalized().boards[0]!;
    expect(board.pins.some(p => /^(?:CSI|DSI|MIPI|AUDIO|SPEAKER|ETHERNET|RJ45|SD_CARD)/i.test(p.id))).toBe(false);
  });

  it("excludes NC and unverified voltage-domain signals from firmware output assignments", () => {
    for (const id of [...nc, ...variableBank]) {
      const d = normalizeWiringSpec({ title: "Unavailable output", boards: [{ id: "p4", template }, { id: "r", kind: "resistor" }], wires: [{ from: `p4.${id}`, to: "r.A" }] });
      expect(extractFirmwarePinMap(d), id).toEqual([]);
    }
  });

  it("ignores injected output drives on NC and variable-domain terminals", () => {
    for (const id of [...nc, ...variableBank, "GPIO3"]) {
      const d = normalizeWiringSpec({ title: "P4X forced output", boards: [{ id: "p4", template }, { id: "r", kind: "resistor", props: { resistanceOhms: 1000 } }], wires: [
        { from: `p4.${id}`, to: "r.A" }, { from: "r.B", to: "p4.GND_J1_9" },
      ] });
      const sim = simulateDiagram(d, { ...DEFAULT_SIMULATION_INPUT, gpioDrive: { [`p4.${id}`]: "high" } });
      const volts = Math.abs(sim.pinVoltages["r.A"] ?? 0);
      if (id === "GPIO3") expect(volts).toBeGreaterThan(3);
      else expect(volts, id).toBeLessThan(0.01);
    }
  });

  it("keeps repeated J1 supply / ground positions connected without bridging different rails or NC", () => {
    const d = normalized(), input = { ...DEFAULT_SIMULATION_INPUT, powered: false }, sim = simulateDiagram(d, input);
    const connected = (a: string, b: string) => measureMultimeter(d, sim, input, `p4.${a}`, `p4.${b}`).continuity;
    expect(connected("3V3", "3V3_J1_17")).toBe(true);
    expect(connected("5V", "5V_J1_4")).toBe(true);
    for (const pin of d.boards[0]!.pins.filter(p => p.role === "gnd")) expect(connected("GND_J1_9", pin.id)).toBe(true);
    expect(connected("3V3", "5V")).toBe(false);
    expect(connected("3V3", "GND_J1_9")).toBe(false);
    for (const id of nc) expect(connected(id, "GND_J1_9"), id).toBe(false);
  });

  it.each(usb)("aligns %s socket geometry and supports explicit USB power with the board switch assumed ON", portId => {
    for (const size of [undefined, { sizeMode: "custom" as const, width: 620, height: 960 }]) {
      const d = normalizeWiringSpec({ title: "P4X physical USB", boards: [
        { id: "p4", template, ...size },
        { id: "s", kind: "psu", props: { outputVoltageV: 5 }, pins: { top: [{ id: "USB", role: "usb_power", voltage: "5V" }] } },
      ], wires: [{ from: "s.USB", to: `p4.${portId}` }] });
      const layout = layoutBoards(d, undefined, { p4: { x: 243, y: 157 } });
      const board = layout.boards.find(b => b.board.id === "p4")!;
      const connectors = getBoardConnectors(board);
      expect(connectors.map(c => c.pinId)).toEqual(usb);
      expect(new Set(connectors.map(c => `${c.x},${c.y}`)).size).toBe(3);
      for (const connector of connectors) {
        expect(connector.type).toBe("usb-c");
        const pin = board.pins.find(p => p.pin.id === connector.pinId)!;
        expect([pin.x, pin.y]).toEqual([connector.x, connector.y]);
        expect(pin.pin.side).toBe("bottom");
        expect(pin.stubY).toBeGreaterThan(pin.y);
      }
      for (const theme of ["light", "dark"] as const) {
        expect(renderBoardSilhouetteMarkup(board, theme).match(/class="jb-board-connector"/g)).toHaveLength(3);
        expect(renderDiagramSvg(computeDiagram(d), { theme })).not.toMatch(/NaN|Infinity/);
      }
      expect(simulateDiagram(d, { ...DEFAULT_SIMULATION_INPUT, requireExplicitPowerSource: true }).boardStates.p4?.active).toBe(true);
    }
  });

  it("preserves J1 position identities, voltage restrictions and alias-created wires through save/reload", () => {
    const d = normalizeWiringSpec({ title: "P4X saved circuit", boards: [{ id: "p4", template }, { id: "r", kind: "resistor" }], wires: [{ from: "p4.tx", to: "r.A" }] });
    const saved = { title: "Reopened P4X", boards: d.boards.map(b => ({ id: b.id, ...boardToLibrarySpec(b) })), wires: [{ from: "p4.GPIO37", to: "r.A" }] };
    const reopened = normalizeWiringSpec(JSON.parse(JSON.stringify(saved)));
    expect(reopened.boards[0]!.pins).toEqual(d.boards[0]!.pins);
    expect(reopened.wires[0]!.fromRef).toBe("p4.GPIO37");
    expect(extractFirmwarePinMap(reopened)).toEqual(extractFirmwarePinMap(d));
  });

  it("keeps whole-board draw and rail ratings unspecified and claims no installed hardware runtime", () => {
    const d = normalized(), board = d.boards[0]!, entry = getBoardDatabaseEntry(template)!;
    expect(entry.electrical).toBeUndefined();
    expect(entry.hardware).toBeUndefined();
    expect(getPartCapabilities(board).hardwareAdapter).toBeNull();
    expect(computePowerBudget(d).unknownLoads).toEqual([{ boardId: "p4", boardName: board.name }]);
    expect(entry.profile.revision).toMatch(/1\.7/);
    expect(entry.profile.memory).toMatch(/16\s*MB.*32\s*MB/i);
  });
});
