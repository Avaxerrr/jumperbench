import { describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, canFlipBoardPins, computeDiagram, DEFAULT_SIMULATION_INPUT,
  extractFirmwarePinMap, generateFirmwarePinMap, getBoardConnectors, getBoardDatabaseEntry,
  layoutBoards, lookupPinProfile, measureMultimeter, normalizeWiringSpec, renderBoardSilhouetteMarkup,
  renderDiagramSvg, simulateDiagram,
} from "../index.js";
import { getPartCapabilities, isPartGpioPin } from "../parts/registry.js";

// Independent physical header transcriptions: Espressif carrier user guides,
// component-side view, antenna up / USB down, each header top to bottom.
// WROOM-32E Table 3 note 2 overrides the carrier's legacy GPIO6–11 labels.
const fixtures = [
  {
    id: "espressif/esp32-devkitc-v4-wroom-32e", usb: ["USB"], type: "micro-usb",
    left: ["3V3", "EN", "GPIO36", "GPIO39", "GPIO34", "GPIO35", "GPIO32", "GPIO33", "GPIO25", "GPIO26", "GPIO27", "GPIO14", "GPIO12", "GND_J2_14", "GPIO13", "NC_J2_16", "NC_J2_17", "NC_J2_18", "5V"],
    right: ["GND_J3_1", "GPIO23", "GPIO22", "GPIO1", "GPIO3", "GPIO21", "GND_J3_7", "GPIO19", "GPIO18", "GPIO5", "GPIO17", "GPIO16", "GPIO4", "GPIO0", "GPIO2", "GPIO15", "NC_J3_17", "NC_J3_18", "NC_J3_19"],
    aliases: [["TX", "GPIO1", "1"], ["IO16", "GPIO16", "16"], ["VP", "GPIO36", "36"]],
  },
  {
    id: "espressif/esp32-c3-devkitm-1-n4x", usb: ["USB"], type: "micro-usb",
    left: ["GND_J1_1", "3V3", "3V3_J1_3", "GPIO2", "GPIO3", "GND_J1_6", "RST", "GND_J1_8", "GPIO0", "GPIO1", "GPIO10", "GND_J1_12", "5V", "5V_J1_14", "GND_J1_15"],
    right: ["GND_J3_1", "GPIO21", "GPIO20", "GND_J3_4", "GPIO9", "GPIO8", "GND_J3_7", "GPIO7", "GPIO6", "GPIO5", "GPIO4", "GND_J3_12", "GPIO18", "GPIO19", "GND_J3_15"],
    aliases: [["TX", "GPIO21", "21"], ["RX", "GPIO20", "20"], ["IO18", "GPIO18", "18"]],
  },
  {
    id: "espressif/esp32-c6-devkitc-1-v1-2-n8", usb: ["USB", "USB_NATIVE"], type: "usb-c",
    left: ["3V3", "RST", "GPIO4", "GPIO5", "GPIO6", "GPIO7", "GPIO0", "GPIO1", "GPIO8", "GPIO10", "GPIO11", "GPIO2", "GPIO3", "5V", "GND", "NC_J1"],
    right: ["GND_R", "GPIO16", "GPIO17", "GPIO15", "GPIO23", "GPIO22", "GPIO21", "GPIO20", "GPIO19", "GPIO18", "GPIO9", "GND_R2", "GPIO13", "GPIO12", "GND_R3", "NC_J3"],
    aliases: [["TX", "GPIO16", "16"], ["RX", "GPIO17", "17"], ["USB_D+", "GPIO13", "13"]],
  },
] as const;

function oneBoard(template: string) {
  return normalizeWiringSpec({ title: "ESP32 catalog regression", boards: [{ id: "mcu", template }] });
}

describe("source-verified ESP32 carrier catalog", () => {
  for (const fixture of fixtures) {
    describe(fixture.id, () => {
      it("preserves every physical header position and independent terminal identity through save/reload", () => {
        const diagram = oneBoard(fixture.id), board = diagram.boards[0]!;
        expect(board.pins.filter(p => p.side === "left").map(p => p.id)).toEqual(fixture.left);
        expect(board.pins.filter(p => p.side === "right").map(p => p.id)).toEqual(fixture.right);
        expect(board.pins.filter(p => p.role === "usb_power").map(p => p.id)).toEqual(fixture.usb);
        expect(new Set(board.pins.map(p => p.id)).size).toBe(board.pins.length);
        expect(canFlipBoardPins(board)).toBe(false);
        const reopened = normalizeWiringSpec(JSON.parse(JSON.stringify({ title: "Reload", boards: [{ id: "mcu", ...boardToLibrarySpec(board) }] })));
        expect(reopened.boards[0]!.pins.map(p => [p.id, p.side, p.aliases])).toEqual(board.pins.map(p => [p.id, p.side, p.aliases]));
      });

      it("keeps NC and reset positions out of GPIO controls without fabricating board ratings or hardware support", () => {
        const board = oneBoard(fixture.id).boards[0]!, entry = getBoardDatabaseEntry(fixture.id)!;
        expect(entry.electrical).toBeUndefined();
        expect(entry.hardware).toBeUndefined();
        expect(getPartCapabilities(board).hardwareAdapter).toBeNull();
        for (const pin of board.pins.filter(p => p.unused || ["EN", "RST"].includes(p.id))) {
          expect(isPartGpioPin(board, pin), pin.id).toBe(false);
          if (pin.unused) {
            expect(pin.role).toBe("other");
            expect(pin.aliases.some(a => /^(GPIO|IO)\d+$/i.test(a))).toBe(false);
          }
        }
      });

      it("resolves physical labels and aliases to numeric GPIO firmware pins", () => {
        for (const [alias, canonical, number] of fixture.aliases) {
          const diagram = normalizeWiringSpec({ title: "Alias export", boards: [
            { id: "mcu", template: fixture.id }, { id: "load", kind: "resistor" },
          ], wires: [{ from: `mcu.${alias}`, to: "load.A" }] });
          expect(diagram.wires[0]!.fromRef).toBe(`mcu.${canonical}`);
          for (const language of ["arduino", "micropython", "circuitpython"] as const) {
            const entries = generateFirmwarePinMap(diagram, language).entries;
            expect(entries).toHaveLength(1);
            expect(entries[0]!.pinCode).toBe(number);
            expect(entries[0]!.circuitPyPin).toBe(`board.IO${number}`);
          }
        }
      });

      it("keeps wire endpoints on the correct physical USB sockets when moved and resized", () => {
        for (const size of [undefined, { sizeMode: "custom" as const, width: 480, height: 900 }]) {
          const diagram = normalizeWiringSpec({ title: "Socket geometry", boards: [{ id: "mcu", template: fixture.id, ...size }] });
          const board = layoutBoards(diagram, undefined, { mcu: { x: 317, y: 181 } }).boards[0]!;
          const connectors = getBoardConnectors(board);
          expect(connectors.map(c => c.pinId)).toEqual(fixture.usb);
          for (const connector of connectors) {
            const pin = board.pins.find(p => p.pin.id === connector.pinId)!;
            expect(connector.type).toBe(fixture.type);
            expect([pin.x, pin.y]).toEqual([connector.x, connector.y]);
            expect(pin.pin.side).toBe("bottom");
            expect(pin.stubY).toBeGreaterThan(pin.y + connector.height / 2);
          }
          if (connectors.length === 2) expect(connectors[0]!.x).toBeLessThan(connectors[1]!.x);
          for (const theme of ["light", "dark"] as const) {
            const art = renderBoardSilhouetteMarkup(board, theme);
            expect(art.match(/class="jb-board-connector"/g)).toHaveLength(fixture.usb.length);
            expect(renderDiagramSvg(computeDiagram(diagram), { theme })).not.toMatch(/NaN|Infinity/);
          }
        }
      });

      it("joins repeated rail headers for continuity without shorting different rails or NC positions", () => {
        const diagram = oneBoard(fixture.id), board = diagram.boards[0]!;
        const input = { ...DEFAULT_SIMULATION_INPUT, powered: false };
        const result = simulateDiagram(diagram, input);
        const connected = (a: string, b: string) => measureMultimeter(diagram, result, input, `mcu.${a}`, `mcu.${b}`).continuity;
        for (const role of ["gnd", "power_3v3", "power_5v"]) {
          const pins = board.pins.filter(p => p.role === role);
          for (const pin of pins.slice(1)) expect(connected(pins[0]!.id, pin.id), pin.id).toBe(true);
        }
        expect(connected("3V3", "5V")).toBe(false);
        const ground = board.pins.find(p => p.role === "gnd")!.id;
        expect(connected("3V3", ground)).toBe(false);
        for (const pin of board.pins.filter(p => p.unused)) expect(connected(pin.id, ground), pin.id).toBe(false);
      });

      it("uses external 3.3V with USB disabled to drive GPIO without backfeeding the 5V header", () => {
        const ground = fixture.left.find(id => id.startsWith("GND")) ?? fixture.right.find(id => id.startsWith("GND"))!;
        const diagram = normalizeWiringSpec({ title: "External 3.3V", boards: [
          { id: "mcu", template: fixture.id },
          { id: "supply", kind: "battery", voltage: "3.3V", props: { nominalVoltageV: 3.3 } },
          { id: "load", kind: "resistor", props: { resistanceOhms: 1000 } },
        ], wires: [
          { from: "supply.POS", to: "mcu.3V3" }, { from: "supply.NEG", to: `mcu.${ground}` },
          { from: "mcu.GPIO4", to: "load.A" }, { from: "load.B", to: `mcu.${ground}` },
        ] });
        const result = simulateDiagram(diagram, { ...DEFAULT_SIMULATION_INPUT,
          requireExplicitPowerSource: true, mcuUsbPower: { mcu: false }, gpioDrive: { "mcu.GPIO4": "high" },
        });
        expect(result.boardStates.mcu?.active).toBe(true);
        expect(result.pinVoltages["mcu.3V3"]).toBeCloseTo(3.3, 1);
        expect(result.pinVoltages["load.A"]).toBeGreaterThan(3);
        expect(Math.abs(result.pinVoltages["mcu.5V"] ?? 0)).toBeLessThan(0.01);
      });
    });
  }

  it("does not turn the classic carrier's D2 silkscreen or C6 NC into invented GPIOs", () => {
    for (const [template, missing] of [[fixtures[0].id, "GPIO9"], [fixtures[2].id, "GPIO14"]]) {
      expect(() => normalizeWiringSpec({ title: "Absent GPIO", boards: [
        { id: "mcu", template }, { id: "load", kind: "resistor" },
      ], wires: [{ from: `mcu.${missing}`, to: "load.A" }] })).toThrow();
    }
  });

  it("keeps legacy ESP32 template and physical pin identities stable", () => {
    const legacy = [
      ["espressif/esp32-devkit-v1", "VP", "GPIO36"],
      ["espressif/esp32-s3-devkitc-1-n16r8", "GPIO46", "IO46"],
      ["espressif/esp32-c3-supermini", "GPIO9", "IO9"],
      ["seeed/xiao-esp32c3", "D4", "GPIO6"],
      ["seeed/xiao-esp32s3", "D4", "GPIO5"],
    ];
    for (const [template, physical, alias] of legacy) {
      const diagram = normalizeWiringSpec({ title: "Legacy saved wire", boards: [
        { id: "mcu", template }, { id: "load", kind: "resistor" },
      ], wires: [{ from: `mcu.${alias}`, to: "load.A" }] });
      expect(diagram.wires[0]!.fromRef).toBe(`mcu.${physical}`);
      const saved = { title: "Reload legacy", boards: diagram.boards.map(b => ({ id: b.id, ...boardToLibrarySpec(b) })), wires: [{ from: `mcu.${physical}`, to: "load.A" }] };
      expect(normalizeWiringSpec(JSON.parse(JSON.stringify(saved))).wires[0]!.fromRef).toBe(`mcu.${physical}`);
    }
  });

  it("permits S3 GPIO46 output while retaining classic input-only restrictions", () => {
    const s3 = oneBoard("espressif/esp32-s3-devkitc-1-n16r8").boards[0]!;
    const pin46 = s3.pins.find(p => p.id === "GPIO46")!;
    expect(lookupPinProfile(s3, pin46)?.inputOnly).not.toBe(true);
    expect(isPartGpioPin(s3, pin46)).toBe(true);
    for (const id of ["GPIO35", "GPIO36", "GPIO37"]) expect(isPartGpioPin(s3, s3.pins.find(p => p.id === id)!), id).toBe(false);
    for (const [template, ids] of [
      ["espressif/esp32-devkit-v1", ["GPIO34", "GPIO35", "VP", "VN"]],
      [fixtures[0].id, ["GPIO34", "GPIO35", "GPIO36", "GPIO39"]],
    ] as const) {
      const board = oneBoard(template).boards[0]!;
      for (const id of ids) expect(isPartGpioPin(board, board.pins.find(p => p.id === id)!), id).toBe(false);
    }
  });

  it("ignores forced simulation drives on input-only, reset and NC terminals", () => {
    const cases = [
      ["espressif/esp32-s3-devkitc-1-n16r8", "GPIO46", "GND", true],
      ["espressif/esp32-devkit-v1", "VP", "GND", false],
      [fixtures[0].id, "GPIO34", "GND_J3_1", false],
      [fixtures[0].id, "EN", "GND_J3_1", false],
      [fixtures[0].id, "NC_J2_16", "GND_J3_1", false],
      [fixtures[2].id, "RST", "GND", false],
      [fixtures[2].id, "NC_J1", "GND", false],
    ] as const;
    for (const [template, pin, ground, allowed] of cases) {
      const diagram = normalizeWiringSpec({ title: "Injected drive", boards: [
        { id: "mcu", template }, { id: "load", kind: "resistor", props: { resistanceOhms: 1000 } },
      ], wires: [{ from: `mcu.${pin}`, to: "load.A" }, { from: "load.B", to: `mcu.${ground}` }] });
      const result = simulateDiagram(diagram, { ...DEFAULT_SIMULATION_INPUT, gpioDrive: { [`mcu.${pin}`]: "high" } });
      const volts = Math.abs(result.pinVoltages["load.A"] ?? 0);
      if (allowed) expect(volts, `${template}.${pin}`).toBeGreaterThan(3);
      else expect(volts, `${template}.${pin}`).toBeLessThan(0.01);
    }
  });

  it("exports no firmware assignment from unused carrier positions", () => {
    const diagram = normalizeWiringSpec({ title: "NC firmware", boards: [
      { id: "mcu", template: fixtures[0].id }, { id: "load", kind: "resistor" },
    ], wires: [{ from: "mcu.NC_J2_16", to: "load.A" }] });
    expect(extractFirmwarePinMap(diagram)).toEqual([]);
  });
});
