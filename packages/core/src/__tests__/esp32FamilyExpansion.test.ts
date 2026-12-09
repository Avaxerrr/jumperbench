import { describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, canFlipBoardPins, computeDiagram, computePowerBudget,
  DEFAULT_SIMULATION_INPUT, evaluateProposedWire, extractFirmwarePinMap,
  getBoardConnectors, getBoardDatabaseEntry, layoutBoards, lookupPinProfile,
  measureMultimeter, normalizeWiringSpec, renderDiagramSvg, simulateDiagram,
} from "../index.js";
import { getPartCapabilities, isPartGpioPin } from "../parts/registry.js";

// Independently transcribed manufacturer header tables, corrected with carrier
// schematics and chip datasheets where the guides contain typos or old assembly data.
const fixtures = [
  {
    id: "espressif/esp32-s2-saola-1m-v1-2", uart: ["GPIO43", "GPIO44"], type: "micro-usb", usb: ["USB"], ground: "GND_J3_1",
    left: ["3V3", ...Array.from({ length: 18 }, (_, n) => `GPIO${n}`), "5V", "GND_J2_21"],
    right: ["GND_J3_1", "RST", "GPIO46", "GPIO45", "GPIO44", "GPIO43", "GPIO42", "GPIO41", "GPIO40", "GPIO39", "GPIO38", "GPIO37", "GPIO36", "GPIO35", "GPIO34", "GPIO33", "GPIO26", "GPIO21", "GPIO20", "GPIO19", "GPIO18"],
    straps: ["GPIO0", "GPIO45", "GPIO46"],
  },
  {
    id: "espressif/esp8684-devkitm-1-v1-1-h4x", uart: ["GPIO20", "GPIO19"], type: "micro-usb", usb: ["USB"], ground: "GND_J1_1",
    left: ["GND_J1_1", "3V3", "3V3_J1_3", "GPIO2", "GPIO3", "GND_J1_6", "RST", "GND_J1_8", "GPIO0", "GPIO1", "GPIO10", "GND_J1_12", "5V", "5V_J1_14", "GND_J1_15"],
    right: ["GND_J3_1", "GPIO20", "GPIO19", "GND_J3_4", "GPIO9", "GPIO8", "GND_J3_7", "GPIO7", "GPIO6", "GPIO5", "GPIO4", "GND_J3_12", "GPIO18", "GND_J3_14", "GND_J3_15"],
    straps: ["GPIO8", "GPIO9"],
  },
  {
    id: "espressif/esp32-h2-devkitm-1-v1-3-n4s", uart: ["GPIO24", "GPIO23"], type: "usb-c", usb: ["USB", "USB_NATIVE"], ground: "GND",
    left: ["3V3", "RST", "GPIO0", "GPIO1", "GPIO2", "GPIO3", "NC_J1_7", "NC_J1_8", "GPIO4", "GPIO5", "NC_J1_11", "VBAT", "GND", "5V", "GND_2"],
    right: ["GND_R", "GPIO24", "GPIO23", "GPIO10", "GPIO11", "GPIO25", "GPIO12", "GPIO8", "GPIO22", "GND_R2", "GPIO9", "GND_R3", "GPIO27", "GPIO26", "GND_R4"],
    straps: ["GPIO8", "GPIO9", "GPIO25"],
  },
];

describe("ESP32 S2 / C2 / H2 exact carrier revisions", () => {
  for (const fixture of fixtures) describe(fixture.id, () => {
    const normalized = () => normalizeWiringSpec({ title: "Family expansion", boards: [{ id: "mcu", template: fixture.id }] });

    it("preserves the independently verified physical header sequence through a library round trip", () => {
      const diagram = normalized(), board = diagram.boards[0]!;
      expect(board.pins.filter(p => p.side === "left").map(p => p.id)).toEqual(fixture.left);
      expect(board.pins.filter(p => p.side === "right").map(p => p.id)).toEqual(fixture.right);
      expect(board.pins.filter(p => p.role === "usb_power").map(p => p.id)).toEqual(fixture.usb);
      expect(new Set(board.pins.map(p => p.id)).size).toBe(board.pins.length);
      expect(canFlipBoardPins(board)).toBe(false);
      const saved = { title: "Reopen", boards: [{ id: "mcu", ...boardToLibrarySpec(board) }] };
      expect(normalizeWiringSpec(JSON.parse(JSON.stringify(saved))).boards[0]!.pins).toEqual(board.pins);
    });

    it("resolves UART and numeric silk aliases to numeric firmware mappings", () => {
      for (const [alias, canonical] of [["TX", fixture.uart[0]], ["RX", fixture.uart[1]]]) {
        const diagram = normalizeWiringSpec({ title: "UART aliases", boards: [{ id: "mcu", template: fixture.id }, { id: "r", kind: "resistor" }], wires: [{ from: `mcu.${alias}`, to: "r.A" }] });
        expect(diagram.wires[0]!.fromRef).toBe(`mcu.${canonical}`);
        expect(extractFirmwarePinMap(diagram)[0]!.pinCode).toBe(canonical!.replace("GPIO", ""));
      }
      const silk = fixture.id.includes("saola") ? "IO4" : "4";
      const d = normalizeWiringSpec({ title: "Printed GPIO", boards: [{ id: "mcu", template: fixture.id }, { id: "r", kind: "resistor" }], wires: [{ from: `mcu.${silk}`, to: "r.A" }] });
      expect(d.wires[0]!.fromRef).toBe("mcu.GPIO4");
    });

    it("retains boot straps and excludes reset and NC terminals from output and firmware controls", () => {
      const board = normalized().boards[0]!;
      expect(board.pins.filter(p => lookupPinProfile(board, p)?.strapping).map(p => p.id).sort()).toEqual([...fixture.straps].sort());
      for (const pin of board.pins.filter(p => p.unused || p.id === "RST")) {
        expect(isPartGpioPin(board, pin), pin.id).toBe(false);
        const d = normalizeWiringSpec({ title: "Unavailable terminal", boards: [{ id: "mcu", template: fixture.id }, { id: "r", kind: "resistor" }], wires: [{ from: pin.ref, to: "r.A" }] });
        expect(extractFirmwarePinMap(d)).toEqual([]);
      }
    });

    it("renders correct USB connector hit targets in both themes and at custom sizes", () => {
      for (const size of [undefined, { sizeMode: "custom" as const, width: 430, height: 880 }]) {
        const d = normalizeWiringSpec({ title: "Sockets", boards: [{ id: "mcu", template: fixture.id, ...size }] });
        const pb = layoutBoards(d, undefined, { mcu: { x: 223, y: 117 } }).boards[0]!;
        const connectors = getBoardConnectors(pb);
        expect(connectors.map(c => c.pinId)).toEqual(fixture.usb);
        for (const c of connectors) {
          expect(c.type).toBe(fixture.type);
          const pin = pb.pins.find(p => p.pin.id === c.pinId)!;
          expect([pin.x, pin.y]).toEqual([c.x, c.y]);
          expect(pin.pin.side).toBe("bottom");
        }
        for (const theme of ["light", "dark"] as const) expect(renderDiagramSvg(computeDiagram(d), { theme })).not.toMatch(/NaN|Infinity/);
      }
    });

    it("blocks 5V GPIO wiring and runs an externally powered 3.3V output without 5V backfeed", () => {
      const board = { id: "mcu", template: fixture.id };
      const unsafe = normalizeWiringSpec({ title: "5V guard", boards: [board, { id: "b", kind: "battery", voltage: "5V" }] });
      expect(evaluateProposedWire(unsafe, "b.POS", "mcu.GPIO4").status).toBe("block");
      const d = normalizeWiringSpec({ title: "3.3V supply", boards: [board, { id: "b", kind: "battery", voltage: "3.3V", props: { nominalVoltageV: 3.3 } }, { id: "r", kind: "resistor", value: "1kΩ" }], wires: [
        { from: "b.POS", to: "mcu.3V3" }, { from: "b.NEG", to: `mcu.${fixture.ground}` },
        { from: "mcu.GPIO4", to: "r.A" }, { from: "r.B", to: `mcu.${fixture.ground}` },
      ] });
      const input = { ...DEFAULT_SIMULATION_INPUT, mcuUsbPower: { mcu: false }, gpioDrive: { "mcu.GPIO4": "high" as const } };
      const sim = simulateDiagram(d, input);
      expect(sim.boardStates.mcu!.active).toBe(true);
      expect(sim.pinVoltages["r.A"]).toBeGreaterThan(3);
      expect(Math.abs(sim.pinVoltages["mcu.5V"] ?? 0)).toBeLessThan(0.01);
      expect(computePowerBudget(d).activeSources.some(s => s.kind === "usb")).toBe(false);
    });

    it("keeps unknown current explicit and has no physical hardware adapter", () => {
      const d = normalized(), board = d.boards[0]!;
      expect(getBoardDatabaseEntry(fixture.id)!.electrical).toBeUndefined();
      expect(getPartCapabilities(board).hardwareAdapter).toBeNull();
      expect(computePowerBudget(d).unknownLoads).toEqual([{ boardId: "mcu", boardName: board.name }]);
    });
  });

  it("keeps S2 GPIO46 input-only while S3 GPIO46 remains output-capable", () => {
    for (const [template, allowed] of [[fixtures[0]!.id, false], ["espressif/esp32-s3-devkitc-1-n16r8", true]] as const) {
      const d = normalizeWiringSpec({ title: "GPIO46 distinction", boards: [{ id: "mcu", template }, { id: "r", kind: "resistor", value: "1kΩ" }], wires: [{ from: "mcu.GPIO46", to: "r.A" }] });
      const board = d.boards[0]!;
      expect(isPartGpioPin(board, board.pins.find(p => p.id === "GPIO46")!)).toBe(allowed);
      expect(extractFirmwarePinMap(d)[0]!.pinCode).toBe("46");
      const sim = simulateDiagram(d, { ...DEFAULT_SIMULATION_INPUT, gpioDrive: { "mcu.GPIO46": "high" } });
      if (!allowed) expect(Math.abs(sim.pinVoltages["r.A"] ?? 0)).toBeLessThan(0.01);
    }
  });

  it("uses C2 ADC1 GPIO0–4 without copying the guide's erroneous GPIO5 ADC2 label", () => {
    const d = normalizeWiringSpec({ title: "C2 ADC", boards: [{ id: "mcu", template: fixtures[1]!.id }] }), b = d.boards[0]!;
    expect(lookupPinProfile(b, b.pins.find(p => p.id === "GPIO5")!)!.tags.some(t => t.category === "adc")).toBe(false);
    for (let n = 0; n <= 4; n++) expect(lookupPinProfile(b, b.pins.find(p => p.id === `GPIO${n}`)!)!.tags.some(t => t.category === "adc")).toBe(true);
  });

  it("keeps H2 crystal-isolated positions NC and its stock VBAT on the 3.3V domain", () => {
    const d = normalizeWiringSpec({ title: "H2 assembly", boards: [{ id: "mcu", template: fixtures[2]!.id }] }), b = d.boards[0]!;
    for (const id of ["NC_J1_7", "NC_J1_8", "NC_J1_11"]) {
      const p = b.pins.find(p => p.id === id)!;
      expect(p.unused).toBe(true);
      expect(p.aliases.some(a => /^(GPIO|IO)\d+$/.test(a))).toBe(false);
    }
    const input = { ...DEFAULT_SIMULATION_INPUT, powered: false }, result = simulateDiagram(d, input);
    expect(measureMultimeter(d, result, input, "mcu.3V3", "mcu.VBAT").continuity).toBe(true);
    expect(measureMultimeter(d, result, input, "mcu.3V3", "mcu.5V").continuity).toBe(false);
  });
});
