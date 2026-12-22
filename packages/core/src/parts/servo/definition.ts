import { PART_ICONS } from "../iconCatalog.js";
import { renderInlineArtwork } from "./inlineArtwork.js";
import type { ComponentPropsMap } from "../propertyUtils.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    icon: PART_ICONS.servo,
    kind: "servo", label: "Servo / Motor", category: "actuator",
    terminals: { fixed: true, layout: "servo-connector", pitch: 56, order: board => board.pins.length === 3 && ["GND", "VCC", "SIG"].every(id => board.pins.some(p => p.id === id)) ? ["GND", "VCC", "SIG"] : null, label: id => id === "SIG" ? "PWM" : id },
    renderInlineGlyph: renderInlineArtwork,
    frameless: false,
    defaultPins: {
        left: [
            { id: "VCC", label: "VCC", role: "power_5v" },
            { id: "GND", label: "GND", role: "gnd" },
            { id: "SIG", label: "PWM", role: "pwm" },
        ],
    },
    templates: [{
            templateId: "servo-sg90",
            searchTerms: ["robotics"],
            category: "actuator",
            label: "SG90 Servo",
            shortDesc: "5V PWM micro servo",
            defaultValue: "5V PWM",
            spec: {
                name: "SG90 Servo",
                kind: "servo",
                voltage: "5V",
                value: "PWM",
                pins: {
                    left: [
                        { id: "VCC", label: "VCC (Red)", role: "power_5v", voltage: "5V" },
                        { id: "GND", label: "GND (Brown)", role: "gnd" },
                        { id: "SIG", label: "PWM (Orange)", role: "pwm" },
                    ],
                },
            },
        }],
    guide: {
        kind: "servo",
        title: "Hobby Servo Motor (PWM Positional)",
        designator: "SRV",
        category: "electromechanical",
        summary: "Geared DC motor with built-in position feedback controlled by a 50 Hz PWM signal (1 ms – 2 ms pulse width).",
        howItWorks: "Reads PWM pulse width on its signal wire (Orange/Yellow) to hold an exact angle (typically 0°–180°). Draws high current spikes when starting or stalled.",
        pinGuide: [
            { pin: "SIG (Orange / Yellow)", cue: "Connect to any PWM-capable MCU pin (3.3V logic usually works)." },
            { pin: "VCC (Red)", cue: "4.8V–6V power supply (power larger or multiple servos from an external 5V PSU, not MCU 3.3V!)." },
            { pin: "GND (Brown / Black)", cue: "Connect to common GND shared with both PSU and MCU." },
        ],
        tips: [
            "Never power a servo from an ESP32/Arduino 3.3V regulator pin — stall spikes will brown-out and reboot your MCU.",
        ],
        properties: [
            { key: "model", label: "Servo Model", type: "text", defaultValue: "SG90", placeholder: "e.g. SG90, MG996R" },
            { key: "operatingVoltageV", label: "Operating Voltage", unit: "V", type: "number", min: 3.3, max: 12, step: 0.1, defaultValue: 5 },
            { key: "stallCurrentMa", label: "Stall Current", unit: "mA", type: "number", min: 100, max: 5000, step: 50, defaultValue: 650 },
            { key: "rotationDeg", label: "Rotation Range", unit: "°", type: "number", min: 90, max: 360, step: 30, defaultValue: 180 },
        ],
    },
    hydrateProps: (board): ComponentPropsMap => board.value ? { model: board.value } : {},
    formatValue: (props, fallback) => typeof props.model === "string" && props.model.trim() ? props.model.trim() : fallback,
    firmwareTarget: true,
};
