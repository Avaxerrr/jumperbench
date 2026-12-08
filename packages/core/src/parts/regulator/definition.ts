import { PART_ICONS } from "../iconCatalog.js";
import { simulation } from "./simulation.js";
import { renderArtwork } from "./artwork.js";
import type { ComponentPropsMap } from "../propertyUtils.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    icon: PART_ICONS.regulator,
    kind: "regulator", label: "Voltage Regulator", category: "power",
    renderGlyph: renderArtwork,
    terminals: { fixed: true, layout: "three-lead", order: board => {
            const order = ["GND", "OUT", "IN"];
            if (board.pins.length !== 3 || !order.every(id => board.pins.some(p => p.id === id)))
                return null;
            if (board.pins.every(p => p.side === "bottom"))
                return board.pinsBySide.bottom.map(p => p.id);
            return board.pins.find(p => p.id === "IN")?.side === "right" ? [...order].reverse() : order;
        } },
    minHeight: () => 122,
    voltagePins: () => ["OUT", "VOUT"],
    sharedSimulation: true,
    simulation,
    frameless: true,
    defaultPins: {
        left: [
            { id: "IN", label: "IN", role: "power_vin" },
            { id: "GND", label: "GND", role: "gnd" },
        ],
        right: [{ id: "OUT", label: "OUT", role: "power_3v3" }],
    },
    templates: [{
            templateId: "regulator-3v3",
            category: "power",
            label: "3.3V Regulator",
            shortDesc: "AMS1117 / LDO step-down",
            defaultValue: "3.3V",
            spec: {
                name: "AMS1117 3.3V",
                kind: "regulator",
                voltage: "3.3V",
                value: "3.3V LDO",
                pins: {
                    left: [
                        { id: "IN", label: "VIN", role: "power_vin" },
                        { id: "GND", label: "GND", role: "gnd" },
                    ],
                    right: [{ id: "OUT", label: "3V3", role: "power_3v3", voltage: "3.3V" }],
                },
            },
        }],
    guide: {
        kind: "regulator",
        title: "Linear Voltage Regulator (LDO / 78xx)",
        designator: "U / VR",
        category: "power",
        summary: "Steps a higher unregulated input voltage down to a clean, steady output rail (such as 3.3V or 5V).",
        howItWorks: "Burns off excess voltage (Vin − Vout) as heat. Needs input & output decoupling capacitors (typically 10µF) close to the pins to stay stable.",
        pinGuide: [
            { pin: "VIN (IN)", cue: "Unregulated DC input — must be at least (Vout + Dropout Voltage)." },
            { pin: "GND", cue: "Common ground reference." },
            { pin: "VOUT (OUT)", cue: "Clean regulated output rail (e.g. 3.3V or 5V)." },
        ],
        formula: {
            label: "Heat Dissipation",
            expression: "P_heat = (Vin − Vout) × I_load",
            note: "Dropping 12V to 3.3V at 500 mA wastes 4.35W as heat — use a buck converter for large voltage drops!",
        },
        tips: [
            "Add 10µF capacitors on both IN→GND and OUT→GND to prevent oscillation.",
        ],
        properties: [
            { key: "partNumber", label: "Regulator IC", type: "text", defaultValue: "AMS1117-3.3", placeholder: "e.g. AMS1117-3.3, LM7805" },
            { key: "outputVoltageV", presets: [3.3, 5, 9, 12].map(value => ({ label: value + "V", value })), label: "Output Voltage (Vout)", unit: "V", type: "number", min: 1.2, max: 24, step: 0.1, defaultValue: 3.3 },
            { key: "maxCurrentMa", label: "Max Output Current", unit: "mA", type: "number", min: 50, max: 3000, step: 50, defaultValue: 800 },
            { key: "dropoutV", label: "Dropout Voltage", unit: "V", type: "number", min: 0.1, max: 3.0, step: 0.1, defaultValue: 1.1 },
        ],
    },
    hydrateProps: (board): ComponentPropsMap => { const v = board.voltage?.min ?? parseFloat(board.value ?? ""); return { ...(Number.isFinite(v) && v > 0 ? { outputVoltageV: v } : {}), ...(board.value && !/^\s*\d+(?:\.\d+)?\s*V\s*$/i.test(board.value) ? { partNumber: board.value } : {}) }; },
    formatValue: (props, fallback) => typeof props.partNumber === "string" && props.partNumber.trim() ? props.partNumber.trim() : fallback,
    propertyPatch: props => Number(props.outputVoltageV) > 0 ? { voltage: props.outputVoltageV + "V" } : {},
};
