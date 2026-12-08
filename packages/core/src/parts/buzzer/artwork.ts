import type { PositionedBoard } from "../../layout.js";
import type { ThemeMode } from "../../presets.js";
import { renderPhysicalComponent } from "../physicalPackages.js";
import { renderDiscreteArtwork } from "../discreteArtwork.js";
export function renderArtwork(pb: PositionedBoard, theme: ThemeMode): string {
    const physical = renderPhysicalComponent(pb, theme);
    if (physical)
        return physical;
    return renderDiscreteArtwork(pb, theme, ctx => {
        const { cx, cy, positivePin } = ctx;
        let glyph = "";
        glyph = [
            `<g filter="url(#jb-part-shadow)">`,
            `<circle cx="${cx}" cy="${cy}" r="18" fill="url(#jb-ic-pkg)" stroke="#EAB308" stroke-width="1.6" />`,
            `<circle cx="${cx}" cy="${cy}" r="14.5" fill="none" stroke="#475569" stroke-width="0.8" opacity="0.65" />`,
            `<circle cx="${cx}" cy="${cy}" r="5.2" fill="#090D16" stroke="url(#jb-metal-v)" stroke-width="1.5" />`,
            `<circle cx="${cx}" cy="${cy}" r="2.2" fill="url(#jb-gold-pad)" opacity="0.8" />`,
            `<text x="${cx + (positivePin && positivePin.x > cx ? 9.5 : -9.5)}" y="${cy + (positivePin && positivePin.y > cy ? 12 : -6.5)}" text-anchor="middle" fill="#FDE047" font-size="9.5" font-weight="900">+</text>`,
            `</g>`,
        ].join("");
        return glyph;
    }, {});
}
