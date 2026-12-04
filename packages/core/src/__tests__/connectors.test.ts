import { describe, expect, it } from "vitest";
import {
  computeDiagram, DEFAULT_SIMULATION_INPUT, getBoardConnectors,
  layoutBoards, listBoardDatabaseEntries, normalizeWiringSpec,
  renderBoardSilhouetteMarkup, simulateDiagram,
} from "../index.js";

describe("Physical MCU connectors", () => {
  const mcus = listBoardDatabaseEntries().filter((entry) => entry.spec.kind === "mcu");

  for (const entry of mcus) {
    it(`${entry.model}: wire endpoints stay on the sockets after moving and resizing`, () => {
      for (const size of [undefined, { sizeMode: "custom" as const, width: 480, height: 800 }]) {
        const diagram = normalizeWiringSpec({ title: "Connector alignment", boards: [{ id: "mcu", template: entry.id, ...size }] });
        const layout = layoutBoards(diagram, undefined, { mcu: { x: 320, y: 180 } });
        const board = layout.boards[0]!;
        const connectors = getBoardConnectors(board);
        const powerPorts = board.pins.filter((p) => p.pin.role === "usb_power" || p.pin.role === "barrel_power");
        expect(connectors).toHaveLength(powerPorts.length);
        for (const port of powerPorts) {
          const socket = connectors.find((c) => c.pinId === port.pin.id)!;
          expect(port.x).toBe(socket.x);
          expect(port.y).toBe(socket.y);
          expect(port.connector).toEqual(socket);
          expect(port.stubX).toBe(port.x);
          expect(Math.abs(port.stubY - port.y)).toBeGreaterThan(socket.height / 2);
        }
        const svg = renderBoardSilhouetteMarkup(board, "dark");
        expect(svg.match(/class="jb-board-connector"/g)).toHaveLength(connectors.length);
      }
    });
  }

  it("Uno has the barrel on the power-header side and USB-B on the digital-header side", () => {
    const diagram = normalizeWiringSpec({ title: "Uno", boards: [{ id: "uno", template: "arduino/uno-r3" }] });
    const board = computeDiagram(diagram).boards[0]!;
    const barrel = board.pins.find((p) => p.pin.id === "DC_IN")!;
    const usb = board.pins.find((p) => p.pin.id === "USB")!;
    expect(barrel.x).toBeLessThan(board.rect.x + board.rect.width / 2);
    expect(usb.x).toBeGreaterThan(board.rect.x + board.rect.width / 2);
    expect(usb.connector?.type).toBe("usb-b");
    expect(barrel.connector?.type).toBe("barrel");
    expect(barrel.dy).toBe(-1);
    expect(usb.dy).toBe(-1);
  });

  it("SuperMini USB port routes out of the same top edge as the artwork", () => {
    const diagram = normalizeWiringSpec({ title: "SuperMini", boards: [{ id: "mcu", template: "espressif/esp32-c3-supermini" }] });
    const usb = computeDiagram(diagram).pinPositions.get("mcu.USB")!;
    expect(usb.pin.side).toBe("top");
    expect(usb.dy).toBe(-1);
    expect(usb.stubY).toBeLessThan(usb.y);
  });

  it.each(["USB", "USB_NATIVE"])("S3 %s socket is independently wireable and powers the MCU", (portId) => {
    const diagram = normalizeWiringSpec({ title: "S3 USB", boards: [
      { id: "mcu", template: "espressif/esp32-s3-devkitc-1-n16r8" },
      { id: "power", kind: "psu", pins: { top: [{ id: "USB", role: "usb_power", voltage: "5V" }] } },
    ], wires: [{ from: "power.USB", to: `mcu.${portId}` }] });
    const computed = computeDiagram(diagram);
    const port = computed.pinPositions.get(`mcu.${portId}`)!;
    const wire = computed.wires[0]!;
    expect(wire.points.at(-1)).toEqual({ x: port.x, y: port.y });
    expect(port.connector?.type).toBe("micro-usb");
    const sim = simulateDiagram(diagram, { ...DEFAULT_SIMULATION_INPUT, requireExplicitPowerSource: true });
    expect(sim.boardStates.mcu!.active).toBe(true);
  });
});
