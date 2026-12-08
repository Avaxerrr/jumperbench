import type { BoardDatabaseEntry } from "../../database/types.js";
import type { BoardSilhouetteDefinition } from "../../silhouettes/registry.js";
import { boardConnector } from "../../silhouettes/registry.js";
import type { PartPackage } from "../register.js";
// Fictional board: fill in the real pinout, ratings and language pin names.
export const board: BoardDatabaseEntry = {
    id: "example/dev-board", manufacturer: "Example", model: "Dev Board", revision: "Example only", silkscreenModel: "EXAMPLE",
    electrical: { typicalMa: 10, peakMa: 20, hasUsbPower: true },
    firmware: { family: "generic", pins: { IO1: { arduino: "1", micropython: "1", circuitpython: "board.EXAMPLE1" } } },
    spec: { name: "Example dev board", kind: "mcu", visual: "example-dev-board", voltage: "3.3V",
        pins: { left: [{ id: "GND", role: "gnd" }, { id: "3V3", role: "power_3v3" }, { id: "IO1", role: "gpio" }],
            top: [{ id: "USB", role: "usb_power", voltage: "5V" }] } },
    profile: { id: "example/dev-board", name: "Example dev board", mcu: "Example MCU", logicVoltage: "3.3V",
        inputVoltage: "USB 5V", memory: "Example", usb: "USB-C", gpioMaxCurrent: "Verify datasheet",
        strappingPins: [], notes: ["Demonstration data; no physical device adapter is supplied."],
        pins: [{ keys: ["IO1"], tags: [{ label: "GPIO", category: "io" }] }] },
};
export const silhouette: BoardSilhouetteDefinition = {
    id: "example-dev-board", label: "Example board", proportions: { width: 176, minHeight: 150 },
    style: () => ({ darkSurface: true, headerText: "#FFFFFF", badgeBg: "#334155", badgeText: "#FFFFFF", pinLabelColor: "#FFFFFF" }),
    connectors: pb => [boardConnector("USB", pb.rect.x + pb.rect.width / 2, pb.rect.y - 6, 30, 16, "usb-c")],
    render: pb => `<rect x="${pb.rect.x}" y="${pb.rect.y}" width="${pb.rect.width}" height="${pb.rect.height}" rx="6" fill="#166534" stroke="#86EFAC" />`,
};
export const boardExample: PartPackage = { boards: [board], silhouettes: [silhouette] };
