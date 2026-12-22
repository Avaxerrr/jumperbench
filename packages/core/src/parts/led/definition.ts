import { PART_ICONS } from "../iconCatalog.js";
import { hasNamedPolarityPair } from "../terminals.js";
import { ledMissingResistorRule, ledCurrentCheckRule } from "./safety.js";
import { simulation } from "./simulation.js";
import { renderArtwork } from "./artwork.js";
import type { ComponentPropsMap } from "../propertyUtils.js";
import type { ComponentDefinition } from "../types.js";
import { inferLedForwardVoltage } from "../propertyUtils.js";
export const definition: ComponentDefinition = {
    mechanical: board => {
        // Generic through-hole envelope estimates. Users can override measured dimensions in 3D.
        const size = Number(board.props?.diameterMm);
        const width = size === 3 || size === 10 ? size : 5;
        return { model: "led", width, depth: width, height: width === 3 ? 5 : width === 10 ? 13 : 8.5 };
    },
    icon: PART_ICONS.led,
    kind: "led", label: "LED", category: "active",
    renderGlyph: renderArtwork,
    terminals: { fixed: true, canSwapPolarity: board => hasNamedPolarityPair(board) && Boolean(true) },
    pinPitch: 20, measure: board => board.pinsBySide.bottom.length > 0 && board.pinsBySide.left.length === 0 && board.pinsBySide.right.length === 0 ? { width: 96, height: 104 } : { width: 122, height: 92 },
    simulation,
    safetyRules: [ledMissingResistorRule, ledCurrentCheckRule],
    frameless: true,
    defaultPins: {
        bottom: [
            { id: "A", label: "+", role: "other", note: "Anode (long leg)" },
            { id: "K", label: "-", role: "other", note: "Cathode (short leg / flat rim)" },
        ],
    },
    templates: [...["Green", "Blue", "Yellow", "White"].map(color => ({
      templateId: `led-${color.toLowerCase()}`, category: "active" as const, label: `${color} LED`, shortDesc: "Generic LED · use a series resistor", defaultValue: color,
      spec: { name: `${color} LED`, kind: "led", value: color, polarized: true },
    })), {
            templateId: "led-red",
            category: "active",
            label: "LED (5mm)",
            shortDesc: "Upright 5mm LED — supports any color",
            defaultValue: "Red",
            spec: {
                name: "Status LED",
                kind: "led",
                value: "Red",
                polarized: true,
                pins: {
                    bottom: [
                        { id: "A", label: "+ (A)", role: "other", note: "Anode (long leg)" },
                        { id: "K", label: "- (K)", role: "other", note: "Cathode (short leg / flat rim)" },
                    ],
                },
            },
        }, {
            templateId: "vishay/tsal6200", category: "active", manufacturer: "Vishay", datasheetUrl: "https://www.vishay.com/docs/81010/tsal6200.pdf",
            label: "TSAL6200 infrared LED", shortDesc: "940 nm IR emitter · approximate DC model only",
            searchTerms: ["ir led remote"], defaultValue: "940 nm",
            spec: { kind: "led", name: "IR LED", value: "940 nm", polarized: true,
                props: { forwardVoltageV: 1.35, maxCurrentMa: 100, color: "#837cbd" } },
        }],
    guide: {
        kind: "led",
        title: "Light-Emitting Diode (5mm LED)",
        designator: "D / LED",
        category: "passive",
        summary: "A polarized semiconductor diode that emits light when forward current flows from Anode (+) to Cathode (−). Always requires a current-limiting resistor.",
        howItWorks: "Once supply voltage exceeds the LED's forward voltage (Vf), current rises rapidly. A series resistor drops the remaining voltage (Vs − Vf) and sets safe brightness.",
        pinGuide: [
            { pin: "Anode (+)", cue: "Longer leg · smaller internal anvil inside the clear epoxy lens." },
            { pin: "Cathode (−)", cue: "Shorter leg · flat notch on the plastic rim · connects toward GND." },
        ],
        formula: {
            label: "Series Resistor Formula",
            expression: "R = (Vs − Vf) / If",
            note: "Example: 5V supply with Red LED (Vf = 2.0V) at 15 mA → R = (5 − 2.0) / 0.015 = 200Ω → use 220Ω.",
        },
        tips: [
            "Never connect an LED directly to 3.3V/5V or an MCU GPIO without a series resistor — it will burn out instantly.",
            "Blue and White LEDs have Vf ≈ 3.2V, so they appear dim or barely turn on from a 3.3V pin with a large resistor.",
        ],
        properties: [
            { key: "diameterMm", label: "Diameter", unit: "mm", type: "select", defaultValue: "5",
              options: ["3", "5", "10"].map(value => ({ value, label: value + " mm" })) },
            { key: "forwardVoltageV", label: "Forward Voltage (Vf)", unit: "V", type: "number", min: 1.0, max: 5.0, step: 0.05, defaultValue: 2.0 },
            { key: "maxCurrentMa", label: "Max Current (If)", unit: "mA", type: "number", min: 1, max: 100, step: 1, defaultValue: 20 },
        ],
    },
    hydrateProps: (board): ComponentPropsMap => ({
        forwardVoltageV: inferLedForwardVoltage(String(board.props?.color ?? board.value ?? "Red")),
        ...(board.value ? { color: board.value } : {}),
    }),
    trace: "pair", firmwareTarget: true, controls: { ledColor: true },
};
