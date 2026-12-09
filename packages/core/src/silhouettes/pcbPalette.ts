import type { NormalizedBoard } from "../schema.js";
import { getPresetByKey } from "../presets.js";

interface PcbPalette {
  body: string;
  header: string;
  border: string;
  text: string;
  darkSurface: boolean;
}

function rgb(hex: string): number[] {
  const value = hex.length === 4 ? hex.slice(1).split("").map(c => c + c).join("") : hex.slice(1);
  return [0, 2, 4].map(i => parseInt(value.slice(i, i + 2), 16));
}

function luminance(hex: string): number {
  const channels = rgb(hex).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
}

function mix(a: string, b: string, amount: number): string {
  const second = rgb(b);
  return "#" + rgb(a).map((v, i) => Math.round(v + (second[i]! - v) * amount).toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** A physical PCB color stays the same in both themes; labels follow its contrast.
 * Only validated colors enter SVG attributes. Defaults are illustrative, not
 * evidence of a manufacturer's solder-mask color.
 */
export function getPcbPalette(board: Pick<NormalizedBoard, "color">, fallback = "#334155"): PcbPalette {
  const raw = board.color?.trim();
  const color = raw && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw)
    ? raw : raw ? getPresetByKey(raw)?.dark.stroke : undefined;
  const body = color ?? fallback;
  const light = "#FFFFFF", dark = "#000000", l = luminance(body);
  const lightContrast = (luminance(light) + 0.05) / (l + 0.05);
  const darkContrast = (l + 0.05) / (luminance(dark) + 0.05);
  const text = lightContrast >= darkContrast ? light : dark;
  return { body, header: mix(body, text === light ? dark : light, 0.04), border: mix(body, text, 0.38), text, darkSurface: text === light };
}

export function getPcbStyle(board: Pick<NormalizedBoard, "color">, fallback?: string) {
  const p = getPcbPalette(board, fallback);
  return { darkSurface: p.darkSurface, headerText: p.text, badgeBg: p.header, badgeText: p.text, pinLabelColor: p.text };
}
