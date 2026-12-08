import { simulation } from "./simulation.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    kind: "switch", label: "Switch", category: "passive",
    simulation,
    power: { connections: (board, input) => simulation.continuity?.(board, input) ?? [] },
    frameless: false,
    templates: [],
    controls: { switch: true },
};
