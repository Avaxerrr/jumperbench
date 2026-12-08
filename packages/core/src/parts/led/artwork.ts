import type { PositionedBoard } from "../../layout.js";
import type { ThemeMode } from "../../presets.js";
import { renderPhysicalComponent } from "../physicalPackages.js";
import { renderDiscreteArtwork } from "../discreteArtwork.js";
import { resolveLedColorPalette } from "../artworkUtils.js";
export function renderArtwork(pb: PositionedBoard, theme: ThemeMode): string {
    const physical = renderPhysicalComponent(pb, theme);
    if (physical)
        return physical;
    return renderDiscreteArtwork(pb, theme, ctx => {
        const { board, rect, pins, cx, leadOuter, leadInner, positivePin, negativePin } = ctx;
        let glyph = "";
        const ledColorHint = typeof board.props?.color === "string" && board.props.color.trim()
            ? board.props.color
            : board.value;
        const glow = resolveLedColorPalette(ledColorHint, board.color);
        const hasBottomOnly = pins.length > 0 && pins.every((p) => p.pin.side === "bottom");
        const domeTopY = hasBottomOnly ? rect.y + 8 : rect.y + 2;
        const domeR = hasBottomOnly ? 13 : 12;
        const domeBaseY = hasBottomOnly ? domeTopY + 38 : domeTopY + 32;
        const collarY = domeBaseY - 4;
        const legStartY = domeBaseY + 2;
        const cathodeOnLeft = !!positivePin && !!negativePin &&
            (negativePin.x < positivePin.x || (negativePin.x === positivePin.x && negativePin.y < positivePin.y));
        const ledLegs = pins
            .map((pp, idx) => {
            const isLeftSlot = idx === 0;
            const originX = hasBottomOnly
                ? Math.max(cx - 10, Math.min(cx + 10, pp.x))
                : isLeftSlot
                    ? cx - 6
                    : cx + 6;
            if (pp.pin.side === "bottom") {
                const crimpY = legStartY + 10;
                const pathD = Math.abs(originX - pp.x) < 1
                    ? `M ${originX} ${legStartY} L ${pp.x} ${pp.y}`
                    : `M ${originX} ${legStartY} L ${originX} ${crimpY + 4} L ${pp.x} ${pp.y}`;
                return [
                    `<path d="${pathD}" fill="none" stroke="${leadOuter}" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round" />`,
                    `<path d="${pathD}" fill="none" stroke="${leadInner}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.9" />`,
                    // Authentic crimped stopper bead just below the epoxy collar
                    `<rect x="${originX - 2.1}" y="${crimpY - 2}" width="4.2" height="4" rx="0.8" fill="url(#jb-metal-h)" stroke="#475569" stroke-width="0.4" />`,
                ].join("");
            }
            // Crisp 90-degree orthogonal metallic legs (no diagonal upward bends!)
            let pathD: string;
            if (pp.pin.side === "top") {
                const bendY = legStartY + 8;
                const outX = pp.x < cx ? Math.min(pp.x, cx - domeR - 6) : Math.max(pp.x, cx + domeR + 6);
                pathD = `M ${originX} ${legStartY} V ${bendY} H ${outX} V ${pp.y} H ${pp.x}`;
            }
            else if (pp.y >= legStartY + 3) {
                // Pin is below the collar: drop straight down to pin Y, then straight horizontal
                pathD = `M ${originX} ${legStartY} V ${pp.y} H ${pp.x}`;
            }
            else {
                // Pin is slightly above/aligned with collar: short drop, horizontal out, short vertical to pin
                const bendY = legStartY + 5;
                const midX = pp.x < cx ? pp.x + 8 : pp.x - 8;
                pathD = `M ${originX} ${legStartY} V ${bendY} H ${midX} V ${pp.y} H ${pp.x}`;
            }
            return [
                `<path d="${pathD}" fill="none" stroke="${leadOuter}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />`,
                `<path d="${pathD}" fill="none" stroke="${leadInner}" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" opacity="0.9" />`,
            ].join("");
        })
            .join("");
        const domePath = [
            `M ${cx - domeR} ${domeBaseY}`,
            `L ${cx - domeR} ${domeTopY + domeR}`,
            `A ${domeR} ${domeR} 0 0 1 ${cx + domeR} ${domeTopY + domeR}`,
            `L ${cx + domeR} ${domeBaseY} Z`,
        ].join(" ");
        glyph = [
            // Vertical leads behind the epoxy collar
            ledLegs,
            // Soft ambient emission glow around the dome
            `<ellipse cx="${cx}" cy="${domeTopY + 18}" rx="23" ry="25" fill="${glow.main}" opacity="0.2" />`,
            `<g filter="url(#jb-part-shadow)">`,
            // Translucent 5mm bullet-shaped epoxy dome (layered for 3D depth)
            `<path d="${domePath}" fill="${glow.deep}" fill-opacity="0.52" />`,
            `<path d="${domePath}" fill="${glow.main}" fill-opacity="0.72" stroke="${glow.rim}" stroke-width="1.35" />`,
            // Internal metallic leadframe visible inside the translucent dome:
            `<g data-cathode-side="${cathodeOnLeft ? "left" : "right"}" transform="translate(${cx} 0) scale(${cathodeOnLeft ? -1 : 1} 1) translate(${-cx} 0)">`,
            // Left thin anode post + right wider slanted cathode reflector cup + tiny gold bond wire
            `<rect x="${cx - 7.5}" y="${domeTopY + 18}" width="2.5" height="${domeBaseY - (domeTopY + 18)}" rx="0.6" fill="url(#jb-metal-h)" opacity="0.88" />`,
            `<polygon points="${cx - 2.5},${domeTopY + 17} ${cx + 8},${domeTopY + 15} ${cx + 8},${domeBaseY} ${cx + 3},${domeBaseY} ${cx + 3},${domeTopY + 24} ${cx - 2.5},${domeTopY + 21}" fill="url(#jb-metal-h)" opacity="0.84" />`,
            `<path d="M ${cx - 6.2} ${domeTopY + 18} Q ${cx - 4} ${domeTopY + 14.5} ${cx - 1.5} ${domeTopY + 18}" fill="none" stroke="#FDE047" stroke-width="0.85" opacity="0.9" />`,
            `</g>`,
            // Flanged bottom epoxy lip / collar (iconic 5mm LED base)
            `<rect x="${cx - domeR - 2.8}" y="${collarY}" width="${(domeR + 2.8) * 2}" height="6" rx="2.2" fill="${glow.main}" fill-opacity="0.9" stroke="${glow.rim}" stroke-width="1.15" />`,
            `<line x1="${cx - domeR - 1}" y1="${collarY + 1.5}" x2="${cx + domeR + 1}" y2="${collarY + 1.5}" stroke="#FFFFFF" stroke-width="1.1" opacity="0.45" stroke-linecap="round" />`,
            `<line x1="${cx + (cathodeOnLeft ? -1 : 1) * (domeR + 1.5)}" y1="${collarY}" x2="${cx + (cathodeOnLeft ? -1 : 1) * (domeR + 1.5)}" y2="${collarY + 6}" stroke="${glow.deep}" stroke-width="2" />`,
            // Bright crown glass highlight & vertical curved specular streak (matches reference photo!)
            `<ellipse cx="${cx}" cy="${domeTopY + 5.8}" rx="6.5" ry="2.8" fill="#FFFFFF" opacity="0.52" />`,
            `<path d="M ${cx - 7.8} ${domeTopY + 11} L ${cx - 7.8} ${domeBaseY - 6}" stroke="#FFFFFF" stroke-width="2.4" opacity="0.34" stroke-linecap="round" />`,
            `<circle cx="${cx}" cy="${domeTopY + 12}" r="12" fill="url(#jb-led-highlight)" opacity="0.55" />`,
            `</g>`,
            // Crisp light emission arrows top-right
            `<path d="M ${cx + 15} ${domeTopY + 9} L ${cx + 21} ${domeTopY + 3} M ${cx + 17} ${domeTopY + 16} L ${cx + 23} ${domeTopY + 10}" stroke="${glow.rim}" stroke-width="1.5" stroke-linecap="round" />`,
            `<path d="M ${cx + 18.2} ${domeTopY + 3} H ${cx + 21} V ${domeTopY + 5.8} M ${cx + 20.2} ${domeTopY + 10} H ${cx + 23} V ${domeTopY + 12.8}" fill="none" stroke="${glow.rim}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />`,
        ].join("");
        return glyph;
    }, { drawLeads: false, labelAbove: true });
}
