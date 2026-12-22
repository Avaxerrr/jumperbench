import { PART_ICONS } from "../iconCatalog.js";
import { simulation } from "./simulation.js";
import type { ComponentDefinition } from "../types.js";
import { definition as button } from "../button/definition.js";
export const definition: ComponentDefinition = {
    icon: PART_ICONS.switch,
    kind: "switch", label: "Switch", category: "passive",
    mechanical: board => board.catalogId === "switch-tilt" ?
      { model: "box", width: 6, depth: 6, height: 12, accuracy: "estimated" } : undefined,
    simulation,
    power: { connections: (board, input) => simulation.continuity?.(board, input) ?? [], shortConnections: (board, input) => simulation.continuity?.(board, input) ?? [] },
    frameless: false,
    defaultPins: { left: [{ id: "A", label: "A", role: "other" }], right: [{ id: "B", label: "B", role: "other" }] },
    terminals: { fixed: true },
    guide: { ...button.guide!, kind: "switch", title: "Mechanical contacts", summary: "Static contact model: SPST or COM/NO/NC changeover. Toggle the switch control to actuate.",
      howItWorks: "SPDT rests on COM–NC and actuates to COM–NO. Logical terminal names are a circuit symbol, not a universal product pin numbering.",
      tips: ["No contact bounce, timing, arc, coil or mechanical travel is simulated. Check the exact hardware's terminal diagram and ratings."],
    },
    templates: [
      { templateId: "switch-spst", category: "passive", label: "SPST toggle switch", shortDesc: "Two logical contacts · static open/closed model", spec: { name: "SPST switch", kind: "switch", props: { switchAction: "latching" } } },
      { templateId: "switch-tilt", category: "sensor", label: "Ball tilt switch", shortDesc: "Two contacts · manually toggle the tilted state",
        searchTerms: ["orientation inclination tilt sensor"], spec: { name: "Tilt switch", kind: "switch", props: { switchAction: "latching" } } },
      ...["SPDT changeover", "SPDT limit"].map((label, i) => ({ templateId: i ? "switch-limit-spdt" : "switch-spdt", category: "passive" as const, label: `${label} switch`, shortDesc: "COM/NO/NC · static changeover contacts", spec: { name: `${label} switch`, kind: "switch", pins: {
        left: [{ id: "COM", label: "COM", role: "other" as const }], right: [{ id: "NC", label: "NC", role: "other" as const }, { id: "NO", label: "NO", role: "other" as const }],
      } } })),
      { templateId: "switch-reed", category: "sensor", label: "Normally open reed switch", shortDesc: "Two logical contacts · toggle models magnetic actuation", spec: { name: "Reed contact", kind: "switch" } },
    ],
    controls: { switch: true },
};
