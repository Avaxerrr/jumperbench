import { PART_ICONS } from "../iconCatalog.js";
import { simulation } from "./simulation.js";
import { renderArtwork } from "./artwork.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    mechanical: { model: "button", width: 6, depth: 6, height: 5,
        anchors: [{ id: "actuator", x: 0, y: 0, z: 5, angle: 0, accuracy: "estimated" }] },
    icon: PART_ICONS.button,
    kind: "button", label: "Push Button / Switch", category: "passive",
    renderGlyph: renderArtwork,
    simulation,
    power: { connections: (board, input) => simulation.continuity?.(board, input) ?? [], shortConnections: (board, input) => simulation.continuity?.(board, input) ?? [] },
    frameless: true,
    defaultPins: {
        left: [{ id: "A", label: "1", role: "gpio" }],
        right: [{ id: "B", label: "2", role: "gpio" }],
    },
    templates: [{
            templateId: "button-tactile",
            category: "passive",
            label: "Push Button",
            shortDesc: "Momentary tactile switch",
            defaultValue: "NO",
            spec: {
                name: "Push Button",
                kind: "button",
                value: "Tactile",
                pins: {
                    left: [{ id: "A", label: "1", role: "gpio" }],
                    right: [{ id: "B", label: "2", role: "gpio" }],
                },
            },
        }],
    guide: {
        kind: "button",
        title: "Tactile Push Button / Switch",
        designator: "SW",
        category: "electromechanical",
        summary: "Momentary mechanical switch that bridges its two terminals while pressed.",
        howItWorks: "Best wired between an MCU GPIO and GND using the MCU's internal pull-up resistor (INPUT_PULLUP): reads HIGH when unpressed and LOW when pressed.",
        pinGuide: [
            { pin: "Terminal 1 & Terminal 2", cue: "Non-polarized. On 4-leg tactile buttons, legs on the same long side are internally paired; wire diagonally opposite legs to be 100% safe." },
        ],
        tips: [
            "Always use either internal INPUT_PULLUP or an external 10kΩ pull-up/pull-down resistor — never leave an input pin floating!",
            "Debounce button reads in firmware (15–50 ms) to avoid counting mechanical contact bounce as multiple presses.",
        ],
        properties: [
            {
                key: "switchAction",
                label: "Switch Action",
                type: "select",
                options: [
                    { value: "momentary-no", label: "Momentary NO (Normally Open)" },
                    { value: "momentary-nc", label: "Momentary NC (Normally Closed)" },
                    { value: "latching", label: "Latching Toggle (SPST)" },
                ],
                defaultValue: "momentary-no",
            },
            { key: "maxCurrentMa", label: "Contact Rating", unit: "mA", type: "number", min: 10, max: 5000, step: 10, defaultValue: 50 },
        ],
    },
    trace: "pair", firmwareTarget: true, controls: { switch: true },
};
