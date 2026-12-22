import { pin } from "../../database/types.js";
import { currentSense, flightTerms, ground } from "../flight-controller/stack.js";
import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition } from "../types.js";
import { batteryPads, command, phases, quadPhases } from "./contacts.js";

const single = {
  left: [...batteryPads, pin("SIG", "Signal", { role: "pwm" }), ground()],
  right: phases(),
};
const quad = {
  left: [...batteryPads, ground(), ...[1, 2, 3, 4].map(n => command(n)), currentSense],
  right: quadPhases,
};
const reason = "Generic ESC wiring. Common battery and signal return assumed. No BEC, switching, power consumption or motor performance model.";

export const definition: ComponentDefinition = {
  kind: "esc", label: "Electronic speed controller", category: "module", icon: PART_ICONS.module,
  terminals: { fixed: true }, defaultPins: single, firmwareExport: false,
  power: { support: { scope: "reference", detail: reason }, profile: { version: 1, kind: "reference", reason } },
  bonds: board => ["BAT_NEG", "GND"].every(id => board.pins.some(p => p.id === id)) ? [["BAT_NEG", "GND"]] : [],
  mechanical: board => board.pins.some(p => p.id === "U4")
    ? { model: "module", width: 40, depth: 40, height: 8, accuracy: "estimated" }
    : { model: "module", width: 16, depth: 30, height: 6, accuracy: "estimated" },
  renderInlineGlyph: (board, cx, cy) => {
    const quad = board.pins.some(p => p.id === "U4");
    const bank = (x: number) => [-10, 0, 10].map(y =>
      `<rect x="${x}" y="${y - 4}" rx="1" width="10" height="8" fill="#191c24" stroke="#89909e"/>`).join("");
    return `<g transform="translate(${cx} ${cy})" data-esc="true">
      ${bank(-20)}${bank(10)}<rect x="-6" y="-6" width="12" height="12" fill="#15181f" stroke="#adb2b9"/>
      <path d="M-6 -11h12 M-6 11h12" stroke="#dcb366" stroke-width="4"/>
      ${quad ? bank(-33) + bank(23) : ""}
    </g>`;
  },
  templates: [
    { templateId: "esc-single", category: "module", label: "Single ESC (brushless)",
      shortDesc: "Generic single-channel electronic speed controller", searchTerms: [...flightTerms, "BLDC"],
      spec: { name: "Single ESC", kind: "esc", visual: "module-overview", color: "#233642", pins: single } },
    { templateId: "esc-4in1", category: "module", label: "4-in-1 ESC (brushless)",
      shortDesc: "Generic quad electronic speed controller with current sense", searchTerms: [...flightTerms, "BLDC", "4in1"],
      spec: { name: "4-in-1 ESC", kind: "esc", visual: "module-overview", color: "#233642", pins: quad } },
  ],
  guide: {
    kind: "esc", title: "Brushless ESC", designator: "ESC", category: "active",
    summary: "One control signal and three separate phase wires per motor.", howItWorks: reason,
    pinGuide: [
      { pin: "BAT+ / BAT−", cue: "Battery input. GND is the signal return on this non-isolated reference." },
      { pin: "SIG or S1…S4", cue: "One flight controller output per channel. Check protocol and levels." },
      { pin: "U / V / W", cue: "A triplet represents one motor. The letters are logical wire names." },
      { pin: "CUR", cue: "Optional analog current sense on the quad profile. Verify scaling on the real ESC." },
    ],
    tips: ["Choose a manufacturer record for a specific harness. Generic values below are annotations only."],
    properties: [
      { key: "ratedCurrent", label: "Continuous rating per channel", type: "text", defaultValue: "", placeholder: "e.g. 30 A" },
      { key: "batteryRange", label: "Battery range", type: "text", defaultValue: "", placeholder: "Check ESC datasheet" },
      { key: "protocol", label: "Command protocol", type: "text", defaultValue: "", placeholder: "e.g. DShot300" },
    ],
  },
};
