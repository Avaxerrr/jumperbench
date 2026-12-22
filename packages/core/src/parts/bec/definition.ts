import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition } from "../types.js";
import type { PowerProfileInput } from "../../powerProfiles.js";

// A shared-return switching regulator. Preserve separate supply and load pads
// while the power profile handles DC efficiency, dropout and output loading.
const profile: PowerProfileInput = {
  version: 1, kind: "converter", topology: "switching", label: "Configured UBEC",
  input: { pinId: "VIN", returnPinId: "GND", minVoltageV: 6, maxVoltageV: 26 },
  output: { pinId: "VOUT", returnPinId: "OUT_GND", voltageV: 5, maxCurrentMa: 3000 },
  efficiency: 0.9, quiescentMa: 5, dropoutV: 0.5, outputResistanceOhms: 0.03,
  evidence: {
    basis: "configured",
    conditions: "Generic non-isolated step-down scenario. All input, output, loss and current values are editable assumptions.",
    notes: "Check the actual BEC's voltage limits, ratings, jumper setting and thermal conditions. Switching dynamics and hardware protection are outside this DC model.",
  },
};

export const definition: ComponentDefinition = {
  kind: "bec", category: "power", label: "Battery eliminator circuit", icon: PART_ICONS.regulator,
  terminals: { fixed: true },
  defaultPins: {
    left: [{ id: "VIN", label: "IN+", role: "power_vin" }, { id: "GND", label: "IN−", role: "gnd" }],
    right: [{ id: "VOUT", label: "OUT+", role: "other" }, { id: "OUT_GND", label: "OUT−", role: "gnd" }],
  },
  bonds: board => board.pins.some(p => p.id === "GND") && board.pins.some(p => p.id === "OUT_GND")
    ? [["GND", "OUT_GND"]] : [],
  power: { profile },
  renderInlineGlyph: (_, cx, cy) => `<g transform="translate(${cx} ${cy})" data-package="bec">
    <rect x="-24" y="-12" width="48" height="24" rx="4" fill="#0f4652" stroke="#96bbb7"/>
    <rect x="5" y="-6" width="12" height="12" rx="2" fill="#151e2f" stroke="#8794a6"/>
    <circle cx="-9" r="8" fill="#213844" stroke="#f6a347" stroke-width="4" stroke-dasharray="3 1"/>
  </g>`,
  mechanical: { model: "module", width: 30, depth: 15, height: 8, accuracy: "estimated" },
  templates: [{
    templateId: "bec-ubec-configured", category: "power", label: "Switching BEC / UBEC (configurable)",
    shortDesc: "Shared return · editable step-down profile · initial 5 V, 3 A scenario",
    searchTerms: ["battery eliminator circuit", "buck", "drone", "FPV", "RC", "robotics", "servo regulator", "5V 3A"],
    spec: { name: "UBEC", kind: "bec", subtitle: "Non-isolated DC converter", color: "#1C4863", powerProfile: profile },
  }],
  guide: {
    kind: "bec", title: "Switching BEC / UBEC", category: "power", designator: "U",
    summary: "A step-down converter that powers control electronics from a separate input rail.",
    howItWorks: "The input and output grounds are bonded. The editable DC profile accounts for input power, quiescent current and conversion losses.",
    pinGuide: [
      { pin: "VIN / GND", cue: "Input pair. Check the full pack voltage against the actual input range." },
      { pin: "VOUT / OUT_GND", cue: "Regulated output and common return. Check output voltage and load budget before connecting devices." },
    ],
    tips: ["Enter verified values in the power profile. The initial settings are an example."],
    properties: [],
  },
};
