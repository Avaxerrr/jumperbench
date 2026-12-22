import { renderDiscreteArtwork } from "../discreteArtwork.js";
import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition } from "../types.js";

const reason = "Speaker wiring reference. No coil resistance, frequency response, audio output or amplifier load is simulated.";

export const definition: ComponentDefinition = {
  kind: "speaker", label: "Mini speaker", category: "actuator", icon: PART_ICONS.buzzer,
  frameless: true, terminals: { fixed: true },
  defaultPins: {
    left: [{ id: "POS", label: "+", role: "other" }],
    right: [{ id: "NEG", label: "−", role: "other" }],
  },
  power: { support: { scope: "reference", detail: reason }, profile: { version: 1, kind: "reference", reason } },
  measure: () => ({ width: 152, height: 98 }),
  mechanical: { model: "box", width: 28, depth: 28, height: 4.5, accuracy: "estimated" },
  renderGlyph: (pb, theme) => renderDiscreteArtwork(pb, theme, ({ cx, cy, bodyBorder }) =>
    `<g transform="translate(${cx} ${cy})" data-speaker="true">
      <circle r="32" fill="#b6bec8" stroke="${bodyBorder}"/>
      <circle r="28" fill="#171c25" stroke="#525c69" stroke-width="2"/>
      <circle r="22" fill="#414750" stroke="#080e1a" stroke-width="3"/>
      <circle r="10" fill="#171c25" stroke="#707886"/>
      <path d="M-6 -3q3 -6 10 -3" stroke="#929cab" fill="none" stroke-width="2"/>
      <path d="M-44 0h10m-5 -5v10" stroke="#e43a4d" stroke-width="2.5"/>
      <path d="M34 0h10" stroke="${bodyBorder}" stroke-width="2.5"/>
    </g>`),
  templates: [{
    templateId: "speaker", label: "Mini speaker", category: "actuator",
    shortDesc: "8 Ω · 0.25 W rated · editable wiring reference",
    searchTerms: ["audio", "loudspeaker", "voice coil", "kit", "8 ohm"],
    spec: { kind: "speaker", name: "Speaker", value: "8 Ω", props: { impedanceOhm: 8, ratedW: 0.25 } },
  }],
  guide: {
    kind: "speaker", title: "Mini loudspeaker", designator: "SPK", category: "electromechanical",
    summary: reason, howItWorks: "An audio amplifier drives a moving coil. Match the nominal impedance and rated power to the amplifier.",
    pinGuide: [{ pin: "POS / NEG", cue: "Connect to the marked pair of speaker outputs. Check the amplifier documentation before grounding either output." }],
    tips: ["The marked impedance is an AC specification. Record the rated power separately from the maximum input power."],
    properties: [
      { key: "impedanceOhm", label: "Nominal impedance", type: "number", unit: "Ω", min: 0.1, step: 0.1, defaultValue: 8 },
      { key: "ratedW", label: "Rated power", type: "number", unit: "W", min: 0.01, step: 0.01, defaultValue: 0.25 },
    ],
  },
  formatValue: props => props.impedanceOhm + " Ω",
};
