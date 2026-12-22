import { renderDiscreteArtwork } from "../discreteArtwork.js";
import type { ComponentDefinition } from "../types.js";

const reason = "Quartz crystal wiring reference. Clock generation, startup, resonance and load matching are outside the DC model.";

export const definition: ComponentDefinition = {
  kind: "crystal", label: "Quartz crystal", category: "passive",
  icon: { paths: ["M2 12h4M6 6v12M9 5h6v14H9zM18 6v12M18 12h4"] },
  frameless: true, terminals: { fixed: true },
  defaultPins: {
    left: [{ id: "A", label: "A", role: "other" }],
    right: [{ id: "B", label: "B", role: "other" }],
  },
  power: { support: { scope: "reference", detail: reason }, profile: { version: 1, kind: "reference", reason } },
  measure: () => ({ width: 152, height: 64 }),
  mechanical: { model: "box", width: 11.4, depth: 4.7, height: 4.2, accuracy: "estimated" },
  renderGlyph: (pb, theme) => renderDiscreteArtwork(pb, theme, ({ cx, cy, bodyBorder }) =>
    `<g transform="translate(${cx} ${cy})" data-crystal="true">
      <rect x="-37" y="-17" width="74" height="34" rx="17" fill="#94a3b8" stroke="${bodyBorder}"/>
      <rect x="-34" y="-14" width="68" height="28" rx="14" fill="#cbd5e1" stroke="#64748b"/>
      <path d="M-25 -10h48" stroke="#f1f5f9" stroke-width="2"/>
      <path d="M-18 0h8M-10 -6v12M-6 -7h12v14h-12zM10 -6v12M10 0h8" stroke="#334155" stroke-width="1.6" fill="none"/>
    </g>`),
  templates: [{
    templateId: "crystal", category: "passive", label: "Quartz crystal",
    shortDesc: "16 MHz · two terminals · editable wiring reference",
    searchTerms: ["XTAL", "resonator", "clock", "oscillator", "kit", "16MHz"],
    spec: { kind: "crystal", name: "Crystal", value: "16 MHz", props: { frequencyMHz: 16, loadPf: 18 } },
  }],
  guide: {
    kind: "crystal", title: "Quartz crystal", designator: "Y", category: "passive",
    summary: reason, howItWorks: "The passive resonator works with an external oscillator circuit.",
    pinGuide: [{ pin: "A / B", cue: "Connect the unpolarized pair to the oscillator terminals specified by the controller manufacturer." }],
    tips: ["The load rating describes effective capacitance across the crystal. Check the oscillator design before choosing external capacitors."],
    properties: [
      { key: "frequencyMHz", label: "Frequency", type: "number", unit: "MHz", min: 0.000001, step: 0.000001, defaultValue: 16 },
      { key: "loadPf", label: "Load capacitance", type: "number", unit: "pF", min: 0.1, step: 0.1, defaultValue: 18 },
    ],
  },
  formatValue: props => props.frequencyMHz + " MHz",
};
