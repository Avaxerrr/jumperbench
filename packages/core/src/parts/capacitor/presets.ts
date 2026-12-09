import type { ComponentTemplate } from "../types.js";
export const additionalPresets: ComponentTemplate[] = [
  ["capacitor-100nf", "100nF", false], ["capacitor-1uf", "1µF", false],
  ["capacitor-10uf", "10µF", true], ["capacitor-470uf", "470µF", true],
].map(([id, value, polarized]) => ({ templateId: String(id), category: "passive", label: `Capacitor (${value})`,
  shortDesc: `${polarized ? "Electrolytic" : "Ceramic"} · open circuit at steady-state DC`, defaultValue: String(value),
  spec: { kind: "capacitor", name: `${value} capacitor`, value: String(value), polarized: Boolean(polarized), props: { capType: polarized ? "electrolytic" : "ceramic" },
    ...(!polarized ? { pins: { left: [{ id: "POS", label: "1", role: "other" as const }], right: [{ id: "NEG", label: "2", role: "other" as const }] } } : {}),
  },
}));
