import { describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, canFlipBoardPins, computeDiagram, DEFAULT_SIMULATION_INPUT,
  evaluateProposedWire, extractFirmwarePinMap, getBoardDatabaseEntry,
  getPartCapabilities, isPartGpioPin, measureMultimeter, normalizeWiringSpec,
  renderDiagramSvg, resolveBoardPin, simulateDiagram,
} from "../index.js";
import { resolvePartPowerSource } from "../parts/power.js";

// Independent tables: Radxa current40-pin hardware table (26NC); NanoPi NEO
// v1.4 primary24-pin table; Luckfox official Max/Ultra diagrams and schematic
// header netlists; BeagleBone Black RevC reference manual P8/P9 connector tables.
const radxa = ["3V3", "5V", "GPIO1_A0", "5V", "GPIO1_A1", "GND", "GPIO3_C4", "GPIO0_D1", "GND", "GPIO0_D0", "GPIO3_A1", "GPIO3_A3", "GPIO3_A2", "GND", "GPIO3_B0", "GPIO3_B1", "3V3", "GPIO3_B2", "GPIO4_C3", "GND", "GPIO4_C5", "GPIO3_C1", "GPIO4_C2", "GPIO4_C6", "GND", "NC", "GPIO4_B2", "GPIO4_B3", "GPIO3_B3", "GND", "GPIO3_B4", "GPIO3_C2", "GPIO3_C3", "GND", "GPIO3_A4", "GPIO3_A7", "GPIO1_A4", "GPIO3_A6", "GND", "GPIO3_A5"];
const nano = ["3V3", "5V", "I2C0_SDA", "5V", "I2C0_SCL", "GND", "GPIOG11", "GPIOG6", "GND", "GPIOG7", "GPIOA0", "GPIOA6", "GPIOA2", "GND", "GPIOA3", "GPIOG8", "3V3", "GPIOG9", "GPIOC0", "GND", "GPIOC1", "GPIOA1", "GPIOC2", "GPIOC3"];
const max = ["GPIO1_B2", "GPIO1_B3", "GND", "GPIO1_C7", "GPIO1_C6", "GPIO1_C5", "GPIO1_C4", "GND", "GPIO1_D2", "GPIO1_D3", "GPIO2_B1", "GPIO1_C0", "GND", "GPIO1_C1", "GPIO1_C2", "GPIO1_C3", "GPIO2_B0", "GND", "GPIO1_D0", "GPIO1_D1", "GPIO2_A4", "GPIO2_A5", "GND", "GPIO2_A0", "GPIO2_A1", "GPIO2_A2", "GPIO2_A3", "GND", "GPIO2_A6", "RESET", "GPIO4_C0", "GPIO4_C1", "GND", "GPIO2_A7", "NC", "3V3", "3V3_EN", "GND", "VSYS", "VBUS"];
const ultra1 = ["3V3", "5V", "GPIO1_A0", "5V", "GPIO1_A1", "GND", "GPIO1_B0", "GPIO1_B2", "GND", "GPIO1_B3", "GPIO1_B1", "GPIO1_C6", "GPIO1_D0", "GND", "GPIO1_D1", "GPIO2_A7", "3V3", "GPIO2_A6", "GPIO1_C2", "GND", "GPIO1_C3", "GPIO1_D3", "GPIO1_C1", "GPIO1_C0", "GND", "GPIO1_D2"];
const ultra2 = ["5V", "1V8", "GND", "GND", "3V3", "GPIO4_C0", "GND", "GPIO4_C1", "GPIO1_C4", "GND", "GPIO1_C5", "MICBIAS", "GPIO2_A1", "MIC1P", "GPIO2_A0", "MIC1N", "GPIO2_A5", "GND", "GPIO2_A4", "GPIO1_C7", "GPIO2_A2", "GPIO2_B0", "GPIO2_A3", "GPIO2_B1", "GND", "GND"];
const p8 = ["GND", "GND", "GPIO1_6", "GPIO1_7", "GPIO1_2", "GPIO1_3", "TIMER4", "TIMER7", "TIMER5", "TIMER6", "GPIO1_13", "GPIO1_12", "EHRPWM2B", "GPIO0_26", "GPIO1_15", "GPIO1_14", "GPIO0_27", "GPIO2_1", "EHRPWM2A", "GPIO1_31", "GPIO1_30", "GPIO1_5", "GPIO1_4", "GPIO1_1", "GPIO1_0", "GPIO1_29", "GPIO2_22", "GPIO2_24", "GPIO2_23", "GPIO2_25", "UART5_CTSN", "UART5_RTSN", "UART4_RTSN", "UART3_RTSN", "UART4_CTSN", "UART3_CTSN", "UART5_TXD", "UART5_RXD", "GPIO2_12", "GPIO2_13", "GPIO2_10", "GPIO2_11", "GPIO2_8", "GPIO2_9", "GPIO2_6", "GPIO2_7"];
const p9 = ["GND", "GND", "DC_3.3V", "DC_3.3V", "VDD_5V", "VDD_5V", "SYS_5V", "SYS_5V", "PWR_BUT", "SYS_RESETn", "UART4_RXD", "GPIO1_28", "UART4_TXD", "EHRPWM1A", "GPIO1_16", "EHRPWM1B", "I2C1_SCL", "I2C1_SDA", "I2C2_SCL", "I2C2_SDA", "UART2_TXD", "UART2_RXD", "GPIO1_17", "UART1_TXD", "GPIO3_21", "UART1_RXD", "GPIO3_19", "SPI1_CS0", "SPI1_D0", "SPI1_D1", "SPI1_SCLK", "VADC", "AIN4", "AGND", "AIN6", "AIN5", "AIN2", "AIN3", "AIN0", "AIN1", "CLKOUT2", "GPIO0_7", "GND", "GND", "GND", "GND"];
const targets = [
  { template: "radxa/zero-3w-v1-12", headers: { P1: radxa }, signal: "GPIO1_A0", ground: "P1_6", dual: false },
  { template: "friendlyelec/nanopi-neo-v1-4", headers: { P1: nano }, signal: "GPIOG11", ground: "P1_6", dual: false },
  { template: "luckfox/pico-max-rv1106g3", headers: { P1: max }, signal: "GPIO1_B2", ground: "P1_3", dual: true },
  { template: "luckfox/pico-ultra-w-rv1106g3", headers: { P1: ultra1, P2: ultra2 }, signal: "GPIO1_A0", ground: "P1_6", dual: false },
  { template: "beagleboard/beaglebone-black-rev-c", headers: { P8: p8, P9: p9 }, signal: "GPIO1_13", ground: "P8_1", dual: false },
];
const circuit = (template: string) => normalizeWiringSpec({ title: "Additional SBC reference", boards: [{ id: "s", template }] });

describe("additional SBC and carrier header references", () => {
  for (const { template, headers, signal, ground, dual } of targets) {
    describe(template, () => {
      it("preserves every independently transcribed header position, grouping and alias", () => {
        const board = circuit(template).boards[0]!, groups = Object.entries(headers).filter((entry): entry is [string, string[]] => Array.isArray(entry[1]));
        const total = groups.reduce((sum, [, table]) => sum + table.length, 0);
        expect(board.pins).toHaveLength(total);
        expect(new Set(board.pins.map(p => p.id)).size).toBe(total);
        for (const [header, table] of groups) for (const [i, label] of table.entries()) {
          expect(resolveBoardPin(board, `${header}_${i + 1}`)).toMatchObject({ label, row: `${header}.${i + 1}` });
        }
        for (const side of ["left", "right"] as const) {
          const expected = groups.flatMap(([header, table]) => dual
            ? (side === "left" ? Array.from({ length: 20 }, (_, i) => i + 1) : Array.from({ length: 20 }, (_, i) => 40 - i)).map(i => `${header}_${i}`)
            : table.flatMap((_, i) => (i + 1) % 2 === (side === "left" ? 1 : 0) ? [`${header}_${i + 1}`] : []));
          expect(board.pins.filter(pin => pin.side === side).map(pin => pin.id)).toEqual(expected);
        }
        expect(resolveBoardPin(board, signal.toLowerCase())).toBeDefined();
        expect(canFlipBoardPins(board)).toBe(false);
      });

      it("does not export MCU constants or claim a hardware/power source", () => {
        const diagram = normalizeWiringSpec({ title: "SBC constant exclusion", boards: [{ id: "s", template }, { id: "r", kind: "resistor" }], wires: [{ from: `s.${signal}`, to: "r.A" }] });
        const board = diagram.boards[0]!, entry = getBoardDatabaseEntry(template)!;
        expect(board.kind).toBe("sbc");
        expect(extractFirmwarePinMap(diagram)).toEqual([]);
        expect(getPartCapabilities(board)).toMatchObject({ controls: { gpio: false, usbPower: false }, hardwareAdapter: null });
        expect(entry.electrical).toBeUndefined();
        expect(entry.firmware).toBeUndefined();
        for (const pin of board.pins) {
          expect(isPartGpioPin(board, pin), pin.id).toBe(false);
          const source=resolvePartPowerSource(board,pin.id);
          const stage=board.powerProfile?.kind==="system"?board.powerProfile.converters.find(stage=>stage.output.pinId===pin.id):undefined;
          if(stage)expect(source,pin.id).toMatchObject({pinId:pin.id,voltageV:stage.output.voltageV});
          else expect(source,pin.id).toBeNull();
        }
      });

      it("ignores forced GPIO and USB-power input state instead of energizing external loads", () => {
        const diagram = normalizeWiringSpec({ title: "Passive-only SBC", boards: [{ id: "s", template }, { id: "r", kind: "resistor" }], wires: [{ from: `s.${signal}`, to: "r.A" }, { from: `s.${ground}`, to: "r.B" }] });
        const pin = resolveBoardPin(diagram.boards[0]!, signal)!;
        const sim = simulateDiagram(diagram, { ...DEFAULT_SIMULATION_INPUT, gpioDrive: { [pin.ref]: "high" }, mcuUsbPower: { s: true } });
        expect(Math.abs(sim.pinVoltages["r.A"] ?? 0)).toBeLessThan(0.01);
        expect(sim.boardStates.s?.active).toBe(false);
        expect(sim.boardStates.s?.detail).toMatch(/unpowered|passive|reference|no .*power/i);
      });

      it("preserves exact terminal/alias metadata through save and renders finite geometry", () => {
        const diagram = circuit(template), board = diagram.boards[0]!;
        const reopened = normalizeWiringSpec(JSON.parse(JSON.stringify({ title: "Reopened SBC", boards: [{ id: "s", ...boardToLibrarySpec(board) }] })));
        expect(reopened.boards[0]!.pins).toEqual(board.pins);
        expect(resolveBoardPin(reopened.boards[0]!, signal)?.id).toBe(resolveBoardPin(board, signal)?.id);
        for (const theme of ["light", "dark"] as const) expect(renderDiagramSvg(computeDiagram(diagram), { theme })).not.toMatch(/NaN|Infinity/);
      });
    });
  }

  it("keeps Radxa's stock NC and GPIO/USB resistor-link distinction", () => {
    const board = circuit("radxa/zero-3w-v1-12").boards[0]!;
    expect(resolveBoardPin(board, "P1_26")).toMatchObject({ unused: true, role: "other" });
    expect(resolveBoardPin(board, "GPIO4_B2")?.id).toBe("P1_27");
    expect(resolveBoardPin(board, "GPIO4_B3")?.id).toBe("P1_28");
    for (const n of [3, 5, 27, 28]) expect(resolveBoardPin(board, `P1_${n}`)?.note).toMatch(/pull-up/);
    expect(resolveBoardPin(board, "P1_8")?.note).toMatch(/console/);
  });

  it("does not copy Pico Plus pads or NC slots into Pico Max", () => {
    const board = circuit("luckfox/pico-max-rv1106g3").boards[0]!;
    expect(board.pins.filter(pin => pin.unused).map(pin => pin.id)).toEqual(["P1_35"]);
    expect(resolveBoardPin(board, "GPIO2_B1")?.id).toBe("P1_11");
    expect(resolveBoardPin(board, "GPIO2_B0")?.id).toBe("P1_17");
    expect(resolveBoardPin(board, "RESET")?.id).toBe("P1_30");
    expect(resolveBoardPin(board, "GPIO2_A7")?.id).toBe("P1_34");
  });

  it("preserves Ultra W's two distinct headers, low-voltage signals and RGB pin sharing", () => {
    const diagram = circuit("luckfox/pico-ultra-w-rv1106g3"), board = diagram.boards[0]!;
    expect(resolveBoardPin(board, "SCL")?.id).toBe("P1_3");
    expect(resolveBoardPin(board, "SDA")?.id).toBe("P1_5");
    for (const id of ["P2_2", "P2_6", "P2_8", "P2_12", "P2_14", "P2_16"]) expect(resolveBoardPin(board, id)?.voltage?.max, id).toBe(1.8);
    for (const id of ["P1_13", "P1_19", "P2_13"]) expect(resolveBoardPin(board, id)?.note, id).toMatch(/RGB/);
    expect(evaluateProposedWire(diagram, "s.P1_1", "s.P2_6").status).not.toBe("ok");
  });

  it("models BeagleBone repeated rails without shorting DC5V to switched SYS5V", () => {
    const diagram = circuit("beagleboard/beaglebone-black-rev-c"), input = { ...DEFAULT_SIMULATION_INPUT, powered: false }, sim = simulateDiagram(diagram, input);
    const connected = (a: string, b: string) => measureMultimeter(diagram, sim, input, `s.${a}`, `s.${b}`).continuity;
    for (const [a, b] of [["P9_5", "P9_6"], ["P9_7", "P9_8"], ["P9_3", "P9_4"], ["P8_1", "P9_46"], ["P9_34", "P8_2"]]) expect(connected(a!, b!)).toBe(true);
    for (const [a, b] of [["P9_5", "P9_7"], ["P9_3", "P9_7"], ["P9_32", "P9_3"], ["P9_32", "P9_34"]]) expect(connected(a!, b!)).toBe(false);
  });

  it("retains BeagleBone double-pad terminals and its seven1.8V analog inputs", () => {
    const diagram = circuit("beagleboard/beaglebone-black-rev-c"), board = diagram.boards[0]!;
    for (const alias of ["GPIO0_20", "GPIO3_20"]) expect(resolveBoardPin(board, alias)?.id).toBe("P9_41");
    for (const alias of ["GPIO0_7", "GPIO3_18"]) expect(resolveBoardPin(board, alias)?.id).toBe("P9_42");
    expect(board.pins.filter(pin => pin.role === "analog")).toHaveLength(7);
    for (const id of ["P9_33", "P9_35", "P9_36", "P9_37", "P9_38", "P9_39", "P9_40"]) {
      expect(resolveBoardPin(board, id)?.voltage?.max).toBe(1.8);
      expect(evaluateProposedWire(diagram, "s.P9_3", `s.${id}`).status).not.toBe("ok");
    }
    expect(resolveBoardPin(board, "P8_3")?.note).toMatch(/eMMC/);
    expect(resolveBoardPin(board, "P8_45")?.note).toMatch(/boot/);
  });
});
