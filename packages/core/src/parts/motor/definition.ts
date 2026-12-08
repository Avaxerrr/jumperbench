import { simulation } from "./simulation.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    kind: "motor", label: "DC Motor", category: "actuator",
    simulation,
    frameless: false,
    templates: [],
};
