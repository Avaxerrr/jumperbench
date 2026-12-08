import { PART_ICONS } from "../iconCatalog.js";
import { simulation } from "./simulation.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    icon: PART_ICONS.switch,
    kind: "switch", label: "Switch", category: "passive",
    simulation,
    power: { connections: (board, input) => simulation.continuity?.(board, input) ?? [] },
    frameless: false,
    templates: [],
    controls: { switch: true },
};
