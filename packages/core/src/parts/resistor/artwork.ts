import type { PositionedBoard } from "../../layout.js";
import type { ThemeMode } from "../../presets.js";
import { renderPhysicalComponent } from "../physicalPackages.js";
import { renderDiscreteArtwork } from "../discreteArtwork.js";
import { parseResistorColorBands } from "../resistor/colorBands.js";
export function renderArtwork(pb: PositionedBoard, theme: ThemeMode): string {
    const physical = renderPhysicalComponent(pb, theme);
    if (physical)
        return physical;
    return renderDiscreteArtwork(pb, theme, ctx => {
        const { board, cx, cy } = ctx;
        let glyph = "";
        const bands = parseResistorColorBands(board.value);
        const bx = cx - 28;
        const bodyPath = [
            `M ${bx + 7} ${cy - 10.5}`,
            `C ${bx + 13} ${cy - 10.5}, ${bx + 15} ${cy - 8}, ${bx + 19} ${cy - 8}`,
            `L ${bx + 37} ${cy - 8}`,
            `C ${bx + 41} ${cy - 8}, ${bx + 43} ${cy - 10.5}, ${bx + 49} ${cy - 10.5}`,
            `C ${bx + 54} ${cy - 10.5}, ${bx + 56} ${cy - 6.5}, ${bx + 56} ${cy}`,
            `C ${bx + 56} ${cy + 6.5}, ${bx + 54} ${cy + 10.5}, ${bx + 49} ${cy + 10.5}`,
            `C ${bx + 43} ${cy + 10.5}, ${bx + 41} ${cy + 8}, ${bx + 37} ${cy + 8}`,
            `L ${bx + 19} ${cy + 8}`,
            `C ${bx + 15} ${cy + 8}, ${bx + 13} ${cy + 10.5}, ${bx + 7} ${cy + 10.5}`,
            `C ${bx + 2} ${cy + 10.5}, ${bx} ${cy + 6.5}, ${bx} ${cy}`,
            `C ${bx} ${cy - 6.5}, ${bx + 2} ${cy - 10.5}, ${bx + 7} ${cy - 10.5} Z`,
        ].join(" ");
        const bandSpecs = [
            { x: bx + 8, w: 4.8, y: cy - 9.8, h: 19.6 },
            { x: bx + 18.5, w: 4.6, y: cy - 7.8, h: 15.6 },
            { x: bx + 27.5, w: 4.6, y: cy - 7.8, h: 15.6 },
            { x: bx + 42.5, w: 4.6, y: cy - 9.8, h: 19.6 },
        ];
        const bandRects = bands
            ? bands
                .map((col, i) => {
                const s = bandSpecs[i];
                if (!s)
                    return "";
                return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="0.8" fill="${col}" />`;
            })
                .join("")
            : "";
        glyph = [
            `<g filter="url(#jb-part-shadow)">`,
            // Lead ferrule collars
            `<rect x="${bx - 2.5}" y="${cy - 3.5}" width="4" height="7" rx="1" fill="url(#jb-metal-v)" />`,
            `<rect x="${bx + 54.5}" y="${cy - 3.5}" width="4" height="7" rx="1" fill="url(#jb-metal-v)" />`,
            // Contoured ceramic body
            `<path d="${bodyPath}" fill="url(#jb-resistor-ceramic)" />`,
            // Dynamic 4-band EIA stripes
            bandRects,
            // Cylindrical glossy specular strip along upper curve
            `<path d="M ${bx + 5} ${cy - 5.2} H ${bx + 51}" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" opacity="0.34" />`,
            // Crisp contour outline
            `<path d="${bodyPath}" fill="none" stroke="${theme === "light" ? "#78350F" : "#D97706"}" stroke-width="1.25" opacity="0.85" />`,
            `</g>`,
        ].join("");
        return glyph;
    }, {});
}
