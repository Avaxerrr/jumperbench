import {
  castellatedNotches,
  crystalOsc,
  mountingHole,
  qfnChip,
  smdCap,
  smdResistor,
  smdStatusLed,
  smdTactileButton,
} from "./helpers.js";
import { registerBoardSilhouette, boardConnector as connector } from "./registry.js";

export function registerArduinoAndPicoSilhouettes(): void {
  registerBoardSilhouette({
    id: "arduino-nano",
    connectors: pb => {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      return [connector("USB", cx, y - 6, 28, 18, "mini-usb")];
    },
    label: "Arduino Nano (Slim Tall Strip)",
    priority: 22,
    proportions: { width: 162, minHeight: 300, pinPitch: 22 },
    match: (_board, text) => /arduino\s*nano|\bnano\b/.test(text),
    style: () => ({
      darkSurface: true,
      headerText: "#FFFFFF",
      badgeBg: "#1D4ED8",
      badgeText: "#DBEAFE",
      pinLabelColor: "#EFF6FF",
    }),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      const bodyTop = y + pb.headerHeight;
      const bodyH = h - pb.headerHeight;
      const bodyCy = bodyTop + bodyH / 2;

      return [
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#0B4466" stroke="#38BDF8" stroke-width="1.9" />`,
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="url(#jb-pcb-sheen)" />`,
        `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${pb.headerHeight}" rx="4.5" fill="#0369A1" />`,
        // Subtle silkscreen border & traces
        `<path d="M ${cx} ${bodyTop + 14} V ${bodyCy - 22} M ${cx} ${bodyCy + 22} V ${y + h - 26}" stroke="#7DD3FC" stroke-width="0.7" opacity="0.2" fill="none" />`,
        // Status LEDs near USB
        smdStatusLed(cx - 10, bodyTop + 14, "#22C55E"),
        smdStatusLed(cx + 10, bodyTop + 14, "#F59E0B"),
        // Classic 45-degree rotated TQFP-32 ATmega328P
        qfnChip(cx, bodyCy - 4, 24, { rotate: 45, pinsPerSide: 6 }),
        // Center tactile reset button below MCU
        bodyH > 120 ? smdTactileButton(cx, bodyCy + 32, "RST", "#F8FAFC") : "",
        smdCap(cx - 14, bodyCy - 28),
        smdResistor(cx + 14, bodyCy - 28),
        // Bottom 2x3 gold ICSP pin cluster
        ...[0, 1, 2].map(
          (i) =>
            `<circle cx="${cx - 8 + i * 8}" cy="${y + h - 18}" r="2.2" fill="url(#jb-gold-pad)" stroke="#0F172A" stroke-width="0.6" />` +
            `<circle cx="${cx - 8 + i * 8}" cy="${y + h - 10}" r="2.2" fill="url(#jb-gold-pad)" stroke="#0F172A" stroke-width="0.6" />`,
        ),
      ].join("");
    },
  });

  registerBoardSilhouette({
    id: "arduino-uno",
    connectors: pb => {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      return [connector("DC_IN", x + 28, y - 7, 28, 20, "barrel"), connector("USB", x + w - 34, y - 10, 34, 26, "usb-b")];
    },
    label: "Arduino Uno (Wide Teal PCB, USB-B + Barrel)",
    priority: 18,
    proportions: { width: 256, minHeight: 224, pinPitch: 26 },
    match: (_board, text) => /arduino\s*uno|\buno\b|mega\s*2560/.test(text),
    style: () => ({
      darkSurface: true,
      headerText: "#FFFFFF",
      badgeBg: "#0D9488",
      badgeText: "#F0FDFA",
      pinLabelColor: "#F0FDFA",
    }),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      const bodyTop = y + pb.headerHeight;
      const bodyH = h - pb.headerHeight;
      const bodyCy = bodyTop + bodyH / 2;
      const notch = 10;
      const pcbPath = `M ${x + 8} ${y} H ${x + w - 8} Q ${x + w} ${y} ${x + w} ${y + 8} V ${y + h - 34} L ${x + w - notch} ${y + h - 24} V ${y + h - 8} Q ${x + w - notch} ${y + h} ${x + w - notch - 8} ${y + h} H ${x + 8} Q ${x} ${y + h} ${x} ${y + h - 8} V ${y + 8} Q ${x} ${y} ${x + 8} ${y} Z`;
      const chipW = 24;
      const chipH = Math.min(72, Math.max(42, bodyH * 0.44));
      const chipY = bodyCy - chipH / 2 + 4;
      const dipPinCount = Math.max(6, Math.floor((chipH - 10) / 6.5));
      const dipLeads = Array.from({ length: dipPinCount }, (_, i) => {
        const py = chipY + 6 + (i * (chipH - 12)) / Math.max(1, dipPinCount - 1);
        return (
          `<rect x="${cx - chipW / 2 - 3.5}" y="${(py - 1.1).toFixed(1)}" width="3.5" height="2.2" rx="0.5" fill="#CBD5E1" />` +
          `<rect x="${cx + chipW / 2}" y="${(py - 1.1).toFixed(1)}" width="3.5" height="2.2" rx="0.5" fill="#CBD5E1" />`
        );
      }).join("");

      return [
        // Iconic notched teal Arduino PCB
        `<path d="${pcbPath}" fill="#0A5C63" stroke="#14B8A6" stroke-width="2" />`,
        `<path d="${pcbPath}" fill="url(#jb-pcb-sheen)" />`,
        `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${pb.headerHeight}" rx="6.5" fill="#0F766E" />`,
        `<line x1="${x + 8}" y1="${bodyTop}" x2="${x + w - 8}" y2="${bodyTop}" stroke="#2DD4BF" stroke-width="0.8" opacity="0.35" />`,
        // Subtle copper traces
        `<path d="M ${cx - 24} ${bodyTop + 14} H ${cx + 24} M ${cx - 20} ${bodyCy + chipH / 2 + 12} H ${cx + 20}" stroke="#5EEAD4" stroke-width="0.7" opacity="0.18" fill="none" />`,
        // Gold mounting holes
        mountingHole(x + 14, y + h - 14, 4.6),
        mountingHole(x + w - 24, y + h - 14, 4.6),
        // 28-pin ATmega328P DIP IC with silver legs & pin-1 semicircular notch
        dipLeads,
        `<rect x="${cx - chipW / 2}" y="${chipY}" width="${chipW}" height="${chipH}" rx="2.5" fill="url(#jb-ic-pkg)" stroke="#475569" stroke-width="1.1" />`,
        `<path d="M ${cx - 4} ${chipY} A 4 4 0 0 0 ${cx + 4} ${chipY}" fill="none" stroke="#64748B" stroke-width="1.2" />`,
        `<text x="${cx}" y="${chipY + chipH / 2 + 2.5}" text-anchor="middle" fill="#94A3B8" opacity="0.72" font-size="6.2" font-family="ui-monospace, monospace" font-weight="700" transform="rotate(-90 ${cx} ${chipY + chipH / 2})">ATMEGA328P</text>`,
        // Reset button, 16MHz crystal, status LEDs, SMD passives
        smdTactileButton(cx - 28, bodyTop + 18, "RST", "#EF4444"),
        crystalOsc(cx + 26, bodyTop + 20, 12, 6),
        smdStatusLed(cx - 26, bodyTop + 34, "#22C55E"),
        smdStatusLed(cx - 17, bodyTop + 34, "#F59E0B"),
        smdCap(cx + 26, bodyTop + 34),
        smdResistor(cx + 26, bodyTop + 42),
        // Bottom 6-pin gold ICSP cluster
        ...[0, 1, 2].map(
          (i) =>
            `<circle cx="${cx - 7 + i * 7}" cy="${y + h - 16}" r="2" fill="url(#jb-gold-pad)" stroke="#0F172A" stroke-width="0.5" />` +
            `<circle cx="${cx - 7 + i * 7}" cy="${y + h - 9}" r="2" fill="url(#jb-gold-pad)" stroke="#0F172A" stroke-width="0.5" />`,
        ),
      ].join("");
    },
  });

  registerBoardSilhouette({
    id: "rpi-pico",
    connectors: pb => {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      return [connector("USB", cx, y - 4, 28, 14, "micro-usb")];
    },
    label: "Raspberry Pi Pico (Tall Green + Castellated)",
    priority: 20,
    proportions: { width: 176, minHeight: 320, pinPitch: 22 },
    match: (_board, text) => /\bpico\b|rp2040|rp2350/.test(text),
    style: () => ({
      darkSurface: true,
      headerText: "#FFFFFF",
      badgeBg: "#15803D",
      badgeText: "#DCFCE7",
      pinLabelColor: "#F0FDF4",
    }),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      const bodyTop = y + pb.headerHeight;
      const bodyH = h - pb.headerHeight;
      const bodyCy = bodyTop + bodyH / 2;

      return [
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="#0B5330" stroke="#22C55E" stroke-width="1.9" />`,
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="url(#jb-pcb-sheen)" />`,
        `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${pb.headerHeight}" rx="5.5" fill="#15803D" />`,
        `<line x1="${x + 8}" y1="${bodyTop}" x2="${x + w - 8}" y2="${bodyTop}" stroke="#4ADE80" stroke-width="0.7" opacity="0.35" />`,
        castellatedNotches(pb),
        // Iconic white BOOTSEL tactile button
        smdTactileButton(cx, bodyTop + 20, "BOOTSEL", "#F8FAFC"),
        smdStatusLed(cx - 16, bodyTop + 18, "#4ADE80"),
        smdCap(cx + 16, bodyTop + 18),
        // Detailed RP2040 QFN-56 silicon chip
        qfnChip(cx, bodyCy, 30, { label: "RP2040", pinsPerSide: 7 }),
        // 12MHz crystal & decoupling passives
        crystalOsc(cx - 12, bodyCy + 28, 10, 7),
        smdCap(cx + 12, bodyCy + 28),
        smdResistor(cx + 12, bodyCy + 36),
        // Bottom 3 gold SWD debug pads
        `<circle cx="${cx - 10}" cy="${y + h - 10}" r="2.6" fill="url(#jb-gold-pad)" stroke="#0F172A" stroke-width="0.6" />`,
        `<circle cx="${cx}" cy="${y + h - 10}" r="2.6" fill="url(#jb-gold-pad)" stroke="#0F172A" stroke-width="0.6" />`,
        `<circle cx="${cx + 10}" cy="${y + h - 10}" r="2.6" fill="url(#jb-gold-pad)" stroke="#0F172A" stroke-width="0.6" />`,
      ].join("");
    },
  });
}
