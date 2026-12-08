import type { PositionedBoard } from "../layout.js";
export interface LedColorPreset {
    name: string;
    hex: string;
}
export const LED_COLOR_PRESETS: readonly LedColorPreset[] = [
    { name: "Red", hex: "#EF4444" },
    { name: "Green", hex: "#22C55E" },
    { name: "Blue", hex: "#2563EB" },
    { name: "Cyan", hex: "#06B6D4" },
    { name: "Yellow", hex: "#EAB308" },
    { name: "Amber", hex: "#F59E0B" },
    { name: "Orange", hex: "#F97316" },
    { name: "Purple", hex: "#9333EA" },
    { name: "Pink", hex: "#EC4899" },
    { name: "Warm White", hex: "#FEF3C7" },
    { name: "White", hex: "#F8FAFC" },
] as const;
const NAMED_LED_HEX: Array<[
    RegExp,
    string
]> = [
    [/warm\s*white/i, "#FEF3C7"],
    [/cool\s*white|daylight/i, "#E0F2FE"],
    [/ice\s*blue|sky/i, "#38BDF8"],
    [/cyan|aqua|turquoise/i, "#06B6D4"],
    [/teal/i, "#14B8A6"],
    [/emerald/i, "#10B981"],
    [/lime|chartreuse/i, "#84CC16"],
    [/mint/i, "#34D399"],
    [/green/i, "#22C55E"],
    [/indigo/i, "#6366F1"],
    [/blue/i, "#2563EB"],
    [/uv|ultra\s*violet|violet|purple/i, "#9333EA"],
    [/magenta|fuchsia/i, "#D946EF"],
    [/pink|rose/i, "#EC4899"],
    [/coral|salmon/i, "#FB7185"],
    [/amber|gold/i, "#F59E0B"],
    [/yellow/i, "#EAB308"],
    [/orange/i, "#F97316"],
    [/white|clear/i, "#F8FAFC"],
    [/ir|infrared/i, "#64748B"],
    [/crimson|ruby|red/i, "#EF4444"],
];
function parseHexRgb(hex: string): [
    number,
    number,
    number
] | null {
    const m = hex.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!m || !m[1])
        return null;
    const raw = m[1];
    if (raw.length === 3) {
        return [
            parseInt(raw[0]! + raw[0]!, 16),
            parseInt(raw[1]! + raw[1]!, 16),
            parseInt(raw[2]! + raw[2]!, 16),
        ];
    }
    return [
        parseInt(raw.slice(0, 2), 16),
        parseInt(raw.slice(2, 4), 16),
        parseInt(raw.slice(4, 6), 16),
    ];
}
function rgbToHex(r: number, g: number, b: number): string {
    const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
    return ("#" +
        [clamp(r), clamp(g), clamp(b)]
            .map((c) => c.toString(16).padStart(2, "0"))
            .join("")
            .toUpperCase());
}
function mixRgb(a: [
    number,
    number,
    number
], b: [
    number,
    number,
    number
], t: number): string {
    return rgbToHex(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
}
/**
 * Resolves ANY LED color — named color ("Blue", "Warm White", "Magenta", "Cyan", etc.)
 * OR any arbitrary CSS hex color ("#00E5FF", "#FF22AA") — into a 3D shaded epoxy palette.
 */
export function resolveLedColorPalette(value: string | undefined, boardColor?: string): {
    main: string;
    rim: string;
    deep: string;
} {
    const candidates = [value, boardColor].filter(Boolean) as string[];
    let baseHex: string | null = null;
    for (const raw of candidates) {
        const hexMatch = raw.match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/i);
        if (hexMatch) {
            baseHex = hexMatch[0];
            break;
        }
        for (const [re, hex] of NAMED_LED_HEX) {
            if (re.test(raw)) {
                baseHex = hex;
                break;
            }
        }
        if (baseHex)
            break;
    }
    const rgb = parseHexRgb(baseHex ?? "#EF4444") ?? [239, 68, 68];
    const main = rgbToHex(rgb[0], rgb[1], rgb[2]);
    const rim = mixRgb(rgb, [255, 255, 255], 0.42);
    const deep = mixRgb(rgb, [8, 12, 24], 0.36);
    return { main, rim, deep };
}
export function ceramicCapCode(value: string | undefined): string {
    if (!value)
        return "104";
    const m = value.trim().match(/^(\d+(?:\.\d+)?)\s*(pF|nF|uF|µF)/i);
    if (!m || !m[1] || !m[2])
        return value.slice(0, 4);
    const num = Number(m[1]);
    const unit = m[2].toLowerCase();
    const pf = unit === "pf" ? num : unit === "nf" ? num * 1000 : num * 1000000;
    if (pf < 100)
        return String(Math.round(pf));
    const exp = Math.floor(Math.log10(pf)) - 1;
    const sig = Math.round(pf / Math.pow(10, exp));
    return `${sig}${Math.max(0, exp)}`;
}
export function is9VBattery(board: PositionedBoard["board"]): boolean {
    const text = `${board.name} ${board.value ?? ""} ${board.voltage?.raw ?? ""}`;
    return /\b9\s*v\b/i.test(text);
}
