import { PART_ICONS } from "../iconCatalog.js";
import { renderInlineArtwork } from "./inlineArtwork.js";
import type { ComponentPropsMap } from "../propertyUtils.js";
import type { ComponentDefinition } from "../types.js";
import {managedSourceTemplates} from './managementTemplates.js';
export const definition: ComponentDefinition = {
    icon: PART_ICONS.psu,
    kind: "psu", label: "Power Supply (PSU)", category: "power",
    terminals: { fixed: true },
    voltagePins: board => board.props?.benchPsu === true ? [] : Object.values(board.pins ?? {}).flat().filter(pin => typeof pin !== "string" && pin.role?.startsWith("power_") && pin.role !== "power_vin").map(pin => typeof pin === "string" ? pin : pin.id),
    sharedSimulation: true,
    renderInlineGlyph: renderInlineArtwork,
    frameless: false,
    defaultPins: {
        right: [
            { id: "V5", label: "+5V", role: "power_5v", aliases: ["VOUT", "5V", "VCC", "+"] },
            { id: "GND", label: "GND", role: "gnd", aliases: ["-", "NEG"] },
        ],
    },
    templates: [...managedSourceTemplates,{
            templateId: "supply-usb-5v", category: "power", label: "USB5V supply", shortDesc: "Nominal5V USB power-source fixture; bundled cable power",
            spec: { name: "USB5V supply", kind: "psu", visual: "usb-power-source", voltage: "5V", props: { outputVoltageV: 5, maxCurrentA: .5 },
              pins: { right: [{ id: "USB", label: "USB5V", role: "usb_power", voltage: "5V", note: "Bundled USB power/return cable port; use a board USB port, not a raw GPIO. This is an editable nominal-source fixture, not USB-PD negotiation." }] } },
        }, {
            templateId: "bench-psu",
            category: "power",
            label: "Bench Power Supply",
            shortDesc: "USB 5V, adjustable barrel and binding posts · independent channels",
            spec: {
                name: "Bench Power Supply",
                subtitle: "USB · Barrel · Binding posts",
                kind: "psu",
                visual: "bench-psu",
                props: {
                    benchPsu: true, masterEnabled: true,
                    usbEnabled: true, usbCurrentA: 0.5,
                    barrelEnabled: true, barrelVoltageV: 9, barrelCurrentA: 1,
                    dcEnabled: true, dcVoltageV: 5, dcCurrentA: 2,
                },
                pins: {
                    right: [
                        { id: "USB", label: "USB", role: "usb_power", voltage: "5V" },
                        { id: "DC_OUT", label: "Barrel", role: "barrel_power", voltage: "9V" },
                        { id: "V5", label: "+", role: "power_vcc", voltage: "5V", aliases: ["VOUT", "POS"] },
                        { id: "GND", label: "−", role: "gnd", aliases: ["NEG"] },
                    ],
                },
            },
        }],
    guide: {
        kind: "psu",
        title: "Regulated DC Power Supply (PSU)",
        designator: "PSU",
        category: "power",
        summary: "Regulated DC supply. The bench PSU combines USB, barrel and binding-post outputs with independent channel controls.",
        howItWorks: "The bench PSU provides fixed 5V USB and adjustable barrel and binding-post channels. Each channel has an enable switch and current limit; an overload trips that output independently. All outputs share ground.",
        pinGuide: [
            { pin: "V+ Output", cue: "Positive regulated output rail." },
            { pin: "GND", cue: "Must be tied to your microcontroller's GND for shared logic reference." },
        ],
        tips: [
            "Always tie the external PSU's GND to your MCU's GND when controlling servos, LEDs, or MOSFETs.",
        ],
        properties: [
            { key: "outputVoltageV", presets: [3.3, 5, 9, 12].map(value => ({ label: value + "V", value })), label: "Output Voltage", unit: "V", type: "number", min: 0, max: 48, step: 0.1, defaultValue: 5 },
            { key: "maxCurrentA", label: "Max Output Current", unit: "A", type: "number", min: 0.1, max: 30, step: 0.5, defaultValue: 2 },
            { key: "internalResistanceOhms", label: "DC Source Resistance", unit: "Ω", type: "number", min: 0.001, max: 1000000, step: 0.01, defaultValue: 0.5,
                hint: "Numerical DC source impedance. The 0.5Ω default is an assumption; enter a characterized value for your source." },
        ],
    },
    hydrateProps: (board): ComponentPropsMap => { const v = board.voltage?.min ?? parseFloat(board.value ?? ""); return Number.isFinite(v) && v >= 0 ? { outputVoltageV: v } : {}; },
    formatValue: (props, fallback) => props.benchPsu === true ? "3 outputs" : Number.isFinite(Number(props.outputVoltageV)) && Number(props.outputVoltageV) >= 0 ? props.outputVoltageV + "V" + (Number(props.maxCurrentA) > 0 ? " " + props.maxCurrentA + "A" : "") : fallback,
    propertyPatch: props => Number.isFinite(Number(props.outputVoltageV)) && Number(props.outputVoltageV) >= 0 ? { voltage: props.outputVoltageV + "V" } : {},
};
