import { PART_ICONS } from "../iconCatalog.js";
import { simulation } from "./simulation.js";
import { renderArtwork } from "./artwork.js";
import type { ComponentPropsMap } from "../propertyUtils.js";
import type { ComponentDefinition } from "../types.js";
import { parseOhmsString, formatOhms } from "../propertyUtils.js";
export const definition: ComponentDefinition = {
    mechanical: board => board.props?.package === "trimmer" || (!board.props?.package && /trimm|3296|3362/i.test(`${board.name} ${board.value}`))
      ? { model: "trimmer", width: 10, depth: 5, height: 11 } : { model: "rotary", width: 16, depth: 16, height: 26 },
    icon: PART_ICONS.potentiometer,
    kind: "potentiometer", label: "Potentiometer", category: "passive",
    renderGlyph: renderArtwork,
    terminals: { fixed: true, layout: "three-lead", order: board => {
            const order = ["VCC", "OUT", "GND"];
            if (board.pins.length !== 3 || !order.every(id => board.pins.some(p => p.id === id)))
                return null;
            if (board.pins.every(p => p.side === "bottom"))
                return board.pinsBySide.bottom.map(p => p.id);
            return board.pins.find(p => p.id === "VCC")?.side === "right" ? [...order].reverse() : order;
        } },
    minHeight: () => 70,
    simulation,
    frameless: true,
    defaultPins: {
        left: [
            { id: "VCC", label: "VCC", role: "power_vcc", aliases: ["CW", "1", "HIGH"] },
            { id: "OUT", label: "OUT", role: "analog", aliases: ["WIPER", "W", "2", "MID"] },
            { id: "GND", label: "GND", role: "gnd", aliases: ["CCW", "3", "LOW"] },
        ],
    },
    templates: [{
            templateId: "potentiometer-10k",
            category: "passive",
            label: "Potentiometer",
            shortDesc: "10kΩ rotary analog dial",
            defaultValue: "10kΩ",
            spec: {
                name: "Potentiometer",
                kind: "potentiometer",
                value: "10kΩ",
                pins: {
                    left: [
                        { id: "VCC", label: "VCC", role: "power_vcc", aliases: ["CW", "1", "HIGH"] },
                        { id: "OUT", label: "WIPER", role: "analog", aliases: ["WIPER", "W", "2", "MID"] },
                        { id: "GND", label: "GND", role: "gnd", aliases: ["CCW", "3", "LOW"] },
                    ],
                },
            },
        }, {
            templateId: "trimmer-10k", category: "passive", label: "Trimmer potentiometer (10kΩ)",
            shortDesc: "Adjustable preset · verify wiper and end terminals", defaultValue: "10kΩ",
            spec: { kind: "potentiometer", name: "Trimmer", value: "10kΩ", props: { package: "trimmer" } },
        }],
    guide: {
        kind: "potentiometer",
        title: "Rotary Potentiometer (Variable Resistor)",
        designator: "RV / POT",
        category: "active",
        summary: "Three-terminal adjustable voltage divider. Turning the shaft slides a wiper between the two outer resistive ends.",
        howItWorks: "Connect outer pins to VCC and GND, and read the center Wiper (OUT) pin with an MCU analog input (ADC) to get a smooth 0V → VCC signal.",
        pinGuide: [
            { pin: "Pin 1 (VCC)", cue: "Outer terminal — connect to 3.3V or 5V reference (match your MCU ADC max voltage!)." },
            { pin: "Pin 2 (OUT / Wiper)", cue: "Center terminal — variable output voltage sent to ADC pin." },
            { pin: "Pin 3 (GND)", cue: "Outer terminal — connect to common ground." },
        ],
        formula: {
            label: "Voltage Divider Output",
            expression: "Vout = Vin × (Wiper % / 100)",
            note: "A 10kΩ linear (B10K) pot draws only 0.33 mA at 3.3V while giving a clean ADC impedance.",
        },
        tips: [
            "10kΩ Linear (marked B10K) is the universal sweet spot for Arduino / ESP32 analog inputs.",
            "Always power the potentiometer from 3.3V (not 5V) when feeding an ESP32 or Raspberry Pi Pico ADC.",
        ],
        properties: [
            { key: "package", label: "Body package", type: "select", defaultValue: "rotary",
              options: [{ label: "Rotary", value: "rotary" }, { label: "Trimmer", value: "trimmer" }] },
            { key: "resistanceOhms", label: "Total Resistance", unit: "Ω", type: "number", min: 100, max: 1000000, step: 1000, defaultValue: 10000 },
            {
                key: "taper",
                label: "Taper Curve",
                type: "select",
                options: [
                    { value: "linear", label: "Linear (B — Controls / ADC)" },
                    { value: "log", label: "Logarithmic (A — Audio Volume)" },
                ],
                defaultValue: "linear",
            },
            { key: "wiperPct", label: "Wiper Position", unit: "%", type: "number", min: 0, max: 100, step: 5, defaultValue: 50 },
        ],
    },
    hydrateProps: (board): ComponentPropsMap => { const n = parseOhmsString(board.value); return n === null ? {} : { resistanceOhms: n }; },
    formatValue: (props, fallback) => Number(props.resistanceOhms) > 0 ? formatOhms(Number(props.resistanceOhms)) : fallback,
    controls: { potentiometer: true },
};
