import { pin } from "../../database/types.js";
import { PART_ICONS } from "../iconCatalog.js";
import { escapeXml } from "../../silhouettes/helpers.js";
import { redSegments } from "../seven-segment/simulation.js";
import type { ComponentDefinition } from "../types.js";

const datasheetUrl = "https://www.kingbrightusa.com/images/catalog/SPEC/DC10EWA.pdf";
const bars = Array.from({ length: 10 }, (_, i) => i + 1);
const paths = bars.map(n => ["A" + n, "K" + n] as const);
const contacts = {
  bottom: bars.map(n => pin("A" + n, "A" + n, { role: "other", row: String(n), aliases: ["PIN" + n], note: "Anode of segment " + n })),
  top: bars.map(n => pin("K" + n, "K" + n, { role: "other", row: String(21 - n), aliases: ["PIN" + (21 - n)], note: "Cathode of segment " + n })),
};

export const definition: ComponentDefinition = {
  kind: "led-bar", label: "LED bar graph", category: "display", icon: PART_ICONS.display,
  frameless: true, pinPitch: 30, measure: () => ({ width: 320, height: 130 }),
  terminals: { fixed: true }, defaultPins: contacts,
  mechanical: { model: "box", width: 25.4, depth: 10.16, height: 8, accuracy: "manufacturer", source: datasheetUrl },
  templates: [{
    templateId: "kingbright/dc10ewa", category: "display", manufacturer: "Kingbright", datasheetUrl,
    label: "DC10EWA · 10-segment LED bar graph", shortDesc: "Red · individual anodes and cathodes",
    searchTerms: ["LED bargraph", "10 segment", "level indicator", "breadboard"],
    spec: { kind: "led-bar", name: "DC10EWA" },
  }],
  power: { support: { scope: "dc", detail: "Independent LED channels modeled at steady state. No internal driver or scanning logic.", sources: [datasheetUrl] } },
  simulation: redSegments(board => {
    const ids = new Set(board.pins.map(p => p.id));
    return paths.filter(([a, k]) => ids.has(a) && ids.has(k));
  }),
  renderGlyph({ board, rect, pins }) {
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    const leads = pins.map(p => `M${p.x} ${p.y}V${cy}`).join(" ");
    const barsSvg = pins.filter(p => p.pin.side === "bottom").map(p =>
      `<rect x="${p.x - 10}" y="${cy - 33}" width="20" height="56" rx="2" fill="#a44740" stroke="#e2e8f0"/>`).join("");
    const name = board.name.length > 36 ? board.name.slice(0, 35) + "…" : board.name;
    return `<path d="${leads}" stroke="#64748b" fill="none" stroke-width="3" />
      <rect data-display-bars="10" x="${rect.x + 6}" y="${cy - 42}" width="${rect.width - 12}" height="84" rx="4" fill="#242832" stroke="#8094a9"/>
      ${barsSvg}
      <text x="${cx}" y="${cy + 37}" font-size="10" text-anchor="middle" fill="#e2e8f0">${escapeXml(name)}</text>`;
  },
  guide: { kind: "led-bar", title: "DC10EWA LED bar graph", designator: "DS", category: "active",
    summary: "Ten separate red LEDs in a single package.",
    howItWorks: "Each bar has an anode and cathode. The DC model estimates total LED demand for a static pattern.",
    pinGuide: [{ pin: "A1–A10", cue: "Pins 1–10 run left to right along the anode mark side." },
      { pin: "K1–K10", cue: "Cathodes run from pin 20 to pin 11 in the same direction." }],
    tips: ["Provide a current limit per channel. The drawing shows all segment positions."], properties: [] },
};
