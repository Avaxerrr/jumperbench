import type { NormalizedBoard } from "../../schema.js";
import type { ThemeMode } from "../../presets.js";
export function renderInlineArtwork(board: NormalizedBoard, cx: number, cy: number, theme: ThemeMode): string | null {
    const fillSoft = theme === "light" ? "#F1F5F9" : "#1E293B";
    if (board.props?.benchPsu === true)
        return null;
    return [
        `<rect x="${cx - 23}" y="${cy - 13}" width="46" height="26" rx="5.5" fill="${fillSoft}" stroke="#F59E0B" stroke-width="1.6" />`,
        `<polygon points="${cx + 1},${cy - 9} ${cx - 6.5},${cy + 1} ${cx},${cy + 1} ${cx - 2},${cy + 9} ${cx + 6.5},${cy - 1} ${cx},${cy - 1}" fill="url(#jb-gold-pad)" stroke="#B45309" stroke-width="0.6" />`,
    ].join("");
}
