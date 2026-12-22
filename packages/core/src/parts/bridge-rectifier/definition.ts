import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition } from "../types.js";
import { renderDiscreteArtwork } from "../discreteArtwork.js";

// Independent junctions, no permanent copper connection across the bridge.
const junctions = [["AC1", "POS"], ["AC2", "POS"], ["NEG", "AC1"], ["NEG", "AC2"]] as const;
const source = "https://www.vishay.com/docs/88769/w005g.pdf";
export const definition: ComponentDefinition = {
  kind: "bridge-rectifier", label: "Bridge rectifier", category: "active", icon: PART_ICONS.diode,
  frameless: true, terminals: { fixed: true }, pinPitch: 32,
  measure: () => ({ width: 152, height: 106 }),
  defaultPins: {
    left: [{ id: "AC1", label: "~1", role: "other" }, { id: "AC2", label: "~2", role: "other" }],
    right: [{ id: "POS", label: "+", role: "other" }, { id: "NEG", label: "−", role: "other" }],
  },
  simulation: {
    connections: () => junctions,
    stamp({ voltage, iteration, numberProp, resistor, diode }) {
      const drop = numberProp("forwardVoltageV", 0.7);
      for (const [a, b] of junctions) {
        if (iteration && voltage(a) - voltage(b) >= drop - 0.01) diode(a, b, drop, 0.1);
        else resistor(a, b, 1e8);
      }
    },
  },
  power: { support: { scope: "dc", sources: [source],
    detail: "Four-junction DC approximation with a configurable drop per diode. No AC waveform, reverse breakdown or surge rating." } },
  mechanical: { model: "box", width: 10, depth: 10, height: 6, accuracy: "estimated", source },
  renderGlyph: (pb, theme) => renderDiscreteArtwork(pb, theme, ({ cx, cy }) =>
    `<g transform="translate(${cx} ${cy})" data-package="diode-bridge">
      <circle r="33" fill="#242d38" stroke="#99a4b2" stroke-width="2"/>
      <path d="M-22 -14q3 -4 6 0t6 0 M-22 14q3 -4 6 0t6 0 M12 -14h11 M17.5 -19.5v11 M12 14h11"
        stroke="#dbeafe" fill="none" stroke-width="2"/>
      <path d="M-11 0h22 M-3 -5L4 0L-3 5Z M4 -5v10" stroke="#e4c98a" fill="#e4c98a"/>
    </g>`),
  templates: [{
    templateId: "bridge-rectifier", category: "active", label: "Full-wave bridge rectifier",
    shortDesc: "Four diodes · two DC input polarities",
    searchTerms: ["full wave", "diode bridge", "Graetz", "AC DC", "single phase"],
    spec: { name: "Diode bridge", kind: "bridge-rectifier" },
  }],
  guide: {
    kind: "bridge-rectifier", title: "Single-phase bridge", designator: "BR", category: "active",
    summary: "The two conducting diodes route either input polarity to the same output polarity.",
    howItWorks: "Use a low-voltage DC source across the two ~ inputs. Each conducting junction uses the selected forward drop plus 0.1 Ω in the static model.",
    pinGuide: [
      { pin: "AC1 / AC2", cue: "Logical inputs marked ~. Verify terminal order on the component." },
      { pin: "POS / NEG", cue: "Connect a load between + and −. The negative output is separate from the input return." },
    ],
    tips: ["DC checks omit ripple, peak currents, breakdown and thermal limits. The package and forward drop are representative."],
    properties: [{ key: "forwardVoltageV", label: "Drop per diode", unit: "V", type: "number", min: 0.1, max: 2, step: 0.01, defaultValue: 0.7 }],
  },
};
