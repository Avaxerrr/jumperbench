import type { PositionedBoard } from "../../layout.js";
import type { ThemeMode } from "../../presets.js";
import { renderPhysicalComponent } from "../physicalPackages.js";
import { renderDiscreteArtwork } from "../discreteArtwork.js";
import { is9VBattery } from "../artworkUtils.js";
export function renderArtwork(pb: PositionedBoard, theme: ThemeMode): string {
    const physical = renderPhysicalComponent(pb, theme);
    if (physical)
        return physical;
    return renderDiscreteArtwork(pb, theme, ctx => {
        const { board, pins, cx, cy, terminalAngle, orientGlyph } = ctx;
        let glyph = "";
        const hasTopPins = pins.some((p) => p.pin.side === "top");
        if (is9VBattery(board) || hasTopPins) {
            // Studio Duracell-style upright 9V battery block with copper-gold crown + brushed metallic snap terminals
            const bw = 58;
            const bh = 56;
            const bx = cx - bw / 2;
            const by = cy - bh / 2 + 6;
            const posPin = pins.find((p) => p.pin.role !== "gnd");
            const negPin = pins.find((p) => p.pin.role === "gnd");
            const posX = posPin && posPin.pin.side === "top" ? posPin.x : cx - 14;
            const negX = negPin && negPin.pin.side === "top" ? negPin.x : cx + 14;
            glyph = [
                `<g filter="url(#jb-part-shadow)">`,
                // Top brushed metallic snap terminal caps aligned with top pins
                `<rect x="${posX - 5.5}" y="${by - 7.5}" width="11" height="8.5" rx="3" fill="url(#jb-metal-h)" stroke="#475569" stroke-width="1.1" />`,
                `<polygon points="${negX - 7.5},${by - 0.5} ${negX - 4.5},${by - 8} ${negX + 4.5},${by - 8} ${negX + 7.5},${by - 0.5}" fill="url(#jb-metal-h)" stroke="#475569" stroke-width="1.1" />`,
                // Main shaded graphite lower casing
                `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="6.5" fill="url(#jb-batt-dark)" stroke="#D97706" stroke-width="1.5" />`,
                // Glossy metallic copper-gold top crown
                `<path d="M ${bx + 5.5} ${by + 1} H ${bx + bw - 5.5} Q ${bx + bw - 1} ${by + 1} ${bx + bw - 1} ${by + 5.5} V ${by + 19} H ${bx + 1} V ${by + 5.5} Q ${bx + 1} ${by + 1} ${bx + 5.5} ${by + 1} Z" fill="url(#jb-copper-top)" />`,
                `<line x1="${bx + 1}" y1="${by + 19}" x2="${bx + bw - 1}" y2="${by + 19}" stroke="#FDE68A" stroke-width="0.9" opacity="0.65" />`,
                // Vertical soft metallic specular highlight along left side
                `<rect x="${bx + 5}" y="${by + 3}" width="6" height="${bh - 6}" rx="3" fill="#FFFFFF" opacity="0.11" />`,
                `<text x="${cx}" y="${by + 41}" text-anchor="middle" fill="#F8FAFC" font-size="13.5" font-weight="800" font-family="ui-monospace, monospace">9V</text>`,
                `<text x="${posX}" y="${by + 13.5}" text-anchor="middle" fill="#FFFBEB" font-size="10.5" font-weight="900">+</text>`,
                `<text x="${negX}" y="${by + 13.5}" text-anchor="middle" fill="#FFFBEB" font-size="10.5" font-weight="900">−</text>`,
                `</g>`,
            ].join("");
        }
        else {
            // Studio cylindrical Li-ion 18650 / AA cell with metallic caps, insulator groove & glossy jacket
            const bw = 66;
            const bh = 30;
            const bx = cx - bw / 2 - 2;
            const by = cy - bh / 2;
            glyph = [
                `<g filter="url(#jb-part-shadow)">`,
                // Left flat brushed negative cap
                `<rect x="${bx - 3.5}" y="${by + 3}" width="5.5" height="${bh - 6}" rx="1.6" fill="url(#jb-metal-v)" stroke="#475569" stroke-width="1" />`,
                // Main shaded graphite cylindrical body
                `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="5" fill="url(#jb-batt-dark)" stroke="#EF4444" stroke-width="1.4" />`,
                // Glossy red positive shoulder band + subtle crimping groove
                `<rect x="${bx + bw - 22}" y="${by + 0.8}" width="21" height="${bh - 1.6}" rx="3.2" fill="url(#jb-batt-red)" />`,
                `<line x1="${bx + bw - 5}" y1="${by + 1.5}" x2="${bx + bw - 5}" y2="${by + bh - 1.5}" stroke="#FFFFFF" stroke-width="1.2" opacity="0.45" />`,
                // Right raised brushed positive button terminal
                `<rect x="${bx + bw}" y="${by + 6.5}" width="7" height="${bh - 13}" rx="2.2" fill="url(#jb-metal-v)" stroke="#475569" stroke-width="1.1" />`,
                // Cylindrical gloss reflection line
                `<line x1="${bx + 4}" y1="${by + 4.5}" x2="${bx + bw - 4}" y2="${by + 4.5}" stroke="#FFFFFF" stroke-width="2.2" opacity="0.22" stroke-linecap="round" />`,
                `<text x="${bx + 15}" y="${cy + 4}" text-anchor="middle" fill="#CBD5E1" font-size="13" font-weight="900">−</text>`,
                `<text x="${bx + bw - 12}" y="${cy + 4.5}" text-anchor="middle" fill="#FFFFFF" font-size="13" font-weight="900">+</text>`,
                `</g>`,
            ].join("");
        }
        if (!is9VBattery(board) && !pins.some(p => p.pin.side === "top"))
            glyph = orientGlyph(glyph, terminalAngle(true));
        return glyph;
    }, {});
}
