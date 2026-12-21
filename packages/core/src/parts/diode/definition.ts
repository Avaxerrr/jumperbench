import { PART_ICONS } from "../iconCatalog.js";
import { hasNamedPolarityPair } from "../terminals.js";
import { simulation } from "./simulation.js";
import { renderArtwork } from "./artwork.js";
import type { ComponentPropsMap } from "../propertyUtils.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    mechanical: { model: "diode", width: 6, depth: 2.5, height: 2.5 },
    icon: PART_ICONS.diode,
    kind: "diode", label: "Diode", category: "active",
    renderGlyph: renderArtwork,
    terminals: { fixed: true, canSwapPolarity: board => hasNamedPolarityPair(board) && Boolean(true) },
    simulation,
    frameless: true,
    defaultPins: {
        left: [{ id: "A", label: "A", role: "other" }],
        right: [{ id: "K", label: "K", role: "other" }],
    },
    templates: [{
            templateId: "diode-1n4007",
            category: "active",
            label: "Diode (1N4007)",
            shortDesc: "Rectifier / flyback diode",
            defaultValue: "1N4007",
            spec: {
                name: "Diode",
                kind: "diode",
                value: "1N4007",
                polarized: true,
                pins: {
                    left: [{ id: "A", label: "A (+)", role: "other", note: "Anode" }],
                    right: [{ id: "K", label: "K (-)", role: "other", note: "Cathode (silver stripe)" }],
                },
            },
        }],
    guide: {
        kind: "diode",
        title: "Rectifier / Flyback Diode",
        designator: "D",
        category: "passive",
        summary: "One-way electrical valve that conducts from Anode (A) to Cathode (K) and blocks reverse current. Essential for reverse-polarity and inductive flyback protection.",
        howItWorks: "Drops roughly 0.7V (silicon like 1N4007) or 0.3V (Schottky like 1N5819) when forward-biased. Placed backwards across relay/motor coils to absorb destructive back-EMF spikes.",
        pinGuide: [
            { pin: "Anode (A)", cue: "Plain black/glass end — current flows IN here." },
            { pin: "Cathode (K)", cue: "Marked by the silver/white ring band — current flows OUT here." },
        ],
        tips: [
            "For a flyback diode across a relay or DC motor, connect the silver band (Cathode) to the positive supply side.",
            "Use Schottky diodes (1N5819) when you need lower voltage drop (0.3V) on 3.3V/5V rails.",
        ],
        properties: [
            { key: "partNumber", label: "Part Number", type: "text", defaultValue: "1N4007", placeholder: "e.g. 1N4007, 1N4148, 1N5819" },
            { key: "forwardVoltageV", label: "Forward Drop (Vf)", unit: "V", type: "number", min: 0.1, max: 2.0, step: 0.1, defaultValue: 0.7 },
            { key: "maxReverseVoltageV", label: "Max Reverse Voltage", unit: "V", type: "number", min: 10, max: 1200, step: 10, defaultValue: 1000 },
            { key: "maxCurrentA", label: "Max Current (If)", unit: "A", type: "number", min: 0.1, max: 20, step: 0.1, defaultValue: 1 },
        ],
    },
    hydrateProps: (board): ComponentPropsMap => board.value ? { partNumber: board.value } : {},
    formatValue: (props, fallback) => typeof props.partNumber === "string" && props.partNumber.trim() ? props.partNumber.trim() : fallback,
    trace: "pair",
};
