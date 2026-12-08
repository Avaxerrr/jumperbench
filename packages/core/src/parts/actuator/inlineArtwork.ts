import type { NormalizedBoard } from "../../schema.js";
import type { ThemeMode } from "../../presets.js";
export function renderInlineArtwork(board: NormalizedBoard, cx: number, cy: number, theme: ThemeMode): string | null {
    const fillSoft = theme === "light" ? "#F1F5F9" : "#1E293B";
    return [
        `<g>`,
        `<rect x="${cx - 22}" y="${cy - 12}" width="44" height="24" rx="3.5" fill="url(#jb-cap-blue)" stroke="#60A5FA" stroke-width="1.3" />`,
        `<rect x="${cx - 17}" y="${cy - 7}" width="13" height="14" rx="2" fill="none" stroke="#E2E8F0" stroke-width="1.1" opacity="0.8" />`,
        `<line x1="${cx - 17}" y1="${cy + 7}" x2="${cx - 4}" y2="${cy - 7}" stroke="#E2E8F0" stroke-width="1" opacity="0.7" />`,
        `<circle cx="${cx + 6}" cy="${cy + 4}" r="2" fill="url(#jb-gold-pad)" />`,
        `<circle cx="${cx + 15}" cy="${cy - 4}" r="2" fill="url(#jb-gold-pad)" />`,
        `<line x1="${cx + 6}" y1="${cy + 4}" x2="${cx + 14}" y2="${cy - 3}" stroke="#FEF08A" stroke-width="1.4" stroke-linecap="round" />`,
        `</g>`,
    ].join("");
}
