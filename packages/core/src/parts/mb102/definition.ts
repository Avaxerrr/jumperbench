import type { ComponentDefinition } from "../types.js";
import { PART_ICONS } from "../iconCatalog.js";

const source = "https://www.handsontec.com/dataspecs/mb102-ps.pdf";
const reason = "MB102 wiring reference with passive jumper and return paths. No converter voltages, USB behavior, current capacity or thermal operation are simulated.";
const options = [{ value: "off", label: "Disconnected" }, { value: "3v3", label: "3.3 V" }, { value: "5v", label: "5 V" }];

export const definition: ComponentDefinition = {
  kind: "mb102", label: "Breadboard power supply", category: "power", icon: PART_ICONS.psu,
  terminals: { fixed: true },
  defaultPins: {
    left: [
      { id: "DC_IN", label: "DC in", role: "barrel_power", voltage: "6.5V-12V" },
      { id: "GND", label: "GND", role: "gnd" },
      { id: "V5", label: "5V", role: "other", voltage: "5V" },
      { id: "V3V3", label: "3V3", role: "other", voltage: "3.3V" },
    ],
    right: [
      { id: "RAIL1", label: "Rail 1 +", role: "other" }, { id: "G1", label: "Rail 1 −", role: "gnd" },
      { id: "RAIL2", label: "Rail 2 +", role: "other" }, { id: "G2", label: "Rail 2 −", role: "gnd" },
    ],
  },
  bonds(board) {
    const pairs: [string, string][] = [["GND", "G1"], ["GND", "G2"]];
    for (const n of [1, 2]) {
      const selected = board.props?.["jumper" + n] ?? "off";
      if (selected === "5v" || selected === "3v3") pairs.push(["RAIL" + n, selected === "5v" ? "V5" : "V3V3"]);
    }
    const pins = new Set(board.pins.map(p => p.id));
    return pairs.filter(([a, b]) => pins.has(a) && pins.has(b));
  },
  power: {
    support: { scope: "reference", detail: reason, sources: [source] },
    profile: { version: 1, kind: "reference", reason, evidence: { basis: "documented", source,
      conditions: "Representative MB102 contacts only. Both jumpers start disconnected, independent of the actual board." } },
  },
  mechanical: { model: "module", width: 53, depth: 35, height: 15, accuracy: "estimated", source },
  renderInlineGlyph(board, cx, cy) {
    const jumpers = [1, 2].map(n => {
      const selection = board.props?.["jumper" + n];
      const left = selection === "5v" ? -11 : selection === "3v3" ? 1 : -5;
      return `<g transform="translate(${n === 1 ? -16 : 16} 0)">
        <path d="M-9 0h18" stroke="#bda063" stroke-width="5" stroke-dasharray="3 3"/>
        <rect x="${left}" y="-5" width="10" height="10" rx="2" fill="#fbbc26" stroke="#bd8510"/></g>`;
    }).join("");
    return `<g transform="translate(${cx} ${cy})" data-package="mb102">${jumpers}</g>`;
  },
  templates: [{
    templateId: "mb102-breadboard-supply", category: "power", label: "MB102 breadboard supply",
    searchTerms: ["breadboard power module", "dual rail", "3.3V 5V", "YwRobot", "prototyping", "jumper"],
    shortDesc: "Two selectable rails · jumper continuity only",
    spec: { name: "MB102", subtitle: "Breadboard rail jumpers", kind: "mb102", color: "#374151" },
  }],
  guide: {
    kind: "mb102", title: "MB102 rail jumpers", designator: "PS", category: "power",
    summary: "Two independent jumpers route the 5 V or 3.3 V header to breadboard contacts.",
    howItWorks: reason,
    pinGuide: [
      { pin: "DC_IN / GND", cue: "Logical DC barrel input and shared ground. USB and the input switch are omitted." },
      { pin: "V5 / V3V3", cue: "One contact per fixed header rail. Duplicate contacts are collapsed." },
      { pin: "RAIL1 / RAIL2", cue: "Assign each rail separately and verify breadboard polarity against the real module." },
    ],
    tips: ["Inspect jumper positions on your unit. Both returns remain grounded when the positive outputs are disconnected."],
    properties: [1, 2].map(n => ({ key: "jumper" + n, label: "Rail " + n + " jumper", type: "select", options, defaultValue: "off" })),
  },
};
