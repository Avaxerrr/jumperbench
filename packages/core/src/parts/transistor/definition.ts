import { PART_ICONS } from "../iconCatalog.js";
import { simulation } from "./simulation.js";
import { renderArtwork } from "./artwork.js";
import type { ComponentPropsMap } from "../propertyUtils.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    mechanical: board => board.props?.package === "TO-220" ? { model: "to220", width: 10.2, depth: 4.6, height: 16 } :
      { model: "transistor", width: 5, depth: 4, height: 6 },
    icon: board => PART_ICONS[String(board.props?.polarity ?? "NPN").toUpperCase() === "PNP" ? "transistor-pnp" : "transistor"],
    kind: "transistor", label: "Transistor (BJT)", category: "active",
    renderGlyph: renderArtwork,
    terminals: { fixed: true, layout: "three-lead", order: board => {
            const order = ["E", "B", "C"];
            if (board.pins.length !== 3 || !order.every(id => board.pins.some(p => p.id === id)))
                return null;
            const pinout = String(board.props?.pinout ?? "").split("-");
            if (pinout.length === 3 && order.every(id => pinout.includes(id))) return pinout;
            if (board.pins.every(p => p.side === "bottom"))
                return board.pinsBySide.bottom.map(p => p.id);
            return board.pins.find(p => p.id === "B")?.side === "right" ? [...order].reverse() : order;
        } },
    minHeight: () => 122,
    simulation,
    frameless: true,
    defaultPins: {
        left: [{ id: "B", label: "B", role: "gpio" }],
        right: [
            { id: "C", label: "C", role: "other" },
            { id: "E", label: "E", role: "other" },
        ],
    },
    templates: [{
            templateId: "transistor-npn",
            category: "active",
            label: "NPN Transistor",
            shortDesc: "2N2222 / BC547 switch (B/C/E)",
            defaultValue: "2N2222",
            spec: {
                name: "NPN Transistor",
                kind: "transistor",
                value: "2N2222",
                pins: {
                    left: [{ id: "B", label: "B", role: "gpio", note: "Base" }],
                    right: [
                        { id: "C", label: "C", role: "other", note: "Collector" },
                        { id: "E", label: "E", role: "other", note: "Emitter" },
                    ],
                },
            },
        }],
    guide: {
        kind: "transistor",
        title: "Bipolar Junction Transistor (BJT)",
        designator: "Q",
        category: "active",
        summary: "Current-controlled semiconductor switch/amplifier. Lets a tiny 3.3V/5V MCU GPIO current switch a higher-current load like a relay, buzzer, or LED strip.",
        howItWorks: "On an NPN low-side switch, feeding ~1–5 mA through a base resistor (1kΩ) into Base (B) opens the path from Collector (C) to Emitter (E) at GND.",
        pinGuide: [
            { pin: "Flat Face (TO-92)", cue: "Hold the flat side facing you with legs down: 2N2222 / 2N3904 are E-B-C; BC547 is C-B-E — always verify your datasheet!" },
            { pin: "Base (B)", cue: "Control input — always place a 1kΩ resistor between MCU GPIO and Base." },
            { pin: "Collector (C) & Emitter (E)", cue: "NPN switches the load's negative side (Collector) down to GND (Emitter)." },
        ],
        formula: {
            label: "Base Resistor",
            expression: "Rb ≈ (Vgpio − 0.7V) / Ib",
            note: "For saturation switching, drive Ib ≈ Ic / 10 (1kΩ works cleanly for most 50–200 mA loads).",
        },
        tips: [
            "Always connect the MCU's GND and the load power supply's GND together at the Emitter.",
            "Never drive a BJT Base directly from a GPIO pin without a base resistor (it behaves like a diode to GND).",
        ],
        properties: [
            { key: "package", label: "Body package", type: "select", defaultValue: "TO-92",
              hint: "Verify pin order separately against the exact device.",
              options: ["TO-92", "TO-220"].map(value => ({ label: value, value })) },
            {
                key: "polarity",
                label: "Polarity",
                type: "select",
                options: [
                    { value: "NPN", label: "NPN (Low-Side Switch)" },
                    { value: "PNP", label: "PNP (High-Side Switch)" },
                ],
                defaultValue: "NPN",
            },
            { key: "partNumber", label: "Part Number", type: "text", defaultValue: "2N2222", placeholder: "e.g. 2N2222, 2N3904, BC547" },
            {
                key: "pinout",
                label: "Pinout (Flat Face)",
                type: "select",
                options: [
                    { value: "E-B-C", label: "E-B-C (2N2222 / 2N3904)" },
                    { value: "C-B-E", label: "C-B-E (BC547 / BC548)" },
                    { value: "E-C-B", label: "E-C-B (2SC1815)" },
                    { value: "B-C-E", label: "B-C-E" },
                    { value: "B-E-C", label: "B-E-C" },
                    { value: "C-E-B", label: "C-E-B" },
                ],
                defaultValue: "E-B-C",
            },
            { key: "maxIcMa", label: "Max Collector Current (Ic)", unit: "mA", type: "number", min: 10, max: 5000, step: 50, defaultValue: 800 },
            { key: "hfe", label: "DC Gain (hFE)", type: "number", min: 10, max: 1000, step: 10, defaultValue: 100 },
        ],
    },
    hydrateProps: (board): ComponentPropsMap => board.value ? { partNumber: board.value } : {},
    formatValue: (props, fallback) => typeof props.partNumber === "string" && props.partNumber.trim() ? props.partNumber.trim() : fallback,
};
