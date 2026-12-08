import type { NormalizedBoard } from "../../schema.js";
import type { ThemeMode } from "../../presets.js";
export function renderInlineArtwork(board: NormalizedBoard, cx: number, cy: number, theme: ThemeMode): string | null {
    const fillSoft = theme === "light" ? "#F1F5F9" : "#1E293B";
    return [
        `<g>`,
        `<rect x="${cx - 24}" y="${cy - 4}" width="48" height="8" rx="1.5" fill="#1D4ED8" stroke="#60A5FA" stroke-width="0.9" />`,
        `<rect x="${cx - 19}" y="${cy - 11}" width="38" height="22" rx="3.5" fill="url(#jb-cap-blue)" stroke="#93C5FD" stroke-width="1.3" />`,
        `<circle cx="${cx + 8}" cy="${cy}" r="6.5" fill="url(#jb-metal-v)" stroke="#475569" stroke-width="1.1" />`,
        `<rect x="${cx + 5.5}" y="${cy - 13.5}" width="5" height="14" rx="2.5" fill="#F8FAFC" stroke="#94A3B8" stroke-width="0.9" />`,
        `<circle cx="${cx + 8}" cy="${cy}" r="2" fill="#334155" />`,
        `</g>`,
    ].join("");
}
