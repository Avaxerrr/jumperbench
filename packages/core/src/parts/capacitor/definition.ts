import { PART_ICONS } from "../iconCatalog.js";
import { hasNamedPolarityPair } from "../terminals.js";
import { capacitorOvervoltageRule } from "./safety.js";
import { simulation } from "./simulation.js";
import { renderArtwork } from "./artwork.js";
import type { ComponentPropsMap } from "../propertyUtils.js";
import type { ComponentDefinition } from "../types.js";
import { parseCapacitanceUf, formatCapacitance } from "../propertyUtils.js";
import { additionalPresets } from "./presets.js";
export const definition: ComponentDefinition = {
    mechanical: board => {
      const film = board.props?.capType === "film";
      const disc = board.props?.capType === "ceramic" || !board.polarized && board.props?.capType !== "electrolytic";
      const size = (key: string, fallback: number) => {
        const n = Number(board.props?.[key]);
        return n > 0 && n <= 500 ? n : fallback;
      };
      return { model: film ? "box" : disc ? "ceramic" : "capacitor",
        width: size("bodyWidthMm", film ? 10 : disc ? 5 : 8), depth: size("bodyDepthMm", film ? 4 : disc ? 2 : 8),
        height: size("bodyHeightMm", film ? 8 : disc ? 6 : 12) };
    },
    icon: PART_ICONS.capacitor,
    kind: "capacitor", label: "Capacitor", category: "passive",
    renderGlyph: renderArtwork,
    terminals: { fixed: true, canSwapPolarity: board => hasNamedPolarityPair(board) && Boolean(board.props?.capType !== "ceramic" && (board.polarized || board.props?.capType === "electrolytic")), layout: "two-lead", pitch: 28, order: board => board.polarized && board.pins.length === 2 && ["POS", "NEG"].every(id => board.pins.some(p => p.id === id)) ? board.pins.map(p => p.id) : null },
    minHeight: board => board.polarized ? 122 : 70,
    simulation,
    safetyRules: [capacitorOvervoltageRule],
    frameless: true,
    defaultPins: {
        left: [{ id: "POS", label: "+", role: "other" }],
        right: [{ id: "NEG", label: "-", role: "other" }],
    },
    templates: [...additionalPresets, {
            templateId: "capacitor-100uf",
            category: "passive",
            label: "Capacitor (100µF)",
            shortDesc: "Electrolytic decoupling cap",
            defaultValue: "100µF",
            spec: {
                name: "Capacitor",
                kind: "capacitor",
                value: "100µF",
                polarized: true,
                pins: {
                    left: [{ id: "POS", label: "+", role: "other", note: "Long leg (+)" }],
                    right: [{ id: "NEG", label: "-", role: "other", note: "Striped side (-)" }],
                },
            },
        }],
    guide: {
        kind: "capacitor",
        title: "Capacitor (Electrolytic / Ceramic)",
        designator: "C",
        category: "passive",
        summary: "Stores electrical charge to smooth power supply ripples, decouple IC noise, or create RC timing circuits.",
        howItWorks: "Acts like a tiny local energy reservoir. Large electrolytic caps (10µF–1000µF) stabilize power rails; small 0.1µF (100nF) ceramic caps filter high-frequency switching noise near chips.",
        pinGuide: [
            { pin: "Positive (+)", cue: "Longer lead on electrolytic cans (connect to higher voltage rail)." },
            { pin: "Negative (−)", cue: "Shorter lead · marked by the bold minus (−) stripe running down the can." },
        ],
        formula: {
            label: "RC Time Constant",
            expression: "τ = R × C",
            note: "Voltage reaches ~63% in 1τ and ~99% in 5τ.",
        },
        tips: [
            "Always choose a rated voltage at least 2× your rail voltage (e.g. 16V or 25V cap on a 5V rail).",
            "Reversing an electrolytic capacitor can make it overheat, vent, or pop — double-check the minus stripe!",
        ],
        properties: [
            ...["Width", "Depth", "Height"].map(axis => ({
              key: `body${axis}Mm`, label: `Body ${axis.toLowerCase()}`, unit: "mm", type: "number" as const,
              min: 0, max: 500, step: .1, defaultValue: 0, advanced: true, hint: "0 uses the package estimate. Saved 3D overrides take precedence.",
            })),
            { key: "capacitanceUf", label: "Capacitance", unit: "µF", type: "number", min: 0.0001, max: 100000, step: 1, defaultValue: 100 },
            { key: "ratedVoltageV", label: "Rated Voltage", unit: "V", type: "number", min: 3, max: 450, step: 1, defaultValue: 25 },
            {
                key: "capType",
                label: "Type",
                type: "select",
                options: [
                    { value: "electrolytic", label: "Electrolytic (Polarized)" },
                    { value: "ceramic", label: "Ceramic (Non-Polar)" },
                    { value: "film", label: "Film (Non-Polar)" },
                ],
                defaultValue: "electrolytic",
            },
        ],
    },
    hydrateProps: (board): ComponentPropsMap => { const n = parseCapacitanceUf(board.value); return n === null ? {} : { capacitanceUf: n }; },
    formatValue: (props, fallback) => Number(props.capacitanceUf) > 0 ? formatCapacitance(Number(props.capacitanceUf)) : fallback,
    propertyPatch: props => ({ polarized: props.capType === "electrolytic" }),
};
