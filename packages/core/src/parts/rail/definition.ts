import { PART_ICONS } from "../iconCatalog.js";
import { getPartSimulation } from "../registry.js";
import type { ComponentDefinition } from "../types.js";
import type { NormalizedBoard } from "../../schema.js";
const busConnections = (board: NormalizedBoard) => {
    if (getPartSimulation(board)) return [];
    const pins = board.pins.filter(pin => pin.role !== "gnd");
    return pins.slice(1).map(pin => [pins[0]!.id, pin.id] as const);
};
export const definition: ComponentDefinition = {
    icon: PART_ICONS.rail,
    kind: "rail", label: "Breadboard Power Rail", category: "power",
    terminals: { fixed: true },
    sharedSimulation: true,
    frameless: false,
    templates: [{
            templateId: "rail-bus",
            category: "power",
            label: "Power Rail",
            shortDesc: "Shared positive and ground buses for distributing DC power",
            defaultValue: "3.3V",
            spec: {
                name: "Power Rail",
                subtitle: "Shared Power Bus",
                kind: "rail",
                voltage: "3.3V",
                pins: {
                    left: [
                        { id: "V_IN", label: "+3.3V", role: "power_3v3" },
                        { id: "G_IN", label: "GND", role: "gnd" },
                    ],
                    right: [
                        { id: "V_1", label: "+3.3V", role: "power_3v3" },
                        { id: "G_1", label: "GND", role: "gnd" },
                        { id: "V_2", label: "+3.3V", role: "power_3v3" },
                        { id: "G_2", label: "GND", role: "gnd" },
                    ],
                },
            },
        }],
    power: { connections: busConnections, shortConnections: busConnections },
    trace: "role-bus",
};
