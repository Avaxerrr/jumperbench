import type { PositionedBoard } from "../layout.js";
import type { ThemeMode } from "../presets.js";
import { escapeXml } from "../silhouettes/helpers.js";
function context(pb: PositionedBoard, theme: ThemeMode, drawLeads: boolean) {
    const { board, rect, pins } = pb;
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2 - 4;
    const leadOuter = theme === "light" ? "#475569" : "#94A3B8";
    const leadInner = theme === "light" ? "#CBD5E1" : "#E2E8F0";
    const bodyBorder = theme === "light" ? "#334155" : "#94A3B8";
    const titleColor = theme === "light" ? "#0F172A" : "#F1F5F9";
    const fillSoft = theme === "light" ? "#FFFFFF" : "#1E293B";
    const positivePin = pins.find((pin) => ["POS", "A"].includes(pin.pin.id.toUpperCase()));
    const negativePin = pins.find((pin) => ["NEG", "K"].includes(pin.pin.id.toUpperCase()));
    const terminalAngle = (positiveOnRight = false) => {
        if (!positivePin || !negativePin)
            return 0;
        const direction = positiveOnRight ? 1 : -1;
        return Math.atan2(direction * (positivePin.y - negativePin.y), direction * (positivePin.x - negativePin.x)) * 180 / Math.PI;
    };
    const orientGlyph = (markup: string, angle: number) => {
        if (Math.abs(angle) === 180) {
            // Mirror across the body instead of turning it upside down: preserve the top
            // highlight and the printed signs' baseline when the terminals trade sides.
            const upright = markup.replace(/<text x="([^"]+)" y="([^"]+)"/g, (_match, x: string, y: string) => `<text transform="translate(${2 * Number(x)} 0) scale(-1 1)" x="${x}" y="${y}"`);
            return `<g data-polarity-angle="${angle}" transform="translate(${2 * cx} 0) scale(-1 1)">${upright}</g>`;
        }
        // Keep printed text upright while the body, stripe and terminals change orientation.
        const upright = markup.replace(/<text x="([^"]+)" y="([^"]+)"/g, `<text transform="rotate(${-angle} $1 $2)" x="$1" y="$2"`);
        return `<g data-polarity-angle="${angle}" transform="rotate(${angle} ${cx} ${cy})">${upright}</g>`;
    };
    // Shaded tinned-copper leads from each pin contact straight into the component body (zero gaps).
    // Upright LED draws its own authentic vertical / bent legs straight from the epoxy base collar.
    const leadLines = !drawLeads
        ? ""
        : pins
            .map((pp) => {
            if (pp.pin.side === "left" || pp.pin.side === "right") {
                return [
                    `<line x1="${pp.x}" y1="${pp.y}" x2="${cx}" y2="${pp.y}" stroke="${leadOuter}" stroke-width="3.2" stroke-linecap="round" />`,
                    `<line x1="${pp.x}" y1="${pp.y - 0.5}" x2="${cx}" y2="${pp.y - 0.5}" stroke="${leadInner}" stroke-width="1.2" stroke-linecap="round" opacity="0.9" />`,
                ].join("");
            }
            return [
                `<line x1="${pp.x}" y1="${pp.y}" x2="${pp.x}" y2="${cy}" stroke="${leadOuter}" stroke-width="3.2" stroke-linecap="round" />`,
                `<line x1="${pp.x - 0.5}" y1="${pp.y}" x2="${pp.x - 0.5}" y2="${cy}" stroke="${leadInner}" stroke-width="1.2" stroke-linecap="round" opacity="0.9" />`,
            ].join("");
        })
            .join("");
    return { board, rect, pins, cx, cy, leadOuter, leadInner, bodyBorder, titleColor, fillSoft, positivePin, negativePin, terminalAngle, orientGlyph, leadLines };
}
export type DiscreteArtworkContext = ReturnType<typeof context>;
/** Draw leads and caption using the same positioned terminals used by the wire router. */
export function renderDiscreteArtwork(pb: PositionedBoard, theme: ThemeMode, body: (ctx: DiscreteArtworkContext) => string, options: {
    drawLeads?: boolean;
    labelAbove?: boolean;
} = {}): string {
    const ctx = context(pb, theme, options.drawLeads !== false);
    const { board, rect, pins, cx, titleColor, leadLines } = ctx;
    const subtitle = board.value ?? board.voltage?.raw;
    const label = subtitle ? board.name + " · " + subtitle : board.name;
    const labelY = options.labelAbove && pins.some(p => p.pin.side === "bottom") ? rect.y - 4 : rect.y + rect.height - 2;
    return leadLines + body(ctx) + `<text x="${cx}" y="${labelY}" text-anchor="middle" fill="${titleColor}" font-size="11" font-weight="700">${escapeXml(label)}</text>`;
}
