import { PART_ICONS } from "../iconCatalog.js";
import { renderInlineArtwork } from "./inlineArtwork.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    icon: PART_ICONS.actuator,
    kind: "actuator", label: "Actuator / Relay", category: "actuator",
    renderInlineGlyph: renderInlineArtwork,
    frameless: false,
    templates: [{
            templateId: "driver-l298n",
            searchTerms: ["robotics"],
            category: "actuator",
            label: "L298N Motor Driver",
            shortDesc: "ST · Dual H-Bridge DC/Stepper driver (2A)",
            spec: {
                template: "st/l298n-motor-driver",
                kind: "actuator",
            },
        },
        {
            templateId: "actuator-relay-1ch",
            category: "actuator",
            label: "1-Ch 5V Relay Module",
            shortDesc: "Songle · SRD-05VDC 10A isolated switch",
            spec: {
                template: "songle/relay-1ch-5v",
                kind: "actuator",
            },
        }],
};
