import { pin } from "../../database/types.js";
import type { NormalizedBoard } from "../../schema.js";
import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition, ComponentTemplate } from "../types.js";
import { renderArtwork } from "./artwork.js";
import { simulation } from "./simulation.js";

// Kingbright package drawings, page 1. The single-digit COM contacts share copper.
// The four digit selects are independent and all digits share the segment bus.
const single = ["E", "D", "COM3", "C", "DP", "B", "A", "COM8", "F", "G"];
const quad = ["E", "D", "DP", "C", "G", "DIG4", "B", "DIG3", "DIG2", "F", "A", "DIG1"];
const sheet = (name: string) => "https://www.kingbrightusa.com/images/catalog/" +
  (name.startsWith("S") ? "SPEC" : "spec") + "/" + name + ".pdf";

function display(name: string): ComponentTemplate {
  const one = name.startsWith("S");
  const ids = one ? single : quad;
  const common = name[1] === "A" ? "anode" : "cathode";
  const contacts = ids.map((id, i) => {
    const row = String(i + 1);
    return pin(id, id.replace("DIG", "D"), { role: "other", row, aliases: ["PIN" + row],
      note: id.startsWith("COM") ? "Shared " + common + " on pins 3 and 8."
        : id.startsWith("DIG") ? "Digit " + id.slice(-1) + " common " + common + ". Count digits from the left."
        : id === "DP" ? "Decimal point bus." : "Segment " + id + "." });
  });
  const count = one ? "1 digit" : "4 digit";
  return {
    templateId: "kingbright/" + name.toLowerCase(), label: name + " · " + count + " 7-segment",
    manufacturer: "Kingbright", category: "display", datasheetUrl: sheet(name),
    shortDesc: "Common " + common + " · 0.56″ red · bare display",
    searchTerms: ["seven segment", "7 segment", "7seg", "seven-segment", "numeric LED", one ? "single digit" : "four digit", "breadboard"],
    spec: { kind: "seven-segment", name, props: { common },
      pins: { bottom: contacts.slice(0, ids.length / 2), top: contacts.slice(ids.length / 2).reverse() } },
  };
}

const templates = ["SC56-11EWA", "SA56-11EWA", "CC56-12EWA", "CA56-12EWA"].map(display);
const isQuad = (board: NormalizedBoard) => board.pins.some(p => p.id === "DIG1");
export const definition: ComponentDefinition = {
  kind: "seven-segment", category: "display", label: "Seven-segment LED display", icon: PART_ICONS.display,
  templates, terminals: { fixed: true }, frameless: true, pinPitch: 34, renderGlyph: renderArtwork,
  measure: board => ({ width: isQuad(board) ? 244 : 196, height: 146 }),
  mechanical: board => {
    const four = isQuad(board);
    const source = templates.find(t => t.templateId === board.catalogId)?.datasheetUrl;
    return { model: "box", width: four ? 50.3 : 12.7, depth: four ? 19 : 19.05, height: four ? 8.1 : 8,
      accuracy: source ? "manufacturer" : "estimated", source };
  },
  bonds: board => board.pins.some(p => p.id === "COM3") && board.pins.some(p => p.id === "COM8") ? [["COM3", "COM8"]] : [],
  simulation,
  power: { support: { scope: "dc", detail: "Static segment DC approximation with independent digit selects. No multiplex timing or optical brightness prediction." } },
  guide: { kind: "seven-segment", title: "Bare seven-segment display", designator: "DS", category: "active",
    summary: "Red LED segments and decimal points with one common electrode per digit.",
    howItWorks: "Use current limiting on each segment. The model evaluates a static drive pattern with a piecewise linear approximation around 1.9 V at 10 mA.",
    pinGuide: [
      { pin: "A–G, DP", cue: "Segment and decimal point lines are shared across the four digits." },
      { pin: "COM3, COM8", cue: "Single digit only. Both pins connect to the same electrode." },
      { pin: "DIG1–DIG4", cue: "Individual digit selects from left to right. Common cathode sinks current. Common anode supplies it." },
    ],
    tips: ["Check each digit driver's total load. The drawing shows segment locations, not a live numeric readout."],
    properties: [] },
};
