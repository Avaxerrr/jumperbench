import type { ThemeMode } from "./presets.js";
import type { PositionedBoard } from "./layout.js";
import { getCustomComponent, parseResistorColorBands } from "./components.js";

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface LedColorPreset {
  name: string;
  hex: string;
}

export const LED_COLOR_PRESETS: readonly LedColorPreset[] = [
  { name: "Red", hex: "#EF4444" },
  { name: "Green", hex: "#22C55E" },
  { name: "Blue", hex: "#2563EB" },
  { name: "Cyan", hex: "#06B6D4" },
  { name: "Yellow", hex: "#EAB308" },
  { name: "Amber", hex: "#F59E0B" },
  { name: "Orange", hex: "#F97316" },
  { name: "Purple", hex: "#9333EA" },
  { name: "Pink", hex: "#EC4899" },
  { name: "Warm White", hex: "#FEF3C7" },
  { name: "White", hex: "#F8FAFC" },
] as const;

const NAMED_LED_HEX: Array<[RegExp, string]> = [
  [/warm\s*white/i, "#FEF3C7"],
  [/cool\s*white|daylight/i, "#E0F2FE"],
  [/ice\s*blue|sky/i, "#38BDF8"],
  [/cyan|aqua|turquoise/i, "#06B6D4"],
  [/teal/i, "#14B8A6"],
  [/emerald/i, "#10B981"],
  [/lime|chartreuse/i, "#84CC16"],
  [/mint/i, "#34D399"],
  [/green/i, "#22C55E"],
  [/indigo/i, "#6366F1"],
  [/blue/i, "#2563EB"],
  [/uv|ultra\s*violet|violet|purple/i, "#9333EA"],
  [/magenta|fuchsia/i, "#D946EF"],
  [/pink|rose/i, "#EC4899"],
  [/coral|salmon/i, "#FB7185"],
  [/amber|gold/i, "#F59E0B"],
  [/yellow/i, "#EAB308"],
  [/orange/i, "#F97316"],
  [/white|clear/i, "#F8FAFC"],
  [/ir|infrared/i, "#64748B"],
  [/crimson|ruby|red/i, "#EF4444"],
];

function parseHexRgb(hex: string): [number, number, number] | null {
  const m = hex.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m || !m[1]) return null;
  const raw = m[1];
  if (raw.length === 3) {
    return [
      parseInt(raw[0]! + raw[0]!, 16),
      parseInt(raw[1]! + raw[1]!, 16),
      parseInt(raw[2]! + raw[2]!, 16),
    ];
  }
  return [
    parseInt(raw.slice(0, 2), 16),
    parseInt(raw.slice(2, 4), 16),
    parseInt(raw.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): string {
  return rgbToHex(
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  );
}

/**
 * Resolves ANY LED color — named color ("Blue", "Warm White", "Magenta", "Cyan", etc.)
 * OR any arbitrary CSS hex color ("#00E5FF", "#FF22AA") — into a 3D shaded epoxy palette.
 */
export function resolveLedColorPalette(
  value: string | undefined,
  boardColor?: string,
): { main: string; rim: string; deep: string } {
  const candidates = [value, boardColor].filter(Boolean) as string[];
  let baseHex: string | null = null;

  for (const raw of candidates) {
    const hexMatch = raw.match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/i);
    if (hexMatch) {
      baseHex = hexMatch[0];
      break;
    }
    for (const [re, hex] of NAMED_LED_HEX) {
      if (re.test(raw)) {
        baseHex = hex;
        break;
      }
    }
    if (baseHex) break;
  }

  const rgb = parseHexRgb(baseHex ?? "#EF4444") ?? [239, 68, 68];
  const main = rgbToHex(rgb[0], rgb[1], rgb[2]);
  const rim = mixRgb(rgb, [255, 255, 255], 0.42);
  const deep = mixRgb(rgb, [8, 12, 24], 0.36);
  return { main, rim, deep };
}

function ceramicCapCode(value: string | undefined): string {
  if (!value) return "104";
  const m = value.trim().match(/^(\d+(?:\.\d+)?)\s*(pF|nF|uF|µF)/i);
  if (!m || !m[1] || !m[2]) return value.slice(0, 4);
  const num = Number(m[1]);
  const unit = m[2].toLowerCase();
  const pf = unit === "pf" ? num : unit === "nf" ? num * 1000 : num * 1_000_000;
  if (pf < 100) return String(Math.round(pf));
  const exp = Math.floor(Math.log10(pf)) - 1;
  const sig = Math.round(pf / Math.pow(10, exp));
  return `${sig}${Math.max(0, exp)}`;
}

function is9VBattery(board: PositionedBoard["board"]): boolean {
  const text = `${board.name} ${board.value ?? ""} ${board.voltage?.raw ?? ""}`;
  return /\b9\s*v\b/i.test(text);
}

/**
 * Generates studio-illustrated, box-free electronic component SVG artwork directly on the grid,
 * with shaded metallic leads extending cleanly to every pin contact hole.
 */
export function renderFramelessComponentMarkup(
  pb: PositionedBoard,
  theme: ThemeMode,
): string {
  const custom = getCustomComponent(pb.board.kind);
  if (custom?.renderGlyph) {
    return custom.renderGlyph(pb, theme);
  }
  const { board, rect, pins } = pb;
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2 - 4;
  const leadOuter = theme === "light" ? "#475569" : "#94A3B8";
  const leadInner = theme === "light" ? "#CBD5E1" : "#E2E8F0";
  const bodyBorder = theme === "light" ? "#334155" : "#94A3B8";
  const titleColor = theme === "light" ? "#0F172A" : "#F1F5F9";
  const fillSoft = theme === "light" ? "#FFFFFF" : "#1E293B";
  const positivePin = pins.find((pin) => ["POS", "A"].includes(pin.pin.id.toUpperCase()));
  const negativePin = pins.find((pin) => ["NEG", "K"].includes(pin.pin.id.toUpperCase()));
  const terminalAngle = (positiveOnRight = false) => {
    if (!positivePin || !negativePin) return 0;
    const direction = positiveOnRight ? 1 : -1;
    return Math.atan2(direction * (positivePin.y - negativePin.y), direction * (positivePin.x - negativePin.x)) * 180 / Math.PI;
  };
  const orientGlyph = (markup: string, angle: number) => {
    if (Math.abs(angle) === 180) {
      // Mirror across the body instead of turning it upside down: preserve the top
      // highlight and the printed signs' baseline when the terminals trade sides.
      const upright = markup.replace(/<text x="([^"]+)" y="([^"]+)"/g,
        (_match, x: string, y: string) => `<text transform="translate(${2 * Number(x)} 0) scale(-1 1)" x="${x}" y="${y}"`);
      return `<g data-polarity-angle="${angle}" transform="translate(${2 * cx} 0) scale(-1 1)">${upright}</g>`;
    }
    // Keep printed text upright while the body, stripe and terminals change orientation.
    const upright = markup.replace(/<text x="([^"]+)" y="([^"]+)"/g,
      `<text transform="rotate(${-angle} $1 $2)" x="$1" y="$2"`);
    return `<g data-polarity-angle="${angle}" transform="rotate(${angle} ${cx} ${cy})">${upright}</g>`;
  };

  // Shaded tinned-copper leads from each pin contact straight into the component body (zero gaps).
  // Upright LED draws its own authentic vertical / bent legs straight from the epoxy base collar.
  const leadLines =
    board.kind === "led"
      ? ""
      : pins
          .map((pp) => {
            if (pp.pin.side === "left" || pp.pin.side === "right") {
              return [
                `<line x1="${pp.x}" y1="${pp.y}" x2="${cx}" y2="${pp.y}" stroke="${leadOuter}" stroke-width="3.2" stroke-linecap="round" />`,
                `<line x1="${pp.x}" y1="${pp.y - 0.5}" x2="${cx}" y2="${pp.y - 0.5}" stroke="${leadInner}" stroke-width="1.2" stroke-linecap="round" opacity="0.9" />`,
              ].join("");
            }
            return [
              `<line x1="${pp.x}" y1="${pp.y}" x2="${pp.x}" y2="${cy}" stroke="${leadOuter}" stroke-width="3.2" stroke-linecap="round" />`,
              `<line x1="${pp.x - 0.5}" y1="${pp.y}" x2="${pp.x - 0.5}" y2="${cy}" stroke="${leadInner}" stroke-width="1.2" stroke-linecap="round" opacity="0.9" />`,
            ].join("");
          })
          .join("");

  let glyph = "";
  switch (board.kind) {
    case "resistor": {
      // Studio axial ceramic dog-bone / hourglass resistor with cylindrical shading + EIA 4-band colors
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
              if (!s) return "";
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
      break;
    }

    case "led": {
      // Studio upright standing 5mm bullet-dome LED with flanged base collar, internal leadframe,
      // glossy curved glass reflection, and vertical tinned-copper leads dropping down!
      const ledColorHint =
        typeof board.props?.color === "string" && board.props.color.trim()
          ? board.props.color
          : board.value;
      const glow = resolveLedColorPalette(ledColorHint, board.color);
      const hasBottomOnly =
        pins.length > 0 && pins.every((p) => p.pin.side === "bottom");
      const domeTopY = hasBottomOnly ? rect.y + 8 : rect.y + 2;
      const domeR = hasBottomOnly ? 13 : 12;
      const domeBaseY = hasBottomOnly ? domeTopY + 38 : domeTopY + 32;
      const collarY = domeBaseY - 4;
      const legStartY = domeBaseY + 2;
      const cathodeOnLeft = !!positivePin && !!negativePin &&
        (negativePin.x < positivePin.x || (negativePin.x === positivePin.x && negativePin.y < positivePin.y));

      // Draw authentic vertical legs (or crisp 90-degree bent legs when pins sit on left/right/top)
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
            const pathD =
              Math.abs(originX - pp.x) < 1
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
          } else if (pp.y >= legStartY + 3) {
            // Pin is below the collar: drop straight down to pin Y, then straight horizontal
            pathD = `M ${originX} ${legStartY} V ${pp.y} H ${pp.x}`;
          } else {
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
      break;
    }

    case "capacitor": {
      if (board.polarized) {
        // Studio blue metallic cylindrical electrolytic can with brushed aluminum vent cap & white/silver (-) band
        const bx = cx - 23;
        const by = cy - 13.5;
        glyph = [
          `<g filter="url(#jb-part-shadow)">`,
          // Left metallic crimped aluminum cap rim
          `<rect x="${bx - 2}" y="${by + 2}" width="5" height="23" rx="2" fill="url(#jb-metal-v)" stroke="#475569" stroke-width="0.7" />`,
          // Main metallic blue cylindrical can
          `<rect x="${bx}" y="${by}" width="46" height="27" rx="5.5" fill="url(#jb-cap-blue)" stroke="#60A5FA" stroke-width="1.3" />`,
          // Cylindrical top specular sheen
          `<line x1="${bx + 4}" y1="${by + 4}" x2="${bx + 42}" y2="${by + 4}" stroke="#FFFFFF" stroke-width="2" opacity="0.28" stroke-linecap="round" />`,
          // Iconic silver-white cathode (-) polarity stripe
          `<rect x="${bx + 31}" y="${by + 0.8}" width="11.5" height="25.4" rx="1.5" fill="url(#jb-metal-v)" opacity="0.96" />`,
          `<text x="${bx + 36.8}" y="${cy + 4}" text-anchor="middle" fill="#0F172A" font-size="13" font-weight="900">−</text>`,
          `<text x="${bx + 12}" y="${cy + 4}" text-anchor="middle" fill="#EFF6FF" font-size="12" font-weight="800">+</text>`,
          `</g>`,
        ].join("");
      } else {
        // Studio dipped orange-ceramic disc capacitor with 3D dome gradient & printed EIA code
        const code = ceramicCapCode(board.value);
        glyph = [
          `<g filter="url(#jb-part-shadow)">`,
          `<ellipse cx="${cx}" cy="${cy}" rx="17" ry="13.5" fill="url(#jb-cap-ceramic)" stroke="#FDBA74" stroke-width="1.3" />`,
          `<ellipse cx="${cx - 4}" cy="${cy - 4.5}" rx="7" ry="3.2" fill="#FFFFFF" opacity="0.24" transform="rotate(-18 ${cx - 4} ${cy - 4.5})" />`,
          `<text x="${cx}" y="${cy + 3.8}" text-anchor="middle" fill="#271300" font-size="9.5" font-weight="800" font-family="ui-monospace, monospace">${escapeXml(code)}</text>`,
          `</g>`,
        ].join("");
      }
      break;
    }

    case "diode": {
      // Studio glossy black DO-41 axial cylinder with metallic silver brushed cathode band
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
      break;
    }

    case "battery": {
      const hasTopPins = pins.some((p) => p.pin.side === "top");
      if (is9VBattery(board) || hasTopPins) {
        // Studio Duracell-style upright 9V battery block with copper-gold crown + brushed metallic snap terminals
        const bw = 58;
        const bh = 56;
        const bx = cx - bw / 2;
        const by = cy - bh / 2 + 6;
        const posPin = pins.find((p) => p.pin.role !== "gnd");
        const negPin = pins.find((p) => p.pin.role === "gnd");
        const posX = posPin && posPin.pin.side === "top" ? posPin.x : cx - 14;
        const negX = negPin && negPin.pin.side === "top" ? negPin.x : cx + 14;
        glyph = [
          `<g filter="url(#jb-part-shadow)">`,
          // Top brushed metallic snap terminal caps aligned with top pins
          `<rect x="${posX - 5.5}" y="${by - 7.5}" width="11" height="8.5" rx="3" fill="url(#jb-metal-h)" stroke="#475569" stroke-width="1.1" />`,
          `<polygon points="${negX - 7.5},${by - 0.5} ${negX - 4.5},${by - 8} ${negX + 4.5},${by - 8} ${negX + 7.5},${by - 0.5}" fill="url(#jb-metal-h)" stroke="#475569" stroke-width="1.1" />`,
          // Main shaded graphite lower casing
          `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="6.5" fill="url(#jb-batt-dark)" stroke="#D97706" stroke-width="1.5" />`,
          // Glossy metallic copper-gold top crown
          `<path d="M ${bx + 5.5} ${by + 1} H ${bx + bw - 5.5} Q ${bx + bw - 1} ${by + 1} ${bx + bw - 1} ${by + 5.5} V ${by + 19} H ${bx + 1} V ${by + 5.5} Q ${bx + 1} ${by + 1} ${bx + 5.5} ${by + 1} Z" fill="url(#jb-copper-top)" />`,
          `<line x1="${bx + 1}" y1="${by + 19}" x2="${bx + bw - 1}" y2="${by + 19}" stroke="#FDE68A" stroke-width="0.9" opacity="0.65" />`,
          // Vertical soft metallic specular highlight along left side
          `<rect x="${bx + 5}" y="${by + 3}" width="6" height="${bh - 6}" rx="3" fill="#FFFFFF" opacity="0.11" />`,
          `<text x="${cx}" y="${by + 41}" text-anchor="middle" fill="#F8FAFC" font-size="13.5" font-weight="800" font-family="ui-monospace, monospace">9V</text>`,
          `<text x="${posX}" y="${by + 13.5}" text-anchor="middle" fill="#FFFBEB" font-size="10.5" font-weight="900">+</text>`,
          `<text x="${negX}" y="${by + 13.5}" text-anchor="middle" fill="#FFFBEB" font-size="10.5" font-weight="900">−</text>`,
          `</g>`,
        ].join("");
      } else {
        // Studio cylindrical Li-ion 18650 / AA cell with metallic caps, insulator groove & glossy jacket
        const bw = 66;
        const bh = 30;
        const bx = cx - bw / 2 - 2;
        const by = cy - bh / 2;
        glyph = [
          `<g filter="url(#jb-part-shadow)">`,
          // Left flat brushed negative cap
          `<rect x="${bx - 3.5}" y="${by + 3}" width="5.5" height="${bh - 6}" rx="1.6" fill="url(#jb-metal-v)" stroke="#475569" stroke-width="1" />`,
          // Main shaded graphite cylindrical body
          `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="5" fill="url(#jb-batt-dark)" stroke="#EF4444" stroke-width="1.4" />`,
          // Glossy red positive shoulder band + subtle crimping groove
          `<rect x="${bx + bw - 22}" y="${by + 0.8}" width="21" height="${bh - 1.6}" rx="3.2" fill="url(#jb-batt-red)" />`,
          `<line x1="${bx + bw - 5}" y1="${by + 1.5}" x2="${bx + bw - 5}" y2="${by + bh - 1.5}" stroke="#FFFFFF" stroke-width="1.2" opacity="0.45" />`,
          // Right raised brushed positive button terminal
          `<rect x="${bx + bw}" y="${by + 6.5}" width="7" height="${bh - 13}" rx="2.2" fill="url(#jb-metal-v)" stroke="#475569" stroke-width="1.1" />`,
          // Cylindrical gloss reflection line
          `<line x1="${bx + 4}" y1="${by + 4.5}" x2="${bx + bw - 4}" y2="${by + 4.5}" stroke="#FFFFFF" stroke-width="2.2" opacity="0.22" stroke-linecap="round" />`,
          `<text x="${bx + 15}" y="${cy + 4}" text-anchor="middle" fill="#CBD5E1" font-size="13" font-weight="900">−</text>`,
          `<text x="${bx + bw - 12}" y="${cy + 4.5}" text-anchor="middle" fill="#FFFFFF" font-size="13" font-weight="900">+</text>`,
          `</g>`,
        ].join("");
      }
      break;
    }

    case "regulator": {
      // Studio SOT-223 / TO-220 voltage regulator with brushed heatsink tab & beveled satin epoxy body
      glyph = [
        `<g filter="url(#jb-part-shadow)">`,
        `<rect x="${cx - 20}" y="${cy - 19}" width="40" height="10" rx="2" fill="url(#jb-metal-v)" stroke="#64748B" stroke-width="1.1" />`,
        `<circle cx="${cx}" cy="${cy - 14}" r="2.6" fill="#0B1120" stroke="#475569" stroke-width="0.7" />`,
        `<rect x="${cx - 22}" y="${cy - 9}" width="44" height="22" rx="3" fill="url(#jb-ic-pkg)" stroke="#EA580C" stroke-width="1.6" />`,
        `<line x1="${cx - 19}" y1="${cy - 6.5}" x2="${cx + 19}" y2="${cy - 6.5}" stroke="#FFFFFF" stroke-width="1" opacity="0.18" />`,
        `<text x="${cx}" y="${cy + 5.5}" text-anchor="middle" fill="#FDBA74" font-size="9.5" font-weight="800" font-family="ui-monospace, monospace">LDO</text>`,
        `</g>`,
      ].join("");
      break;
    }

    case "transistor": {
      // Studio D-shaped satin-black TO-92 transistor package with bevel edge
      glyph = [
        `<g filter="url(#jb-part-shadow)">`,
        `<path d="M ${cx - 12} ${cy - 16.5} L ${cx - 12} ${cy + 16.5} A 18.5 16.5 0 0 0 ${cx + 16} ${cy} A 18.5 16.5 0 0 0 ${cx - 12} ${cy - 16.5} Z" fill="url(#jb-ic-pkg)" stroke="#818CF8" stroke-width="1.6" />`,
        `<line x1="${cx - 8.5}" y1="${cy - 12}" x2="${cx - 8.5}" y2="${cy + 12}" stroke="#64748B" stroke-width="1.4" opacity="0.65" />`,
        `<path d="M ${cx - 5} ${cy - 11} A 12 10 0 0 1 ${cx + 9} ${cy - 4}" fill="none" stroke="#FFFFFF" stroke-width="1.4" opacity="0.18" stroke-linecap="round" />`,
        `<text x="${cx + 1.5}" y="${cy + 3}" text-anchor="middle" fill="#E0E7FF" font-size="8" font-weight="800" font-family="ui-monospace, monospace">NPN</text>`,
        `</g>`,
      ].join("");
      break;
    }

    case "mosfet": {
      // Studio TO-220 power MOSFET with brushed aluminum heatsink tab + beveled screw bore
      glyph = [
        `<g filter="url(#jb-part-shadow)">`,
        `<rect x="${cx - 17}" y="${cy - 21}" width="34" height="12" rx="2.2" fill="url(#jb-metal-v)" stroke="#64748B" stroke-width="1.2" />`,
        `<circle cx="${cx}" cy="${cy - 15}" r="3.4" fill="#090D16" stroke="#475569" stroke-width="0.9" />`,
        `<rect x="${cx - 19}" y="${cy - 9}" width="38" height="22" rx="2.8" fill="url(#jb-ic-pkg)" stroke="#818CF8" stroke-width="1.6" />`,
        `<line x1="${cx - 16}" y1="${cy - 6.5}" x2="${cx + 16}" y2="${cy - 6.5}" stroke="#FFFFFF" stroke-width="1" opacity="0.18" />`,
        `<text x="${cx}" y="${cy + 5.5}" text-anchor="middle" fill="#C7D2FE" font-size="8.5" font-weight="800" font-family="ui-monospace, monospace">MOS</text>`,
        `</g>`,
      ].join("");
      break;
    }

    case "button": {
      // Studio 6x6mm brushed-metal tactile push-button switch with 4 dark rivets & 3D domed plunger
      const s = 32;
      const bx = cx - s / 2;
      const by = cy - s / 2;
      glyph = [
        `<g filter="url(#jb-part-shadow)">`,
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
      break;
    }

    case "buzzer": {
      // Studio cylindrical piezo buzzer can with concentric beveled rim & metallic acoustic port
      glyph = [
        `<g filter="url(#jb-part-shadow)">`,
        `<circle cx="${cx}" cy="${cy}" r="18" fill="url(#jb-ic-pkg)" stroke="#EAB308" stroke-width="1.6" />`,
        `<circle cx="${cx}" cy="${cy}" r="14.5" fill="none" stroke="#475569" stroke-width="0.8" opacity="0.65" />`,
        `<circle cx="${cx}" cy="${cy}" r="5.2" fill="#090D16" stroke="url(#jb-metal-v)" stroke-width="1.5" />`,
        `<circle cx="${cx}" cy="${cy}" r="2.2" fill="url(#jb-gold-pad)" opacity="0.8" />`,
        `<text x="${cx + (positivePin && positivePin.x > cx ? 9.5 : -9.5)}" y="${cy + (positivePin && positivePin.y > cy ? 12 : -6.5)}" text-anchor="middle" fill="#FDE047" font-size="9.5" font-weight="900">+</text>`,
        `</g>`,
      ].join("");
      break;
    }

    case "potentiometer": {
      // Studio blue Bourns-style square trimmer/rotary potentiometer with brushed dial & pointer notch
      glyph = [
        `<g filter="url(#jb-part-shadow)">`,
        `<rect x="${cx - 18}" y="${cy - 18}" width="36" height="36" rx="5.5" fill="url(#jb-cap-blue)" stroke="#38BDF8" stroke-width="1.5" />`,
        `<rect x="${cx - 15.5}" y="${cy - 15.5}" width="31" height="31" rx="3.5" fill="none" stroke="#FFFFFF" stroke-width="0.7" opacity="0.24" />`,
        `<circle cx="${cx}" cy="${cy}" r="11.5" fill="url(#jb-metal-v)" stroke="#475569" stroke-width="1.2" />`,
        `<circle cx="${cx}" cy="${cy}" r="8.5" fill="none" stroke="#64748B" stroke-width="0.8" stroke-dasharray="2 2" />`,
        `<line x1="${cx - 5.5}" y1="${cy + 5.5}" x2="${cx + 6.5}" y2="${cy - 6.5}" stroke="#0F172A" stroke-width="2.8" stroke-linecap="round" />`,
        `<circle cx="${cx + 6.5}" cy="${cy - 6.5}" r="1.4" fill="#EF4444" />`,
        `</g>`,
      ].join("");
      break;
    }

    default:
      glyph = `<rect x="${cx - 20}" y="${cy - 12}" width="40" height="24" rx="5" fill="${fillSoft}" stroke="${bodyBorder}" stroke-width="1.8" filter="url(#jb-part-shadow)" />`;
  }

  if ((board.kind === "capacitor" && board.polarized) || board.kind === "diode") {
    glyph = orientGlyph(glyph, terminalAngle());
  } else if (board.kind === "battery" && !is9VBattery(board) && !pins.some((pin) => pin.pin.side === "top")) {
    glyph = orientGlyph(glyph, terminalAngle(true));
  }

  const subtitleText = board.value ?? board.voltage?.raw;
  const labelLine = subtitleText ? `${board.name} · ${subtitleText}` : board.name;
  const hasBottomPins = pins.some((p) => p.pin.side === "bottom");
  const labelY =
    board.kind === "led" && hasBottomPins ? rect.y - 4 : rect.y + rect.height - 2;

  return [
    leadLines,
    glyph,
    `<text x="${cx}" y="${labelY}" text-anchor="middle" fill="${titleColor}" font-size="11" font-weight="700">${escapeXml(labelLine)}</text>`,
  ].join("");
}

/**
 * Decorative inline icon for card-based actuator/power modules (PSU bolt, SG90 blue servo, Relay).
 */
export function renderComponentGlyphMarkup(
  board: PositionedBoard["board"],
  cx: number,
  cy: number,
  theme: ThemeMode,
): string | null {
  const fillSoft = theme === "light" ? "#F1F5F9" : "#1E293B";
  if (board.kind === "psu") {
    if (board.props?.benchPsu === true) return null;
    return [
      `<rect x="${cx - 23}" y="${cy - 13}" width="46" height="26" rx="5.5" fill="${fillSoft}" stroke="#F59E0B" stroke-width="1.6" />`,
      `<polygon points="${cx + 1},${cy - 9} ${cx - 6.5},${cy + 1} ${cx},${cy + 1} ${cx - 2},${cy + 9} ${cx + 6.5},${cy - 1} ${cx},${cy - 1}" fill="url(#jb-gold-pad)" stroke="#B45309" stroke-width="0.6" />`,
    ].join("");
  }
  if (board.kind === "servo") {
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
  if (board.kind === "actuator") {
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
  return null;
}
