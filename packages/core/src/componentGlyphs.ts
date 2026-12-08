import type { ThemeMode } from "./presets.js";
import type { PositionedBoard } from "./layout.js";
import { getComponentDefinition } from "./parts/registry.js";
import { renderDiscreteArtwork } from "./parts/discreteArtwork.js";
import { resolveBoardSilhouette } from "./silhouettes/registry.js";
export { LED_COLOR_PRESETS, resolveLedColorPalette } from "./parts/artworkUtils.js";
export type { LedColorPreset } from "./parts/artworkUtils.js";

export function renderFramelessComponentMarkup(pb: PositionedBoard, theme: ThemeMode): string {
  return getComponentDefinition(pb.board.kind)?.renderGlyph?.(pb, theme) ?? renderDiscreteArtwork(pb, theme, ({cx, cy, fillSoft, bodyBorder}) => `<rect x="${cx - 20}" y="${cy - 12}" width="40" height="24" rx="5" fill="${fillSoft}" stroke="${bodyBorder}" stroke-width="1.8" filter="url(#jb-part-shadow)" />`);
}

/**
 * Decorative inline icon for card-based actuator/power modules (PSU bolt, SG90 blue servo, Relay).
 */
export function renderComponentGlyphMarkup(board: PositionedBoard["board"], cx: number, cy: number, theme: ThemeMode): string | null {
  if (["servo-sg90", "motor-l298n", "relay-module"].includes(resolveBoardSilhouette(board))) return null;
  return getComponentDefinition(board.kind)?.renderInlineGlyph?.(board, cx, cy, theme) ?? null;
}
