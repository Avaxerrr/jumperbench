import { PART_ICONS } from "../iconCatalog.js";
import { hasNamedPolarityPair } from "../terminals.js";
import { simulation } from "./simulation.js";
import { renderArtwork } from "./artwork.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    icon: PART_ICONS.buzzer,
    kind: "buzzer", label: "Buzzer", category: "actuator",
    renderGlyph: renderArtwork,
    terminals: { fixed: true, canSwapPolarity: board => hasNamedPolarityPair(board) && Boolean(true) },
    simulation,
    frameless: true,
    defaultPins: {
        left: [
            { id: "POS", label: "+", role: "gpio" },
            { id: "NEG", label: "-", role: "gnd" },
        ],
    },
    templates: [{
            templateId: "buzzer",
            category: "actuator",
            label: "Active Buzzer",
            shortDesc: "Piezo / 5V-3.3V buzzer",
            defaultValue: "5V",
            spec: {
                name: "Buzzer",
                kind: "buzzer",
                value: "Active",
                polarized: true,
                pins: {
                    left: [
                        { id: "POS", label: "+", role: "gpio" },
                        { id: "NEG", label: "-", role: "gnd" },
                    ],
                },
            },
        }],
    guide: {
        kind: "buzzer",
        title: "Piezo / Magnetic Buzzer",
        designator: "BZ",
        category: "electromechanical",
        summary: "Compact audio transducer for beeps, alarms, and simple tones.",
        howItWorks: "Active buzzers contain an internal oscillator (just apply DC voltage to beep). Passive buzzers require a square-wave PWM tone signal to play different musical pitches.",
        pinGuide: [
            { pin: "Positive (+)", cue: "Longer leg · marked with a (+) emblem on top of the black cylinder." },
            { pin: "Negative (−)", cue: "Shorter leg — connects to GND (or transistor Collector)." },
        ],
        tips: [
            "Check if your buzzer draws >20 mA (magnetic types often draw 30 mA) — drive it via an NPN transistor instead of straight off an ESP32 pin.",
        ],
        properties: [
            {
                key: "buzzerType",
                label: "Type",
                type: "select",
                options: [
                    { value: "active", label: "Active (DC Beep)" },
                    { value: "passive", label: "Passive (PWM Tones)" },
                ],
                defaultValue: "active",
            },
            { key: "operatingVoltageV", label: "Operating Voltage", unit: "V", type: "number", min: 1.5, max: 24, step: 0.5, defaultValue: 5 },
            { key: "currentMa", label: "Operating Current", unit: "mA", type: "number", min: 1, max: 200, step: 5, defaultValue: 30 },
        ],
    },
    firmwareTarget: true,
};
