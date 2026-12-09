import type { ComponentTemplate } from "../types.js";
export const additionalPresets: ComponentTemplate[] = ["330Ω", "1kΩ", "4.7kΩ", "100kΩ"].map((value, i) => ({
  templateId: ["resistor-330", "resistor-1k", "resistor-4k7", "resistor-100k"][i]!, category: "passive", label: `Resistor (${value})`,
  shortDesc: "Nominal resistance · editable generic component", defaultValue: value, spec: { kind: "resistor", name: `${value} resistor`, value },
}));
