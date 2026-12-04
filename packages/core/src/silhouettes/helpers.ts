import type { PositionedBoard } from "../layout.js";

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** ENIG gold-ringed PCB mounting hole with inner shadow drill. */
export function mountingHole(cx: number, cy: number, r = 5.2): string {
  const drill = Math.max(2, r * 0.48);
  return [
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#jb-gold-pad)" stroke="#713F12" stroke-width="0.7" />`,
    `<circle cx="${cx}" cy="${cy}" r="${(r * 0.78).toFixed(1)}" fill="none" stroke="#FEF9C3" stroke-width="0.6" opacity="0.65" />`,
    `<circle cx="${cx}" cy="${cy}" r="${drill.toFixed(1)}" fill="#070B14" stroke="#475569" stroke-width="0.6" />`,
  ].join("");
}

/** USB receptacle housing: tapered Mini/Micro-B or rounded USB-C. */
export function usbPort(cx: number, y: number, w: number, h: number, label = "USB"): string {
  const x = cx - w / 2;
  const tapered = /^(mini|micro)-usb$/i.test(label);
  const inset = /^mini/i.test(label) ? 5 : 3;
  return [
    `<g>`,
    tapered
      ? `<path d="M ${x + inset} ${y} H ${x + w - inset} L ${x + w} ${y + h} H ${x} Z" fill="url(#jb-metal-h)" stroke="#475569" stroke-width="1.2" />`
      : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3.2" fill="url(#jb-metal-h)" stroke="#475569" stroke-width="1.2" />`,
    `<rect x="${x + 3.5}" y="${y + 2.5}" width="${Math.max(4, w - 7)}" height="${Math.max(3.5, h - 5)}" rx="1.6" fill="#0F172A" opacity="0.68" />`,
    `<line x1="${x + 2}" y1="${y + 1.5}" x2="${x + w - 2}" y2="${y + 1.5}" stroke="#FFFFFF" stroke-width="0.8" opacity="0.65" />`,
    `<line x1="${cx - 3}" y1="${y + h * 0.45}" x2="${cx + 3}" y2="${y + h * 0.45}" stroke="#94A3B8" stroke-width="0.9" opacity="0.75" />`,
    label ? `<title>${escapeXml(label)}</title>` : "",
    `</g>`,
  ].join("");
}

/** Front-facing USB-A output with a metal shell, recessed opening and four contacts. */
export function usbAConnector(x: number, y: number, w: number, h: number): string {
  const contacts = Array.from({ length: 4 }, (_, i) =>
    `<rect x="${x + w * (0.28 + i * 0.14)}" y="${y + h * 0.52}" width="${w * 0.055}" height="${h * 0.2}" rx="0.3" fill="#F6D578" />`,
  ).join("");
  return `<g><title>USB-A power output</title>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.7" fill="url(#jb-metal-h)" stroke="#CBD5E1" stroke-width="1" />` +
    `<rect x="${x + 2.5}" y="${y + 2.5}" width="${w - 5}" height="${h - 5}" rx="0.8" fill="#050A12" stroke="#475569" stroke-width="0.8" />` +
    `<rect x="${x + 5}" y="${y + h * 0.48}" width="${w - 10}" height="${h * 0.3}" rx="0.7" fill="#253348" stroke="#64748B" stroke-width="0.5" />` +
    contacts +
    `<path d="M ${x + 3} ${y + 1} H ${x + w - 3}" stroke="#FFFFFF" stroke-width="0.7" opacity="0.7" /></g>`;
}

/** Classic metallic Arduino Uno USB-B square connector housing. */
export function usbBConnector(x: number, y: number, w: number, h: number): string {
  return [
    `<g>`,
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.2" fill="url(#jb-metal-h)" stroke="#475569" stroke-width="1.3" />`,
    `<rect x="${x + 3}" y="${y + 2}" width="${w - 6}" height="4" rx="1" fill="#475569" opacity="0.45" />`,
    `<line x1="${x + 4}" y1="${y + h - 3}" x2="${x + w - 4}" y2="${y + h - 3}" stroke="#64748B" stroke-width="1" opacity="0.65" />`,
    `<line x1="${x + 2}" y1="${y + 1.2}" x2="${x + w - 2}" y2="${y + 1.2}" stroke="#FFFFFF" stroke-width="0.8" opacity="0.7" />`,
    `<title>USB-B</title>`,
    `</g>`,
  ].join("");
}

/** Matte-black DC barrel power jack with brushed inner collar & pin. */
export function barrelJack(x: number, y: number, w: number, h: number): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  return [
    `<g>`,
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="url(#jb-ic-pkg)" stroke="#64748B" stroke-width="1.2" />`,
    `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" rx="1.5" fill="none" stroke="#334155" stroke-width="0.8" />`,
    `<circle cx="${cx}" cy="${cy}" r="4.2" fill="#090D16" stroke="#94A3B8" stroke-width="1" />`,
    `<circle cx="${cx}" cy="${cy}" r="1.7" fill="url(#jb-metal-h)" />`,
    `<title>DC Barrel Connector</title>`,
    `</g>`,
  ].join("");
}

/** Knurled insulated banana binding post: recessed socket, no center pin. */
export function bananaBindingPost(cx: number, cy: number, negative: boolean): string {
  const base = negative ? "#27272A" : "#B91C1C";
  const highlight = negative ? "#71717A" : "#F87171";
  const ridges = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    return `<line x1="${cx + Math.cos(a) * 7.2}" y1="${cy + Math.sin(a) * 7.2}" x2="${cx + Math.cos(a) * 9}" y2="${cy + Math.sin(a) * 9}" stroke="${highlight}" stroke-width="1.1" />`;
  }).join("");
  return `<g><circle cx="${cx}" cy="${cy}" r="10" fill="#0B1220" stroke="#94A3B8" stroke-width="0.8" />` +
    `<circle cx="${cx}" cy="${cy}" r="8.8" fill="${base}" stroke="${highlight}" stroke-width="0.8" />${ridges}` +
    `<ellipse cx="${cx}" cy="${cy - 2.8}" rx="5.8" ry="2.3" fill="${highlight}" opacity="0.28" />` +
    `<circle cx="${cx}" cy="${cy}" r="4.1" fill="url(#jb-metal-h)" stroke="#0F172A" stroke-width="0.8" />` +
    `<circle cx="${cx}" cy="${cy}" r="2.6" fill="#020617" /><path d="M ${cx - 1.5} ${cy + 1} Q ${cx} ${cy + 2} ${cx + 1.5} ${cy + 1}" fill="none" stroke="#475569" stroke-width="0.6" />` +
    `<text x="${cx - 16}" y="${cy + 4}" text-anchor="end" fill="#F8FAFC" font-size="12">${negative ? "−" : "+"}</text>` +
    `<title>${negative ? "Black negative" : "Red positive"} banana binding post</title></g>`;
}

/** Panel-mounted coaxial DC socket with a retaining nut and solid center pin. */
export function panelBarrelJack(cx: number, cy: number): string {
  const nut = Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3;
    return `${cx + Math.cos(a) * 9.5},${cy + Math.sin(a) * 9.5}`;
  }).join(" ");
  return `<g><polygon points="${nut}" fill="url(#jb-metal-h)" stroke="#94A3B8" stroke-width="0.8" />` +
    `<circle cx="${cx}" cy="${cy}" r="7.3" fill="#111827" stroke="#475569" stroke-width="1" />` +
    `<circle cx="${cx}" cy="${cy}" r="5.1" fill="#020617" stroke="#94A3B8" stroke-width="0.8" />` +
    `<circle cx="${cx}" cy="${cy}" r="1.9" fill="url(#jb-gold-pad)" stroke="#FEF3C7" stroke-width="0.5" />` +
    `<title>Center-positive DC barrel socket</title></g>`;
}

/** ENIG gold castellated half-moon pads aligned with board edge pins. */
export function castellatedNotches(pb: PositionedBoard): string {
  return pb.pins
    .filter((p) => p.pin.side === "left" || p.pin.side === "right")
    .map((p) => {
      const isLeft = p.pin.side === "left";
      const x = isLeft ? p.x - 1 : p.x - 7;
      return `<rect x="${x}" y="${p.y - 5.5}" width="8" height="11" rx="2.5" fill="url(#jb-gold-pad)" opacity="0.82" stroke="#854D0E" stroke-width="0.5" />`;
    })
    .join("");
}

/** 0603 SMD tan ceramic MLCC capacitor with silver solder terminations. */
export function smdCap(cx: number, cy: number, vertical = false): string {
  if (vertical) {
    return [
      `<rect x="${cx - 2.3}" y="${cy - 4.4}" width="4.6" height="8.8" rx="0.9" fill="#CBD5E1" stroke="#475569" stroke-width="0.4" />`,
      `<rect x="${cx - 2.1}" y="${cy - 2.4}" width="4.2" height="4.8" fill="#C68B3C" />`,
      `<rect x="${cx - 1.5}" y="${cy - 1.8}" width="1.2" height="3.6" fill="#FDE68A" opacity="0.4" />`,
    ].join("");
  }
  return [
    `<rect x="${cx - 4.4}" y="${cy - 2.3}" width="8.8" height="4.6" rx="0.9" fill="#CBD5E1" stroke="#475569" stroke-width="0.4" />`,
    `<rect x="${cx - 2.4}" y="${cy - 2.1}" width="4.8" height="4.2" fill="#C68B3C" />`,
    `<rect x="${cx - 1.8}" y="${cy - 1.5}" width="3.6" height="1.2" fill="#FDE68A" opacity="0.4" />`,
  ].join("");
}

/** 0603 SMD matte-black resistor with silver solder end-caps. */
export function smdResistor(cx: number, cy: number, vertical = false): string {
  if (vertical) {
    return [
      `<rect x="${cx - 2.1}" y="${cy - 4.2}" width="4.2" height="8.4" rx="0.8" fill="#CBD5E1" stroke="#475569" stroke-width="0.4" />`,
      `<rect x="${cx - 1.9}" y="${cy - 2.3}" width="3.8" height="4.6" fill="#18181B" />`,
    ].join("");
  }
  return [
    `<rect x="${cx - 4.2}" y="${cy - 2.1}" width="8.4" height="4.2" rx="0.8" fill="#CBD5E1" stroke="#475569" stroke-width="0.4" />`,
    `<rect x="${cx - 2.3}" y="${cy - 1.9}" width="4.6" height="3.8" fill="#18181B" />`,
  ].join("");
}

/** Detailed QFN / TQFP square silicon IC with perimeter silver leads & pin-1 dimple. */
export function qfnChip(
  cx: number,
  cy: number,
  size: number,
  options?: { label?: string; rotate?: number; pinsPerSide?: number },
): string {
  const half = size / 2;
  const count = options?.pinsPerSide ?? Math.max(4, Math.min(8, Math.floor(size / 4.2)));
  const span = size - 6;
  const step = count > 1 ? span / (count - 1) : 0;
  const leads: string[] = [];

  for (let i = 0; i < count; i++) {
    const offset = -span / 2 + i * step;
    // Top & bottom pins
    leads.push(
      `<rect x="${(cx + offset - 0.85).toFixed(1)}" y="${(cy - half - 2.2).toFixed(1)}" width="1.7" height="2.4" rx="0.4" fill="#CBD5E1" opacity="0.85" />`,
      `<rect x="${(cx + offset - 0.85).toFixed(1)}" y="${(cy + half - 0.2).toFixed(1)}" width="1.7" height="2.4" rx="0.4" fill="#CBD5E1" opacity="0.85" />`,
    );
    // Left & right pins
    leads.push(
      `<rect x="${(cx - half - 2.2).toFixed(1)}" y="${(cy + offset - 0.85).toFixed(1)}" width="2.4" height="1.7" rx="0.4" fill="#CBD5E1" opacity="0.85" />`,
      `<rect x="${(cx + half - 0.2).toFixed(1)}" y="${(cy + offset - 0.85).toFixed(1)}" width="2.4" height="1.7" rx="0.4" fill="#CBD5E1" opacity="0.85" />`,
    );
  }

  const parts = [
    ...leads,
    `<rect x="${cx - half}" y="${cy - half}" width="${size}" height="${size}" rx="2.2" fill="url(#jb-ic-pkg)" stroke="#475569" stroke-width="1" />`,
    `<rect x="${cx - half + 1.5}" y="${cy - half + 1.5}" width="${size - 3}" height="${size - 3}" rx="1.2" fill="none" stroke="#94A3B8" stroke-width="0.45" opacity="0.35" />`,
    `<circle cx="${cx - half + 4.2}" cy="${cy - half + 4.2}" r="1.4" fill="#94A3B8" opacity="0.75" />`,
    options?.label
      ? `<text x="${cx}" y="${cy + 2.5}" text-anchor="middle" fill="#CBD5E1" opacity="0.78" font-size="${size < 26 ? 5.6 : 6.6}" font-family="ui-monospace, monospace" font-weight="700">${escapeXml(options.label)}</text>`
      : "",
  ].join("");

  if (options?.rotate) {
    return `<g transform="rotate(${options.rotate} ${cx} ${cy})">${parts}</g>`;
  }
  return `<g>${parts}</g>`;
}

/** Metallic ceramic SMD crystal oscillator (40MHz / 16MHz / 12MHz). */
export function crystalOsc(cx: number, cy: number, w = 11, h = 8): string {
  return [
    `<rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="1.6" fill="url(#jb-metal-v)" stroke="#64748B" stroke-width="0.8" />`,
    `<rect x="${cx - w / 2 + 1.5}" y="${cy - h / 2 + 1.5}" width="${w - 3}" height="${h - 3}" rx="0.8" fill="none" stroke="#FFFFFF" stroke-width="0.5" opacity="0.55" />`,
  ].join("");
}

/** Miniature SMD metallic tactile push-button (`RST` / `BOOT`). */
export function smdTactileButton(cx: number, cy: number, label?: string, plungerColor = "#1E293B"): string {
  return [
    `<g>`,
    `<rect x="${cx - 7.5}" y="${cy - 4.8}" width="15" height="9.6" rx="1.8" fill="url(#jb-metal-v)" stroke="#475569" stroke-width="0.9" />`,
    `<circle cx="${cx - 5.2}" cy="${cy - 3}" r="0.9" fill="#334155" />`,
    `<circle cx="${cx + 5.2}" cy="${cy - 3}" r="0.9" fill="#334155" />`,
    `<circle cx="${cx - 5.2}" cy="${cy + 3}" r="0.9" fill="#334155" />`,
    `<circle cx="${cx + 5.2}" cy="${cy + 3}" r="0.9" fill="#334155" />`,
    `<circle cx="${cx}" cy="${cy}" r="3.1" fill="${plungerColor}" stroke="#64748B" stroke-width="0.7" />`,
    `<circle cx="${cx - 0.8}" cy="${cy - 0.8}" r="0.9" fill="#FFFFFF" opacity="0.32" />`,
    label
      ? `<text x="${cx}" y="${cy - 7.2}" text-anchor="middle" fill="#CBD5E1" opacity="0.72" font-size="5.6" font-family="ui-monospace, monospace" font-weight="700">${escapeXml(label)}</text>`
      : "",
    `</g>`,
  ].join("");
}

/** Miniature WS2812B / NeoPixel 5050 SMD RGB LED lens. */
export function smdRgbLed(cx: number, cy: number, glowColor = "#38BDF8"): string {
  return [
    `<g>`,
    `<rect x="${cx - 5}" y="${cy - 5}" width="10" height="10" rx="1.5" fill="#E2E8F0" stroke="#64748B" stroke-width="0.8" />`,
    `<circle cx="${cx}" cy="${cy}" r="3.4" fill="#0F172A" />`,
    `<circle cx="${cx}" cy="${cy}" r="2.7" fill="${glowColor}" opacity="0.78" />`,
    `<circle cx="${cx}" cy="${cy}" r="3.4" fill="url(#jb-led-highlight)" />`,
    `</g>`,
  ].join("");
}

/** Tiny 0603 SMD status indicator LED (PWR / TX / RX). */
export function smdStatusLed(cx: number, cy: number, color: string): string {
  return [
    `<rect x="${cx - 3.2}" y="${cy - 1.8}" width="6.4" height="3.6" rx="0.8" fill="#E2E8F0" stroke="#475569" stroke-width="0.4" />`,
    `<rect x="${cx - 1.6}" y="${cy - 1.5}" width="3.2" height="3" rx="0.5" fill="${color}" />`,
  ].join("");
}

/** Subtle brushed RF metal shield can (ESP32-WROOM / XIAO). */
export function rfShieldCan(
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  subtitle?: string,
): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  return [
    `<g>`,
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3.5" fill="url(#jb-metal-v)" stroke="#94A3B8" stroke-width="1.2" opacity="0.9" />`,
    `<rect x="${x + 2.5}" y="${y + 2.5}" width="${w - 5}" height="${h - 5}" rx="2" fill="none" stroke="#FFFFFF" stroke-width="0.7" opacity="0.55" />`,
    `<rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="1.5" fill="none" stroke="#475569" stroke-width="0.6" opacity="0.45" />`,
    `<text x="${cx}" y="${subtitle ? cy - 1 : cy + 3}" text-anchor="middle" fill="#1E293B" opacity="0.78" font-size="7.8" font-family="ui-monospace, monospace" font-weight="800">${escapeXml(title)}</text>`,
    subtitle
      ? `<text x="${cx}" y="${cy + 9}" text-anchor="middle" fill="#334155" opacity="0.7" font-size="6" font-family="ui-monospace, monospace" font-weight="700">${escapeXml(subtitle)}</text>`
      : "",
    `</g>`,
  ].join("");
}
