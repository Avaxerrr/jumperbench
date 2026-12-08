import type { PositionedBoard } from "../../layout.js";
import type { ThemeMode } from "../../presets.js";
import { renderPhysicalComponent } from "../physicalPackages.js";
import { renderDiscreteArtwork } from "../discreteArtwork.js";
export function renderArtwork(pb: PositionedBoard, theme: ThemeMode): string {
    const physical = renderPhysicalComponent(pb, theme);
    if (physical)
        return physical;
    return renderDiscreteArtwork(pb, theme, ctx => {
        const { cx, cy, bodyBorder, terminalAngle, orientGlyph } = ctx;
        let glyph = "";
        const bx = cx - 23;
        const by = cy - 9.5;
        glyph = [
            `<g filter="url(#jb-part-shadow)">`,
            `<rect x="${bx}" y="${by}" width="46" height="19" rx="4.5" fill="url(#jb-diode-body)" stroke="${bodyBorder}" stroke-width="1.3" />`,
            // Brushed silver cathode (K) band
            `<rect x="${bx + 32}" y="${by + 0.8}" width="8" height="17.4" fill="url(#jb-metal-v)" />`,
            // Specular gloss strip along top edge
            `<line x1="${bx + 4}" y1="${by + 3.4}" x2="${bx + 42}" y2="${by + 3.4}" stroke="#FFFFFF" stroke-width="1.8" opacity="0.24" stroke-linecap="round" />`,
            `</g>`,
        ].join("");
        glyph = orientGlyph(glyph, terminalAngle());
        return glyph;
    }, {});
}
