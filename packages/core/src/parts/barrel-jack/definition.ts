import { PART_ICONS } from "../iconCatalog.js";
import { renderDiscreteArtwork } from "../discreteArtwork.js";
import type { ComponentDefinition, ComponentTemplate } from "../types.js";
import type { NormalizedBoard, BoardSpec } from "../../schema.js";

const pins = (switched: boolean): BoardSpec["pins"] => ({
  left: [{ id: "DC_IN", label: "Plug", role: "barrel_power", aliases: ["BARREL"],
    note: "Bundled plug input. Connect a barrel supply here." }],
  right: [
    { id: "CENTER", label: "+", role: "power_vin", aliases: ["TIP", "POS"], note: "Center contact (positive in this preset)" },
    { id: "SLEEVE", label: "−", role: "gnd", aliases: ["GND", "NEG"], note: "Outer sleeve and cable return" },
    ...(switched ? [{ id: "NC", label: "NC", role: "other" as const, note: "Connected to sleeve only with the plug removed" }] : []),
  ],
});
const inserted = (board: NormalizedBoard) => board.props?.plug !== "out";
const templates: ComponentTemplate[] = [2.1, 2.5].flatMap(size => [false, true].map(switched => {
  const value = `5.5 × ${size} mm`;
  return {
    templateId: `barrel-jack-55${size * 10}${switched ? "-switched" : ""}`,
    category: "connector" as const, label: `DC barrel jack ${value}${switched ? " switched" : ""}`,
    shortDesc: switched ? "Center positive · switched sleeve, 3 solder tabs" : "Center positive · 2 solder tabs",
    searchTerms: ["dc input socket female power adapter coaxial", `5.5x${size}`, switched ? "3 pin" : "2 pin"],
    spec: { kind: "barrel-jack", name: switched ? "Switched jack" : "DC jack", value, pins: pins(switched),
      props: { innerMm: size, outerMm: 5.5, plug: "in" } },
  };
}));
export const definition: ComponentDefinition = {
  kind: "barrel-jack", label: "DC input jack", category: "connector", icon: PART_ICONS.connector,
  defaultPins: pins(false), terminals: { fixed: true }, templates,
  mechanical: { model: "barrel-jack", width: 14, depth: 9, height: 11 },
  frameless: true, pinPitch: 24, measure: () => ({ width: 154, height: 106 }),
  bonds(board) {
    const pair = inserted(board) ? ["DC_IN", "CENTER"] as const : ["SLEEVE", "NC"] as const;
    return pair.every(id => board.pins.some(p => p.id === id)) ? [pair] : [];
  },
  power: {
    returnPin: board => inserted(board) && board.pins.some(p => p.id === "SLEEVE") ? "SLEEVE" : null,
    support: { scope: "dc", detail: "Ideal center-positive plug and sleeve contacts. No regulation, contact resistance or current rating." },
  },
  // Permanent pairs for each selected plug state are stamped by the shared bond solver.
  simulation: { connections: () => [], stamp() {}, continuity: () => [] },
  formatValue: props => `${props.outerMm} × ${props.innerMm} mm`,
  guide: {
    kind: "barrel-jack", title: "DC barrel input", category: "electromechanical", designator: "J",
    summary: "A passive center-positive socket. An external supply sets the voltage.",
    howItWorks: "The Plug port carries both contacts of a barrel cable. Removing the plug disconnects both and closes the optional sleeve switch.",
    pinGuide: [{ pin: "Plug", cue: "Connect the bench PSU barrel output here." },
      { pin: "CENTER / SLEEVE", cue: "Center positive and outer return. Verify polarity and tab positions on your hardware." },
      { pin: "NC", cue: "Only on the switched version. Check which contact your socket switches." }],
    tips: ["Check the input voltage at the receiving board. The jack does not convert voltage.",
      "Plug diameter is independent of case and mounting dimensions. Measure those in 3D Layout."],
    properties: [
      { key: "plug", type: "select", label: "Plug state", defaultValue: "in", options: [{ value: "in", label: "Inserted" }, { value: "out", label: "Removed" }] },
      { key: "outerMm", type: "number", label: "Plug outside diameter", unit: "mm", min: .1, max: 20, step: .1, defaultValue: 5.5 },
      { key: "innerMm", type: "number", label: "Plug inside diameter", unit: "mm", min: .1, max: 20, step: .1, defaultValue: 2.1 },
    ],
  },
  renderGlyph: (pb, theme) => renderDiscreteArtwork(pb, theme, ({ cx, cy, pins, leadOuter }) => {
    const legs = pins.map(p => `<path d="M ${p.x} ${p.y} H ${cx}" stroke="${leadOuter}" stroke-width="4"/>`).join("");
    return legs + `<g data-physical-package="dc-jack" transform="translate(${cx} ${cy})">
      <rect x="-28" y="-28" width="61" height="56" rx="5" fill="url(#jb-ic-pkg)" stroke="#64748b"/>
      <rect x="-32" y="-26" width="49" height="52" rx="6" fill="#29313c" stroke="#64748b"/>
      <circle cx="-8" cy="0" r="19" fill="#0b111a" stroke="url(#jb-metal-v)" stroke-width="3"/>
      <circle cx="-8" cy="0" r="6" fill="url(#jb-metal-h)" stroke="#d3d9de"/>
      <path d="M22 -19h6 M22 19h6" stroke="#b7c4d4" stroke-width="3"/>
    </g>`;
  }, { drawLeads: false }),
};
