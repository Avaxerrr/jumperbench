import type { ComponentTemplate } from "../types.js";
import type { PartPackage } from "../register.js";
// Copy this file for a new value/color of an existing family. No new kind is needed.
export const variant: ComponentTemplate = {
    templateId: "example-resistor-4k7", category: "passive", label: "Example resistor (4.7kΩ)",
    shortDesc: "Reuses resistor terminals, properties, artwork and simulation",
    defaultValue: "4.7kΩ", spec: { name: "Example resistor", kind: "resistor", value: "4.7kΩ" },
};
export const variantExample: PartPackage = { templates: [variant] };
