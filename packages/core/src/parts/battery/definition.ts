import { PART_ICONS } from "../iconCatalog.js";
import { hasNamedPolarityPair } from "../terminals.js";
import { renderArtwork } from "./artwork.js";
import type { ComponentPropsMap } from "../propertyUtils.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    icon: PART_ICONS.battery,
    kind: "battery", label: "Battery", category: "power",
    renderGlyph: renderArtwork,
    terminals: { fixed: true, canSwapPolarity: board => hasNamedPolarityPair(board) && Boolean(true), layout: "two-lead", pitch: 44, order: board => /lipo|pouch/i.test(board.name + " " + board.value) && !/18650/i.test(board.name) && board.pins.length === 2 && ["POS", "NEG"].every(id => board.pins.some(p => p.id === id)) ? board.pins.map(p => p.id) : null },
    measure: board => board.pinsBySide.top.length > 0 ? { width: 92, height: 96 } : null,
    minHeight: board => /lipo|pouch/i.test(board.name) && !/18650/i.test(board.name) ? 120 : 70,
    voltagePins: () => ["POS"],
    sharedSimulation: true,
    frameless: true,
    defaultPins: {
        left: [{ id: "NEG", label: "-", role: "gnd", aliases: ["GND", "-"] }],
        right: [{ id: "POS", label: "+", role: "power_vin", aliases: ["VCC", "+"] }],
    },
    templates: [{ templateId: "battery-soc-configured", category: "power", label: "Battery pack (configured SOC)",
            shortDesc: "Synthetic1000mAh SOC/OCV model · configure from pack measurements",
            spec: { name: "Configured battery SOC reference", kind: "battery", voltage: "3.7V", value: "Configured SOC",
                powerProfile: { version: 1, kind: "battery", positivePinId: "POS", negativePinId: "NEG",
                    model: { capacityMah: 1000, initialSoc: 1, ocvCurve: [{ soc: 0, voltageV: 3 }, { soc: .5, voltageV: 3.7 }, { soc: 1, voltageV: 4.2 }],
                        internalResistanceOhms: .1, maxDischargeMa: 1000, maxChargeMa: 500, minSoc: .05 },
                    evidence: { basis: "configured", conditions: "Synthetic reference pack:1000mAh and3.0–4.2V OCV assumptions. This is not a selected cell, BMS, safe charging recipe or measured discharge curve.", notes: "Use actual pack OCV/SOC, temperature/current-dependent impedance, capacity and protection ratings. Charging support is an energy-accounting scenario, not a charge controller." } } } },
        { templateId: "battery-aa-4x", category: "power", label: "4×AA battery pack", shortDesc: "6V nominal alkaline pack · editable DC source, no discharge model", defaultValue: "6V", spec: { name: "4×AA pack", kind: "battery", voltage: "6V", value: "6V", props: { chemistry: "alkaline" } } }, {
            templateId: "battery-9v",
            category: "power",
            label: "9V Battery",
            shortDesc: "9V block with top snap terminals (+ / -)",
            defaultValue: "9V",
            spec: {
                name: "9V Battery",
                kind: "battery",
                voltage: "9V",
                value: "9V",
                pins: {
                    top: [
                        { id: "POS", label: "+", role: "power_vin", voltage: "9V" },
                        { id: "NEG", label: "-", role: "gnd" },
                    ],
                },
            },
        },
        {
            templateId: "battery-lipo",
            category: "power",
            label: "3.7V LiPo Pouch",
            shortDesc: "Flat rechargeable pouch with red / black leads",
            defaultValue: "3.7V",
            spec: {
                name: "LiPo Pouch",
                kind: "battery",
                props: { chemistry: "lipo" },
                voltage: "3.7V",
                value: "3.7V",
                pins: {
                    left: [{ id: "NEG", label: "-", role: "gnd" }],
                    right: [{ id: "POS", label: "+", role: "power_vin", voltage: "3.7V" }],
                },
            },
        },
        {
            templateId: "battery-18650",
            category: "power",
            label: "3.7V 18650 Cell",
            shortDesc: "Cylindrical Li-ion cell (- left, + right)",
            defaultValue: "3.7V",
            spec: {
                name: "18650 Cell", kind: "battery", voltage: "3.7V", value: "3.7V",
                pins: { left: [{ id: "NEG", label: "-", role: "gnd" }], right: [{ id: "POS", label: "+", role: "power_vin", voltage: "3.7V" }] },
            },
        }],
    guide: {
        kind: "battery",
        title: "DC Battery Source",
        designator: "BAT",
        category: "power",
        summary: "Portable DC power source. Always verify battery voltage stays within your board's VIN or regulator limits.",
        howItWorks: "Supplies DC voltage between Positive (+) and Negative (− / GND). Alkaline 9V batteries work well for low-current VIN inputs; LiPo/18650 (3.7V nominal, 4.2V full) power portable 3.3V projects via an LDO or boost converter.",
        pinGuide: [
            { pin: "Positive (+)", cue: "Red wire / smaller snap stud on 9V / button-top end on 18650." },
            { pin: "Negative (−)", cue: "Black wire / larger hexagonal snap on 9V / flat end on 18650." },
        ],
        tips: [
            "Never feed a 9V battery directly into a 5V or 3.3V pin — use VIN or a dedicated voltage regulator!",
            "Always use a protection board (BMS / TP4056) when working with bare 18650 / LiPo cells.",
        ],
        properties: [
            { key: "nominalVoltageV", presets: [3.3, 5, 9, 12].map(value => ({ label: value + "V", value })), label: "Nominal Voltage", unit: "V", type: "number", min: 1.2, max: 48, step: 0.1, defaultValue: 9 },
            {
                key: "chemistry",
                label: "Chemistry",
                type: "select",
                options: [
                    { value: "alkaline", label: "Alkaline (9V / AA)" },
                    { value: "lipo", label: "Li-Ion / LiPo (3.7V nominal)" },
                    { value: "lifepo4", label: "LiFePO4 (3.2V nominal)" },
                    { value: "nimh", label: "NiMH Rechargeable (1.2V/cell)" },
                ],
                defaultValue: "alkaline",
            },
            { key: "capacityMah", label: "Capacity", unit: "mAh", type: "number", min: 50, max: 20000, step: 50, defaultValue: 550 },
            { key: "maxCurrentMa", label: "Continuous Current Rating", unit: "mA", type: "number", min: 0, max: 1000000, step: 1, defaultValue: 0,
                hint: "Enter a verified pack/source rating. 0 leaves the rating unspecified; capacity in mAh does not determine this limit." },
            { key: "internalResistanceOhms", label: "DC Source Resistance", unit: "Ω", type: "number", min: 0.001, max: 1000000, step: 0.01, defaultValue: 0.5,
                hint: "Configured steady-state impedance, not a battery discharge/temperature model. The 0.5Ω default is an assumption." },
        ],
    },
    hydrateProps: (board): ComponentPropsMap => { const v = board.voltage?.min ?? parseFloat(board.value ?? ""); return { ...(Number.isFinite(v) && v > 0 ? { nominalVoltageV: v } : {}), ...(/lipo|18650|li-?ion/i.test(board.value ?? "") ? { chemistry: "lipo" } : {}) }; },
    formatValue: (props, fallback) => Number(props.nominalVoltageV) > 0 ? props.nominalVoltageV + "V" : fallback,
    propertyPatch: props => Number(props.nominalVoltageV) > 0 ? { voltage: props.nominalVoltageV + "V" } : {},
};
