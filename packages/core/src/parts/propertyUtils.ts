export type ComponentPropValue = string | number | boolean;
export type ComponentPropsMap = Record<string, ComponentPropValue>;
export interface ComponentPropertyDef {
    key: string;
    label: string;
    unit?: string;
    type: "number" | "select" | "text";
    options?: ReadonlyArray<{
        value: string;
        label: string;
    }>;
    min?: number;
    max?: number;
    step?: number;
    placeholder?: string;
    defaultValue: ComponentPropValue;
    hint?: string;
    advanced?: boolean;
    presets?: ReadonlyArray<{
        label: string;
        value: ComponentPropValue;
    }>;
}
export interface ResistorBandMeaning {
    position: string;
    colorName: string;
    hex: string;
    meaning: string;
}
export interface ComponentGuide {
    kind: string;
    title: string;
    designator: string;
    category: "power" | "passive" | "active" | "electromechanical";
    summary: string;
    howItWorks: string;
    pinGuide: Array<{
        pin: string;
        cue: string;
    }>;
    formula?: {
        label: string;
        expression: string;
        note: string;
    };
    tips: string[];
    properties: readonly ComponentPropertyDef[];
}
const DIGIT_BANDS: ReadonlyArray<{
    name: string;
    hex: string;
}> = [
    { name: "Black", hex: "#111827" },
    { name: "Brown", hex: "#78350F" },
    { name: "Red", hex: "#DC2626" },
    { name: "Orange", hex: "#EA580C" },
    { name: "Yellow", hex: "#EAB308" },
    { name: "Green", hex: "#16A34A" },
    { name: "Blue", hex: "#2563EB" },
    { name: "Violet", hex: "#7C3AED" },
    { name: "Gray", hex: "#64748B" },
    { name: "White", hex: "#F8FAFC" },
];
/** Parses human resistance strings like "220Ω", "4.7k", "10kΩ", "1M" into Ohms. */
export function parseOhmsString(raw: string | undefined): number | null {
    if (!raw)
        return null;
    const m = raw.trim().match(/^(\d+(?:\.\d+)?)\s*([kKmM]?)\s*[Ωohm]*$/i);
    if (!m || !m[1])
        return null;
    let val = Number(m[1]);
    if (!Number.isFinite(val) || val <= 0)
        return null;
    const suffix = (m[2] ?? "").toLowerCase();
    if (suffix === "k")
        val *= 1000;
    else if (suffix === "m")
        val *= 1000000;
    return val;
}
/** Formats Ohms into crisp standard maker notation (e.g. 220Ω, 4.7kΩ, 1MΩ). */
export function formatOhms(ohms: number): string {
    if (!Number.isFinite(ohms) || ohms <= 0)
        return "220Ω";
    if (ohms >= 1000000) {
        const v = Number((ohms / 1000000).toFixed(2));
        return `${v}MΩ`;
    }
    if (ohms >= 1000) {
        const v = Number((ohms / 1000).toFixed(2));
        return `${v}kΩ`;
    }
    const v = Number(ohms.toFixed(1));
    return `${v}Ω`;
}
/** Parses capacitance strings like "100µF", "10uF", "100nF", "22pF" into microfarads (µF). */
export function parseCapacitanceUf(raw: string | undefined): number | null {
    if (!raw)
        return null;
    const m = raw.trim().match(/^(\d+(?:\.\d+)?)\s*(p|n|u|µ|m)?f?$/i);
    if (!m || !m[1])
        return null;
    const val = Number(m[1]);
    if (!Number.isFinite(val) || val <= 0)
        return null;
    const unit = (m[2] ?? "u").toLowerCase();
    if (unit === "p")
        return val / 1000000;
    if (unit === "n")
        return val / 1000;
    if (unit === "m")
        return val * 1000;
    return val;
}
export function formatCapacitance(uf: number): string {
    if (!Number.isFinite(uf) || uf <= 0)
        return "100µF";
    if (uf < 0.001)
        return `${Number((uf * 1000000).toFixed(1))}pF`;
    if (uf < 1)
        return `${Number((uf * 1000).toFixed(1))}nF`;
    return `${Number(uf.toFixed(2))}µF`;
}
/** Returns typical LED forward voltage (Vf) in Volts based on emission color. */
export function inferLedForwardVoltage(colorValue: string | undefined): number {
    const s = (colorValue ?? "red").toLowerCase();
    if (/ir|infrared/.test(s))
        return 1.4;
    if (/red|crimson|ruby/.test(s))
        return 2.0;
    if (/orange|amber|yellow/.test(s))
        return 2.1;
    if (/green|lime|emerald|mint/.test(s))
        return 2.2;
    if (/blue|cyan|aqua|white|purple|violet|uv|pink|magenta/.test(s))
        return 3.2;
    return 2.0;
}
/** Decodes a resistor value in Ohms into human-readable 4-band EIA color meanings. */
export function decodeResistorBands(ohms: number, tolerancePct = 5): ResistorBandMeaning[] {
    const safeOhms = Number.isFinite(ohms) && ohms >= 1 ? ohms : 220;
    let exp = Math.floor(Math.log10(safeOhms)) - 1;
    let sig = Math.round(safeOhms / Math.pow(10, exp));
    if (sig >= 100) {
        sig = Math.round(sig / 10);
        exp += 1;
    }
    const d1 = Math.max(0, Math.min(9, Math.floor(sig / 10)));
    const d2 = Math.max(0, Math.min(9, sig % 10));
    const b1 = DIGIT_BANDS[d1]!;
    const b2 = DIGIT_BANDS[d2]!;
    let multName = "Black";
    let multHex = "#111827";
    let multLabel = "×1 Ω";
    if (exp === -1) {
        multName = "Gold";
        multHex = "#D97706";
        multLabel = "×0.1 Ω";
    }
    else if (exp === -2) {
        multName = "Silver";
        multHex = "#94A3B8";
        multLabel = "×0.01 Ω";
    }
    else {
        const clampedExp = Math.max(0, Math.min(9, exp));
        const bm = DIGIT_BANDS[clampedExp]!;
        multName = bm.name;
        multHex = bm.hex;
        const factor = Math.pow(10, clampedExp);
        multLabel =
            factor >= 1000000
                ? `×${factor / 1000000}M Ω`
                : factor >= 1000
                    ? `×${factor / 1000}k Ω`
                    : `×${factor} Ω`;
    }
    const tolBand = tolerancePct <= 1
        ? { name: "Brown", hex: "#78350F", meaning: "±1% precision" }
        : tolerancePct <= 2
            ? { name: "Red", hex: "#DC2626", meaning: "±2% tolerance" }
            : tolerancePct >= 10
                ? { name: "Silver", hex: "#94A3B8", meaning: "±10% tolerance" }
                : { name: "Gold", hex: "#D97706", meaning: "±5% standard" };
    return [
        { position: "Band 1 (1st Digit)", colorName: b1.name, hex: b1.hex, meaning: `Digit ${d1}` },
        { position: "Band 2 (2nd Digit)", colorName: b2.name, hex: b2.hex, meaning: `Digit ${d2}` },
        { position: "Band 3 (Multiplier)", colorName: multName, hex: multHex, meaning: multLabel },
        { position: "Band 4 (Tolerance)", colorName: tolBand.name, hex: tolBand.hex, meaning: tolBand.meaning },
    ];
}
