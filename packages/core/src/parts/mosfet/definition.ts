import { PART_ICONS } from "../iconCatalog.js";
import { mosfetGateThresholdRule } from "./safety.js";
import { simulation } from "./simulation.js";
import { renderArtwork } from "./artwork.js";
import type { ComponentPropsMap } from "../propertyUtils.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    icon: PART_ICONS.mosfet,
    kind: "mosfet", label: "MOSFET", category: "active",
    renderGlyph: renderArtwork,
    terminals: { fixed: true, layout: "three-lead", order: board => {
            const order = ["G", "D", "S"];
            if (board.pins.length !== 3 || !order.every(id => board.pins.some(p => p.id === id)))
                return null;
            if (board.pins.every(p => p.side === "bottom"))
                return board.pinsBySide.bottom.map(p => p.id);
            return board.pins.find(p => p.id === "G")?.side === "right" ? [...order].reverse() : order;
        } },
    minHeight: () => 122,
    simulation,
    safetyRules: [mosfetGateThresholdRule],
    frameless: true,
    defaultPins: {
        left: [{ id: "G", label: "G", role: "gpio" }],
        right: [
            { id: "D", label: "D", role: "other" },
            { id: "S", label: "S", role: "other" },
        ],
    },
    templates: [{
            templateId: "mosfet-n",
            category: "active",
            label: "N-Ch MOSFET",
            shortDesc: "Logic-level driver (G/D/S)",
            defaultValue: "IRLZ44N",
            spec: {
                name: "N-MOSFET",
                kind: "mosfet",
                value: "IRLZ44N",
                pins: {
                    left: [{ id: "G", label: "G", role: "gpio", note: "Gate" }],
                    right: [
                        { id: "D", label: "D", role: "other", note: "Drain" },
                        { id: "S", label: "S", role: "other", note: "Source" },
                    ],
                },
            },
        }],
    guide: {
        kind: "mosfet",
        title: "Power MOSFET (Logic-Level Switch)",
        designator: "Q / M",
        category: "active",
        summary: "Voltage-controlled high-efficiency switch for motors, high-power LEDs, and heaters with virtually zero gate current.",
        howItWorks: "Applying voltage above Vgs(th) to the Gate (G) creates a very low-resistance channel (Rds(on)) between Drain (D) and Source (S).",
        pinGuide: [
            { pin: "Gate (G)", cue: "Left pin on standard TO-220 front view — add a 10kΩ pull-down to GND so the load stays OFF during MCU boot." },
            { pin: "Drain (D)", cue: "Center pin (and metal tab on TO-220) — connects to the negative side of your load." },
            { pin: "Source (S)", cue: "Right pin — connects to common GND for N-Channel low-side switching." },
        ],
        tips: [
            "For 3.3V MCUs (ESP32 / Pico), pick a true Logic-Level MOSFET (Vgs(th) ≤ 2V like IRLZ44N or AO3400) — standard IRF540N won't fully turn on at 3.3V!",
            "Add a 100Ω–220Ω series gate resistor and a 10kΩ Gate→GND pull-down resistor for clean switching.",
        ],
        properties: [
            {
                key: "channel",
                label: "Channel",
                type: "select",
                options: [
                    { value: "N-Channel", label: "N-Channel (Low-Side)" },
                    { value: "P-Channel", label: "P-Channel (High-Side)" },
                ],
                defaultValue: "N-Channel",
            },
            { key: "partNumber", label: "Part Number", type: "text", defaultValue: "IRLZ44N", placeholder: "e.g. IRLZ44N, 2N7000, AO3400" },
            { key: "vgsThresholdV", label: "Gate Threshold Vgs(th)", unit: "V", type: "number", min: 0.5, max: 10, step: 0.1, defaultValue: 2.0 },
            { key: "maxIdA", label: "Max Drain Current (Id)", unit: "A", type: "number", min: 0.1, max: 100, step: 1, defaultValue: 47 },
            { key: "rdsOnMohm", label: "On-Resistance Rds(on)", unit: "mΩ", type: "number", min: 1, max: 10000, step: 1, defaultValue: 22 },
        ],
    },
    hydrateProps: (board): ComponentPropsMap => board.value ? { partNumber: board.value } : {},
    formatValue: (props, fallback) => typeof props.partNumber === "string" && props.partNumber.trim() ? props.partNumber.trim() : fallback,
};
