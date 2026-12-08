import type { PositionedBoard } from "../../layout.js";
import type { ThemeMode } from "../../presets.js";
import { escapeXml } from "../../silhouettes/helpers.js";
import { renderPhysicalComponent } from "../physicalPackages.js";
import { renderDiscreteArtwork } from "../discreteArtwork.js";
import { ceramicCapCode } from "../artworkUtils.js";
export function renderArtwork(pb: PositionedBoard, theme: ThemeMode): string {
    const physical = renderPhysicalComponent(pb, theme);
    if (physical)
        return physical;
    return renderDiscreteArtwork(pb, theme, ctx => {
        const { board, cx, cy, terminalAngle, orientGlyph } = ctx;
        let glyph = "";
        if (board.polarized) {
            // Studio blue metallic cylindrical electrolytic can with brushed aluminum vent cap & white/silver (-) band
            const bx = cx - 23;
            const by = cy - 13.5;
            glyph = [
                `<g filter="url(#jb-part-shadow)">`,
                // Left metallic crimped aluminum cap rim
                `<rect x="${bx - 2}" y="${by + 2}" width="5" height="23" rx="2" fill="url(#jb-metal-v)" stroke="#475569" stroke-width="0.7" />`,
                // Main metallic blue cylindrical can
                `<rect x="${bx}" y="${by}" width="46" height="27" rx="5.5" fill="url(#jb-cap-blue)" stroke="#60A5FA" stroke-width="1.3" />`,
                // Cylindrical top specular sheen
                `<line x1="${bx + 4}" y1="${by + 4}" x2="${bx + 42}" y2="${by + 4}" stroke="#FFFFFF" stroke-width="2" opacity="0.28" stroke-linecap="round" />`,
                // Iconic silver-white cathode (-) polarity stripe
                `<rect x="${bx + 31}" y="${by + 0.8}" width="11.5" height="25.4" rx="1.5" fill="url(#jb-metal-v)" opacity="0.96" />`,
                `<text x="${bx + 36.8}" y="${cy + 4}" text-anchor="middle" fill="#0F172A" font-size="13" font-weight="900">−</text>`,
                `<text x="${bx + 12}" y="${cy + 4}" text-anchor="middle" fill="#EFF6FF" font-size="12" font-weight="800">+</text>`,
                `</g>`,
            ].join("");
        }
        else {
            // Studio dipped orange-ceramic disc capacitor with 3D dome gradient & printed EIA code
            const code = ceramicCapCode(board.value);
            glyph = [
                `<g filter="url(#jb-part-shadow)">`,
                `<ellipse cx="${cx}" cy="${cy}" rx="17" ry="13.5" fill="url(#jb-cap-ceramic)" stroke="#FDBA74" stroke-width="1.3" />`,
                `<ellipse cx="${cx - 4}" cy="${cy - 4.5}" rx="7" ry="3.2" fill="#FFFFFF" opacity="0.24" transform="rotate(-18 ${cx - 4} ${cy - 4.5})" />`,
                `<text x="${cx}" y="${cy + 3.8}" text-anchor="middle" fill="#271300" font-size="9.5" font-weight="800" font-family="ui-monospace, monospace">${escapeXml(code)}</text>`,
                `</g>`,
            ].join("");
        }
        if (board.polarized)
            glyph = orientGlyph(glyph, terminalAngle());
        return glyph;
    }, {});
}
