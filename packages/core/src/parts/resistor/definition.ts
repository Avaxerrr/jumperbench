import { PART_ICONS } from "../iconCatalog.js";
import { simulation } from "./simulation.js";
import { renderArtwork } from "./artwork.js";
import type { ComponentPropsMap } from "../propertyUtils.js";
import type { ComponentDefinition } from "../types.js";
import { parseOhmsString, formatOhms } from "../propertyUtils.js";
import { additionalPresets } from "./presets.js";
export const definition: ComponentDefinition = {
    mechanical: board => {
      // Approximate axial body sizes. Wattage alone does not define a package.
      const watts = Number(board.props?.powerWatts);
      const [width, diameter] = watts === 2 ? [15, 5] : watts === 1 ? [11, 4.5] :
        watts === .5 ? [9, 3.3] : [6.5, 2.4];
      return { model: "resistor", width: width!, depth: diameter!, height: diameter! };
    },
    icon: PART_ICONS.resistor,
    kind: "resistor", label: "Resistor", category: "passive",
    renderGlyph: renderArtwork,
    simulation,
    power: { connections: simulation.connections },
    frameless: true,
    terminals: { fixed: true },
    defaultPins: {
        left: [{ id: "A", label: "1", role: "other" }],
        right: [{ id: "B", label: "2", role: "other" }],
    },
    templates: [...additionalPresets, {
            templateId: "resistor-220",
            category: "passive",
            label: "Resistor (220Ω)",
            shortDesc: "LED current-limiting resistor",
            defaultValue: "220Ω",
            spec: {
                name: "Resistor",
                kind: "resistor",
                value: "220Ω",
                pins: {
                    left: [{ id: "A", label: "1", role: "other" }],
                    right: [{ id: "B", label: "2", role: "other" }],
                },
            },
        },
        {
            templateId: "resistor-10k",
            category: "passive",
            label: "Resistor (10kΩ)",
            shortDesc: "Pull-up / pull-down resistor",
            defaultValue: "10kΩ",
            spec: {
                name: "Resistor",
                kind: "resistor",
                value: "10kΩ",
                pins: {
                    left: [{ id: "A", label: "1", role: "other" }],
                    right: [{ id: "B", label: "2", role: "other" }],
                },
            },
        }],
    guide: {
        kind: "resistor",
        title: "Resistor (Through-Hole Axial)",
        designator: "R",
        category: "passive",
        summary: "Limits electrical current and divides voltages using a calibrated resistive element. Non-polarized — can be wired in either direction.",
        howItWorks: "Resistors convert excess electrical energy into heat to protect sensitive parts like LEDs, pull floating logic inputs HIGH/LOW, or form voltage dividers.",
        pinGuide: [
            { pin: "Lead 1 / Lead 2", cue: "Non-polarized (orientation does not matter electrically)." },
            { pin: "Color Bands", cue: "Read starting from the band closest to a lead; the spaced Gold/Silver/Brown band on the far end is tolerance." },
        ],
        formula: {
            label: "Ohm's Law & Power",
            expression: "V = I × R   ·   P = I² × R",
            note: "Keep dissipated power below 50% of the resistor's wattage rating (e.g. <0.125W on a 1/4W resistor).",
        },
        tips: [
            "Use 220Ω–330Ω for standard 5mm LEDs on 3.3V–5V logic.",
            "Use 4.7kΩ–10kΩ for I2C pull-ups or push-button pull-up/pull-down resistors.",
        ],
        properties: [
            { key: "resistanceOhms", presets: [{ label: "220Ω", value: 220 }, { label: "330Ω", value: 330 }, { label: "1kΩ", value: 1000 }, { label: "4.7kΩ", value: 4700 }, { label: "10kΩ", value: 10000 }], label: "Resistance", unit: "Ω", type: "number", min: 1, max: 10000000, step: 10, defaultValue: 220, hint: "Ohms (e.g. 220, 1000, 10000)" },
            {
                key: "tolerancePct", advanced: true,
                label: "Tolerance",
                unit: "±%",
                type: "select",
                options: [
                    { value: "1", label: "±1% (Metal Film)" },
                    { value: "2", label: "±2%" },
                    { value: "5", label: "±5% (Carbon Film)" },
                    { value: "10", label: "±10%" },
                ],
                defaultValue: "5",
            },
            {
                key: "powerWatts", advanced: true,
                label: "Power Rating",
                unit: "W",
                type: "select",
                options: [
                    { value: "0.25", label: "1/4 W (0.25W)" },
                    { value: "0.5", label: "1/2 W (0.5W)" },
                    { value: "1", label: "1 W" },
                    { value: "2", label: "2 W" },
                ],
                defaultValue: "0.25",
            },
        ],
    },
    hydrateProps: (board): ComponentPropsMap => { const n = parseOhmsString(board.value); return n === null ? {} : { resistanceOhms: n }; },
    formatValue: (props, fallback) => Number(props.resistanceOhms) > 0 ? formatOhms(Number(props.resistanceOhms)) : fallback,
    trace: "pair", firmwarePassThrough: true,
};
