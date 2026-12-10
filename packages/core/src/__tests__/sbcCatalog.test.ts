import { describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, canFlipBoardPins, computeDiagram, computePowerBudget, DEFAULT_SIMULATION_INPUT,
  evaluateProposedWire, extractFirmwarePinMap, generateFirmwarePinMap,
  getBoardDatabaseEntry, getPartCapabilities, isPartController, isPartGpioPin,
  lookupPinProfile, measureMultimeter, normalizeWiringSpec,
  renderDiagramSvg, resolveBoardPin, simulateDiagram,
} from "../index.js";
import { resolvePartPowerSource } from "../parts/power.js";

// Independent physical-position tables, not read from catalog metadata.
// Pi: official standard40-pin header table. Orange: manufacturer wiringOP
// physToGpio tables plus Zero3 v1.2 schematic DIP26. Luckfox: official Plus
// diagram and schematic U3, including NC slots and the1.8V ADC inputs.
const pi = ["3V3", "5V", "GPIO2", "5V", "GPIO3", "GND", "GPIO4", "GPIO14", "GND", "GPIO15", "GPIO17", "GPIO18", "GPIO27", "GND", "GPIO22", "GPIO23", "3V3", "GPIO24", "GPIO10", "GND", "GPIO9", "GPIO25", "GPIO11", "GPIO8", "GND", "GPIO7", "GPIO0", "GPIO1", "GPIO5", "GND", "GPIO6", "GPIO12", "GPIO13", "GND", "GPIO19", "GPIO16", "GPIO26", "GPIO20", "GND", "GPIO21"];
const zero3 = ["3V3", "5V", "PH5", "5V", "PH4", "GND", "PC9", "PH2", "GND", "PH3", "PC6", "PC11", "PC5", "GND", "PC8", "PC15", "3V3", "PC14", "PH7", "GND", "PH8", "PC7", "PH6", "PH9", "GND", "PC10"];
const plus5 = ["3V3", "5V", "GPIO0_C0", "5V", "GPIO0_B7", "GND", "GPIO1_D6", "GPIO1_A1", "GND", "GPIO1_A0", "GPIO1_A4", "GPIO3_A1", "GPIO1_A7", "GND", "GPIO1_B0", "GPIO3_B5", "3V3", "GPIO3_B6", "GPIO1_B2", "GND", "GPIO1_B1", "GPIO1_A2", "GPIO1_B3", "GPIO1_B4", "GND", "GPIO1_B5", "GPIO1_B7", "GPIO1_B6", "GPIO1_D7", "GND", "GPIO3_A0", "GPIO1_A3", "GPIO3_C2", "GND", "GPIO3_A2", "GPIO3_A5", "GPIO3_C1", "GPIO3_A4", "GND", "GPIO3_A3"];
const luckfox = ["GPIO1_B2", "GPIO1_B3", "GND", "GPIO1_C7", "GPIO1_C6", "GPIO1_C5", "GPIO1_C4", "GND", "GPIO1_D2", "GPIO1_D3", "GPIO1_A2", "GPIO1_C0", "GND", "GPIO1_C1", "GPIO1_C2", "GPIO1_C3", "GPIO0_A4", "GND", "GPIO1_D0", "GPIO1_D1", "GPIO3_A6", "GPIO3_A7", "GND", "GPIO3_A5", "GPIO3_A4", "GPIO3_A2", "GPIO3_A3", "GND", "GPIO3_A1", "NC", "GPIO4_C0", "GPIO4_C1", "GND", "NC", "NC", "3V3", "3V3_EN", "GND", "VSYS", "VBUS"];
const targets = [
  { template: "raspberrypi/5", table: pi, signal: "BCM2", slot: 3, dual: false },
  { template: "raspberrypi/zero-2-w", table: pi, signal: "BCM2", slot: 3, dual: false },
  { template: "raspberrypi/zero-w", table: pi, signal: "BCM2", slot: 3, dual: false },
  { template: "raspberrypi/3-model-b-plus", table: pi, signal: "BCM2", slot: 3, dual: false },
  { template: "raspberrypi/4-model-b", table: pi, signal: "BCM2", slot: 3, dual: false },
  { template: "raspberrypi/cm4-cm4io-3v3", table: pi, signal: "BCM2", slot: 3, dual: false },
  { template: "raspberrypi/cm5-cm5io-3v3", table: pi, signal: "BCM2", slot: 3, dual: false },
  { template: "xunlong/orange-pi-zero-3", table: zero3, signal: "PH5", slot: 3, dual: false },
  { template: "xunlong/orange-pi-5-plus", table: plus5, signal: "GPIO0_C0", slot: 3, dual: false },
  { template: "luckfox/pico-plus", table: luckfox, signal: "GPIO1_B2", slot: 1, dual: true },
];
const circuit = (template: string) => normalizeWiringSpec({ title: "SBC header reference", boards: [{ id: "sbc", template }] });

describe("SBC header reference catalog", () => {
  for (const { template, table, signal, slot, dual } of targets) {
    describe(template, () => {
      it("preserves independent physical positions and distinguishes dual-edge numbering from odd/even", () => {
        const board = circuit(template).boards[0]!;
        expect(board.kind).toBe("sbc");
        expect(board.pins).toHaveLength(table.length);
        expect(new Set(board.pins.map(p => p.id)).size).toBe(table.length);
        for (const [i, label] of table.entries()) {
          const pin = board.pins.find(p => p.id === `P1_${i + 1}`)!;
          expect(pin.label, `position${i + 1}`).toBe(label);
          expect(pin.row).toBe(`${template.includes("cm4io") || template.includes("cm5io") ? "J8" : "P1"}.${i + 1}`);
        }
        const left = dual ? Array.from({ length: 20 }, (_, i) => i + 1) : table.map((_, i) => i + 1).filter(n => n % 2);
        const right = dual ? Array.from({ length: 20 }, (_, i) => 40 - i) : table.map((_, i) => i + 1).filter(n => !(n % 2));
        expect(board.pins.filter(p => p.side === "left").map(p => p.id)).toEqual(left.map(n => `P1_${n}`));
        expect(board.pins.filter(p => p.side === "right").map(p => p.id)).toEqual(right.map(n => `P1_${n}`));
        expect(canFlipBoardPins(board)).toBe(false);
        expect(resolveBoardPin(board, signal.toLowerCase())?.id).toBe(`P1_${slot}`);
      });

      it("claims controller identity without MCU firmware, automatic power or GPIO controls", () => {
        const diagram = circuit(template), board = diagram.boards[0]!, entry = getBoardDatabaseEntry(template)!;
        expect(isPartController(board)).toBe(true);
        expect(getPartCapabilities(board)).toMatchObject({ controls: { gpio: false, usbPower: false }, hardwareAdapter: null });
        expect(entry.firmware).toBeUndefined();
        expect(entry.hardware).toBeUndefined();
        expect(entry.electrical).toBeUndefined();
        for (const pin of board.pins) {
          expect(isPartGpioPin(board, pin), pin.id).toBe(false);
          const source=resolvePartPowerSource(board,pin.id);
          const stage=board.powerProfile?.kind==="system"?board.powerProfile.converters.find(stage=>stage.output.pinId===pin.id):undefined;
          if(stage)expect(source,pin.id).toMatchObject({pinId:pin.id,voltageV:stage.output.voltageV});
          else expect(source,pin.id).toBeNull();
        }
        expect(board.powerProfile?.kind).toBe("system");
        const profile=board.powerProfile;
        if(profile?.kind!=="system")throw new Error("Missing explicit header supply scope");
        const own=profile.modes.find(mode=>mode.id===profile.selectedMode)!.loads[0]!;
        if(own.model.type==="unknown")expect(computePowerBudget(diagram).unknownLoads).toEqual([{boardId:"sbc",boardName:board.name}]);
        else expect(own.model.type).toBe("constant-current");
      });

      it("never exports fabricated Arduino, MicroPython or CircuitPython SBC constants", () => {
        const diagram = normalizeWiringSpec({ title: "Linux wiring", boards: [{ id: "sbc", template }, { id: "r", kind: "resistor" }], wires: [{ from: `sbc.${signal}`, to: "r.A" }] });
        expect(extractFirmwarePinMap(diagram)).toEqual([]);
        for (const language of ["arduino", "micropython", "circuitpython"] as const) expect(generateFirmwarePinMap(diagram, language).entries).toEqual([]);
      });

      it("ignores injected GPIO drives and does not boot or energize a connected load", () => {
        const ground = table.indexOf("GND") + 1;
        const diagram = normalizeWiringSpec({ title: "No SBC GPIO source", boards: [{ id: "sbc", template }, { id: "r", kind: "resistor" }], wires: [
          { from: `sbc.P1_${slot}`, to: "r.A" }, { from: `sbc.P1_${ground}`, to: "r.B" },
        ] });
        const sim = simulateDiagram(diagram, { ...DEFAULT_SIMULATION_INPUT, gpioDrive: { [`sbc.P1_${slot}`]: "high" }, mcuUsbPower: { sbc: true } });
        expect(Math.abs(sim.pinVoltages["r.A"] ?? 0)).toBeLessThan(0.01);
        expect(sim.boardStates.sbc?.active).toBe(false);
        expect(sim.boardStates.sbc?.detail).toMatch(/unpowered|passive|reference|no .*power/i);
      });

      it("joins only documented repeated rail/ground positions and keeps signals isolated", () => {
        const diagram = circuit(template), input = { ...DEFAULT_SIMULATION_INPUT, powered: false }, sim = simulateDiagram(diagram, input);
        const connected = (a: number, b: number) => measureMultimeter(diagram, sim, input, `sbc.P1_${a}`, `sbc.P1_${b}`).continuity;
        for (const label of ["GND", "3V3", "5V"]) {
          const positions = table.flatMap((value, i) => value === label ? [i + 1] : []);
          for (const position of positions.slice(1)) expect(connected(positions[0]!, position), label).toBe(true);
        }
        const power = table.indexOf("3V3") + 1, ground = table.indexOf("GND") + 1;
        expect(connected(power, ground)).toBe(false);
        expect(connected(slot, ground)).toBe(false);
        expect(connected(slot, power)).toBe(false);
      });

      it("preserves physical identities, aliases and explicit limitations through save/reload and SVG layout", () => {
        const diagram = circuit(template), board = diagram.boards[0]!;
        const reopened = normalizeWiringSpec(JSON.parse(JSON.stringify({ title: "Reopened SBC", boards: [{ id: "sbc", ...boardToLibrarySpec(board) }] })));
        expect(reopened.boards[0]!.pins).toEqual(board.pins);
        expect(resolveBoardPin(reopened.boards[0]!, signal)?.id).toBe(`P1_${slot}`);
        for (const theme of ["light", "dark"] as const) expect(renderDiagramSvg(computeDiagram(diagram), { theme })).not.toMatch(/NaN|Infinity/);
      });
    });
  }

  it("distinguishes Raspberry Pi BCM aliases from Orange Pi Rockchip names and HAT EEPROM slots", () => {
    const piBoard = circuit("raspberrypi/5").boards[0]!, orange = circuit("xunlong/orange-pi-5-plus").boards[0]!;
    expect(resolveBoardPin(piBoard, "BCM14")?.id).toBe("P1_8");
    expect(resolveBoardPin(orange, "GPIO1_A1")?.id).toBe("P1_8");
    expect(resolveBoardPin(orange, "BCM14")).toBeUndefined();
    for (const id of ["P1_27", "P1_28"]) expect(lookupPinProfile(piBoard, resolveBoardPin(piBoard, id)!)?.gpioOutput).toBe(false);
  });

  it("retains Orange Pi Zero3 reset straps, pull-ups and PMU interrupt sharing", () => {
    const board = circuit("xunlong/orange-pi-zero-3").boards[0]!;
    expect(board.pins.filter(p => lookupPinProfile(board, p)?.strapping).map(p => p.id).sort()).toEqual(["P1_11", "P1_13"]);
    for (const n of [3, 5, 16, 18]) expect(resolveBoardPin(board, `P1_${n}`)?.note).toMatch(/2k.*pull-up/);
    expect(resolveBoardPin(board, "P1_7")?.note).toMatch(/PMU_IRQ/);
    expect(lookupPinProfile(board, resolveBoardPin(board, "P1_7")!)?.gpioOutput).toBe(false);
  });

  it("preserves Luckfox NC, enable, ADC and storage restrictions without borrowing Pico MCU behavior", () => {
    const diagram = circuit("luckfox/pico-plus"), board = diagram.boards[0]!;
    expect(board.pins.filter(p => p.unused).map(p => p.id).sort()).toEqual(["P1_30", "P1_34", "P1_35"]);
    expect(resolveBoardPin(board, "3V3_EN")?.id).toBe("P1_37");
    expect(resolveBoardPin(board, "3V3_EN")?.unused).toBe(false);
    for (const n of [31, 32]) {
      const pin = resolveBoardPin(board, `P1_${n}`)!;
      expect(pin.voltage?.max).toBe(1.8);
      expect(evaluateProposedWire(diagram, "sbc.P1_36", pin.ref).status).not.toBe("ok");
    }
    expect(resolveBoardPin(board, "ADC0")?.note).toMatch(/recovery|100ohm/i);
    for (const n of [21, 22, 24, 25, 26, 27, 29]) expect(resolveBoardPin(board, `P1_${n}`)?.note).toMatch(/SDMMC/);
    expect(resolveBoardPin(board, "GP0")).toBeUndefined();
  });
});
