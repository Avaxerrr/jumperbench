import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition } from "../types.js";

const taps = [1, 2, 3, 4];
const nets = taps.flatMap(n => [["VBAT", "V" + n], ["GND", "G" + n]] as const);

export const definition: ComponentDefinition = {
  kind: "pdb", category: "power", label: "Power distribution board", icon: PART_ICONS.rail,
  terminals: { fixed: true },
  defaultPins: {
    left: [{ id: "VBAT", label: "BAT+", role: "power_vin" }, { id: "GND", label: "BAT−", role: "gnd" }],
    right: taps.flatMap(n => [
      { id: "V" + n, label: n + "+", role: "power_vcc" as const },
      { id: "G" + n, label: n + "−", role: "gnd" as const },
    ]),
  },
  bonds: board => {
    const contacts = new Set(board.pins.map(pin => pin.id));
    return nets.filter(([a, b]) => contacts.has(a) && contacts.has(b));
  },
  // All paths are declared as physical bonds, including ground. No regulator,
  // measurement load, independent supply or simulated current rating.
  simulation: { connections: () => [], stamp() {} },
  renderInlineGlyph: (_, cx, cy) => `<g transform="translate(${cx} ${cy})" data-package="pdb">
    <rect x="-27" y="-13" width="54" height="26" rx="4" fill="#132f31" stroke="#6d968d"/>
    <path d="M-20 -5H20 M-20 5H20" stroke="#db9854" stroke-width="3"/>
    ${[-18, -6, 6, 18].map(x => `<path d="M${x} -5v0 M${x} 5v0" stroke="#f9d889" stroke-width="6" stroke-linecap="round"/>`).join("")}
  </g>`,
  power: { support: { scope: "dc", detail: "Two independent ideal buses distribute raw supply and return. No conversion, losses, fusing or current capacity is modeled." } },
  mechanical: { model: "module", width: 36, depth: 36, height: 2, accuracy: "estimated" },
  templates: [{
    templateId: "pdb-quad", category: "power", label: "Power distribution board (PDB)",
    shortDesc: "Four raw output pairs · separate positive and return buses",
    searchTerms: ["quadcopter", "drone", "FPV", "robotics", "power splitter", "ESC distribution"],
    spec: { kind: "pdb", name: "PDB", subtitle: "Four outputs · raw pack voltage", color: "#204237" },
  }],
  guide: {
    kind: "pdb", title: "Passive power distribution board", category: "power", designator: "PDB",
    summary: "One input pair fans out to four output pairs at the same voltage.",
    howItWorks: "The two copper buses use ideal connections. Every positive pad shares VBAT and every return pad shares GND.",
    pinGuide: [
      { pin: "VBAT / GND", cue: "Supply and common return." },
      { pin: "V1–V4 / G1–G4", cue: "Unregulated supply and return for each branch." },
    ],
    tips: ["This layout omits any onboard BEC, current sensor, fuse and distribution losses. Check actual PCB and wiring ratings."],
    properties: [],
  },
};
