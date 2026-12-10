import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition } from "../types.js";
import type { NormalizedBoard } from "../../schema.js";

/** Only stock common header rails are modeled; no GPIO sources, boot or OS. */
function rails(board: NormalizedBoard): Array<readonly [string, string]> {
  return ["gnd", "power_3v3", "power_5v"].flatMap(role => {
    const pins = board.pins.filter(pin => pin.role === role && !pin.unused);
    return pins.slice(1).map(pin => [pins[0]!.id, pin.id] as const);
  });
}

export const definition: ComponentDefinition = {
  kind: "sbc", label: "Single-board computer", category: "mcu", icon: PART_ICONS.mcu,
  controller: true, firmwareExport: false, terminals: { fixed: true },
  controls: { gpio: false, usbPower: false },
  power: { usb: false, sources: () => [], connections:rails, shortConnections:rails,
    support:{scope:"passive-only",detail:"Only common header copper rails are modeled. Own board consumption, power conversion, OS and GPIO execution are unspecified."} },
  simulation: {
    connections: rails,
    continuity: board => rails(board),
    stamp: ({ board, resistor }) => { for (const [a, b] of rails(board)) resistor(a, b, 0.01); },
    readout: ({ board }) => ({ boardId: board.id, status: "idle", active: false,
      detail: "Header reference · passive rails only" }),
  },
};
