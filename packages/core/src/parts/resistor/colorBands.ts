const DIGIT_COLORS = [
    "#18181B", // 0 Black
    "#7C2D12", // 1 Brown
    "#DC2626", // 2 Red
    "#EA580C", // 3 Orange
    "#EAB308", // 4 Yellow
    "#16A34A", // 5 Green
    "#2563EB", // 6 Blue
    "#9333EA", // 7 Violet
    "#64748B", // 8 Grey
    "#F8FAFC", // 9 White
] as const;
const MULTIPLIER_COLORS: Record<number, string> = {
    [-2]: "#CBD5E1", // Silver (0.01)
    [-1]: "#D97706", // Gold (0.1)
    0: "#18181B",
    1: "#7C2D12",
    2: "#DC2626",
    3: "#EA580C",
    4: "#EAB308",
    5: "#16A34A",
    6: "#2563EB",
    7: "#9333EA",
};
/**
 * Parses a human resistor string like "220Ω", "330R", "4.7k", "10kΩ", "1M" into
 * 4 standard resistor band hex colors `[d1, d2, mult, tolerance(gold)]`.
 */
export function parseResistorColorBands(rawValue: string | undefined): [
    string,
    string,
    string,
    string
] | null {
    if (!rawValue)
        return null;
    const cleaned = rawValue.trim().replace(/ohms?|Ω|ω/gi, "").trim();
    const match = cleaned.match(/^(\d+(?:\.\d+)?)\s*([kKmMrR]?)$/);
    if (!match || !match[1])
        return null;
    let ohms = Number(match[1]);
    const unit = (match[2] ?? "").toUpperCase();
    if (unit === "K")
        ohms *= 1000;
    else if (unit === "M")
        ohms *= 1000000;
    if (!Number.isFinite(ohms) || ohms <= 0)
        return null;
    let exp = Math.floor(Math.log10(ohms)) - 1;
    let sig = Math.round(ohms / Math.pow(10, exp));
    if (sig >= 100) {
        sig = Math.round(sig / 10);
        exp += 1;
    }
    if (sig < 10) {
        sig *= 10;
        exp -= 1;
    }
    const d1 = Math.floor(sig / 10);
    const d2 = sig % 10;
    const c1 = DIGIT_COLORS[d1];
    const c2 = DIGIT_COLORS[d2];
    const cm = MULTIPLIER_COLORS[exp];
    if (!c1 || !c2 || !cm)
        return null;
    return [c1, c2, cm, "#D97706"]; // Gold 5% tolerance band
}
