import { PART_ICONS } from "../iconCatalog.js";
import { renderDiscreteArtwork } from "../discreteArtwork.js";
import type { ComponentDefinition } from "../types.js";

const reason = "Optical wiring reference. Light levels, IR decoding, collector current and supply draw are unknown.";
export const optical: ComponentDefinition = {
  kind: "optical-sensor", label: "Optical sensor", category: "sensor", icon: PART_ICONS.sensor,
  modelSource: "sensor/optical.ts",
  frameless: true, terminals: { fixed: true }, pinPitch: 28, measure: () => ({ width: 132, height: 102 }),
  power: { support: { scope: "reference", detail: reason }, profile: { version: 1, kind: "reference", reason } },
  templates: [
    { templateId: "vishay/tsop38238", manufacturer: "Vishay", datasheetUrl: "https://www.vishay.com/docs/82491/tsop382.pdf",
      category: "sensor", label: "TSOP38238 IR receiver", shortDesc: "38 kHz remote control · pin reference",
      searchTerms: ["infrared remote 38khz"], spec: { kind: "optical-sensor", name: "TSOP38238",
        pins: { bottom: [{ id: "OUT", role: "other", row: "1" }, { id: "GND", role: "gnd", row: "2" },
          { id: "VS", role: "power_vcc", row: "3" }] } } },
    { templateId: "vishay/tept4400", manufacturer: "Vishay", datasheetUrl: "https://www.vishay.com/docs/81341/tept4400.pdf",
      category: "sensor", label: "TEPT4400 phototransistor", shortDesc: "Ambient light · NPN · logical C and E leads",
      searchTerms: ["photo transistor light sensor"], spec: { kind: "optical-sensor", name: "TEPT4400",
        pins: { bottom: [{ id: "C", role: "other", note: "Collector" }, { id: "E", role: "other", note: "Emitter" }] } } },
  ],
  mechanical: b => b.pins.length === 3 ? { model: "box", width: 6, depth: 5, height: 7 } :
    { model: "led", width: 3, depth: 3, height: 5 },
  guide: { kind: "optical-sensor", title: "Optical sensing", designator: "U", category: "active",
    summary: reason, howItWorks: "A phototransistor responds to incident light. The receiver decodes modulated IR into a logic signal.",
    pinGuide: [{ pin: "OUT / GND / VS", cue: "Receiver output, return and supply (pins 1–3)." },
      { pin: "C / E", cue: "Phototransistor collector and emitter. Check the lead drawing for orientation." }],
    tips: ["Verify operating conditions, bias or supply filtering and the package drawing in the data sheet."], properties: [] },
  renderGlyph: (pb, theme) => renderDiscreteArtwork(pb, theme, ({ pins, cx, cy }) => {
    const receiver = pins.length === 3;
    const leads = pins.map((p,i) => `<path d="M ${p.x} ${p.y} V ${cy+21} L ${cx+(i-(pins.length-1)/2)*12} ${cy+6} v-12" stroke="#94a3b8" stroke-width="3" fill="none"/>`).join("");
    return leads + `<g transform="translate(${cx} ${cy - 11})">
      ${receiver ? '<rect x="-21" y="-23" width="42" height="44" rx="4" fill="#242633" stroke="#64748b"/>' : ""}
      <circle r="15" fill="${receiver ? "#111521" : "#a6cdd2"}" stroke="#64748b"/>
      <circle cx="-5" cy="-6" r="5" fill="#fff" opacity=".55"/>
    </g>`;
  }, { drawLeads: false, labelAbove: true }),
};
