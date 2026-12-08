import { PART_ICONS } from "../iconCatalog.js";
import { simulation } from "./simulation.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    icon: PART_ICONS.motor,
    kind: "motor", label: "DC Motor", category: "actuator",
    simulation,
    frameless: false,
    templates: [],
};
