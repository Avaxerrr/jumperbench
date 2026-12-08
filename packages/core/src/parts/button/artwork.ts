import type { PositionedBoard } from "../../layout.js";
import type { ThemeMode } from "../../presets.js";
import { renderPhysicalComponent } from "../physicalPackages.js";
import { renderDiscreteArtwork } from "../discreteArtwork.js";
export function renderArtwork(pb: PositionedBoard, theme: ThemeMode): string {
    const physical = renderPhysicalComponent(pb, theme);
    if (physical)
        return physical;
    return renderDiscreteArtwork(pb, theme, ctx => {
        const { cx, cy } = ctx;
        let glyph = "";
        const s = 32;
        const bx = cx - s / 2;
        const by = cy - s / 2;
        glyph = [
            `<g filter="url(#jb-part-shadow)">`,
            // Four physical legs, paired into the existing two electrical contacts.
            `<path d="M ${cx - 16} ${cy - 10} H ${cx - 24} V ${cy + 10} H ${cx - 16} M ${cx + 16} ${cy - 10} H ${cx + 24} V ${cy + 10} H ${cx + 16}" fill="none" stroke="url(#jb-metal-v)" stroke-width="3.5" stroke-linejoin="round" />`,
            `<rect x="${bx}" y="${by}" width="${s}" height="${s}" rx="4.5" fill="url(#jb-metal-v)" stroke="#475569" stroke-width="1.4" />`,
            `<rect x="${bx + 2.5}" y="${by + 2.5}" width="${s - 5}" height="${s - 5}" rx="3" fill="none" stroke="#FFFFFF" stroke-width="0.8" opacity="0.55" />`,
            `<circle cx="${bx + 5.5}" cy="${by + 5.5}" r="2.1" fill="#1E293B" stroke="#64748B" stroke-width="0.6" />`,
            `<circle cx="${bx + s - 5.5}" cy="${by + 5.5}" r="2.1" fill="#1E293B" stroke="#64748B" stroke-width="0.6" />`,
            `<circle cx="${bx + 5.5}" cy="${by + s - 5.5}" r="2.1" fill="#1E293B" stroke="#64748B" stroke-width="0.6" />`,
            `<circle cx="${bx + s - 5.5}" cy="${by + s - 5.5}" r="2.1" fill="#1E293B" stroke="#64748B" stroke-width="0.6" />`,
            `<circle cx="${cx}" cy="${cy}" r="10.2" fill="#0F172A" opacity="0.35" />`,
            `<circle cx="${cx}" cy="${cy}" r="8.6" fill="url(#jb-ic-pkg)" stroke="#38BDF8" stroke-width="1.5" />`,
            `<circle cx="${cx}" cy="${cy}" r="8" fill="url(#jb-led-highlight)" opacity="0.55" />`,
            `</g>`,
        ].join("");
        return glyph;
    }, {});
}
