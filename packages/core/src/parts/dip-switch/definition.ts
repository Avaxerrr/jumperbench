import type { NormalizedBoard } from "../../schema.js";
import { renderDiscreteArtwork } from "../discreteArtwork.js";
import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition } from "../types.js";

const pitch = 20;
const closed = (board: NormalizedBoard, n: number) => board.props?.["switch" + n] === "on";

function bank(count: 4 | 8): ComponentDefinition {
  const kind = "dip-switch-" + count;
  const label = count + "-position DIP switch";
  const rows = Array.from({ length: count }, (_, i) => i + 1);
  const contacts = (side: string) => rows.map(n => ({ id: side + n, label: side + n, role: "other" as const }));
  return {
    kind, label, category: "passive", icon: PART_ICONS.switch,
    modelSource: "dip-switch/definition.ts",
    frameless: true, pinPitch: pitch, terminals: { fixed: true },
    defaultPins: { left: contacts("A"), right: contacts("B") },
    bonds: board => {
      const ids = new Set(board.pins.map(pin => pin.id));
      return rows.filter(n => closed(board, n) && ids.has("A" + n) && ids.has("B" + n))
        .map(n => ["A" + n, "B" + n] as const);
    },
    simulation: { connections: () => [], stamp: () => {}, continuity: () => [] },
    power: { support: { scope: "passive-only", detail: "Independent ideal contacts set by the saved switch positions." } },
    measure: () => ({ width: 132, height: count * pitch + 38 }),
    mechanical: { model: "box", width: 10, depth: count * 2.54 + 1, height: 6, accuracy: "estimated" },
    renderGlyph: (pb, theme) => renderDiscreteArtwork(pb, theme, ({ board, cx, cy, bodyBorder }) => {
      const h = count * pitch + 6;
      return `<g transform="translate(${cx} ${cy})" data-dip-switch="${count}">
        <rect x="-37" y="${-h / 2}" width="74" height="${h}" rx="4" fill="#b52732" stroke="${bodyBorder}"/>
        ${rows.map(n => {
          const on = closed(board, n);
          return `<g transform="translate(0 ${(n - (count + 1) / 2) * pitch})" data-position="${n}" data-closed="${on}">
            <rect x="-18" y="-7" width="32" height="14" fill="#5a1825" rx="2"/>
            <rect x="${on ? 0 : -17}" y="-6" width="13" height="12" rx="1" fill="#f8fafc"/>
            <text x="-27" y="4" fill="white" font-size="11" text-anchor="middle">${n}</text>
            <text x="25" y="3" fill="white" font-size="8" text-anchor="middle">${on ? "ON" : "OFF"}</text>
          </g>`;
        }).join("")}
      </g>`;
    }),
    templates: [{
      templateId: kind, category: "passive", label, shortDesc: count + " independent SPST contacts",
      searchTerms: ["slide", "SPST", "DIP switch", "switch bank", "kit"],
      spec: { name: "DIP " + count, kind },
    }],
    guide: {
      kind, title: label, designator: "SW", category: "electromechanical",
      summary: "Set each switch separately. All positions start open.",
      howItWorks: "ON connects the two pins of that row in the saved circuit. OFF opens the path. Other rows remain independent.",
      pinGuide: [{ pin: "A(n) / B(n)", cue: "Each pair belongs to one slider. Check the actual package for physical pin numbers." }],
      tips: ["Check the switch ratings separately. Contact resistance and bounce are omitted."],
      properties: rows.map(n => ({
        key: "switch" + n, label: "Switch " + n + " · A" + n + "–B" + n, type: "select", defaultValue: "off",
        options: [{ value: "off", label: "OFF · open" }, { value: "on", label: "ON · closed" }],
      })),
    },
  };
}

export const definition = bank(4);
export const eightPosition = bank(8);
