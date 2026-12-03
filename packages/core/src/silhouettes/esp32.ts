import {
  castellatedNotches,
  crystalOsc,
  mountingHole,
  qfnChip,
  rfShieldCan,
  smdCap,
  smdResistor,
  smdRgbLed,
  smdStatusLed,
  smdTactileButton,
  usbPort,
} from "./helpers.js";
import { registerBoardSilhouette } from "./registry.js";

export function registerEsp32Silhouettes(): void {
  registerBoardSilhouette({
    id: "seeed-xiao",
    label: "Seeed Studio XIAO (Compact Boxy)",
    priority: 30,
    proportions: { width: 176, minHeight: 168, pinPitch: 21 },
    match: (_board, text) => /\bxiao\b/.test(text),
    style: () => ({
      darkSurface: true,
      headerText: "#F8FAFC",
      badgeBg: "#334155",
      badgeText: "#E2E8F0",
      pinLabelColor: "#F1F5F9",
    }),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      const bodyTop = y + pb.headerHeight;
      const bodyH = h - pb.headerHeight;
      const bodyCy = bodyTop + bodyH / 2;
      const canW = Math.min(48, Math.max(36, w * 0.28));
      const canH = Math.min(44, Math.max(32, bodyH * 0.36));

      return [
        usbPort(cx, y - 11, 34, 16, "USB-C"),
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#10141C" stroke="url(#jb-gold-pad)" stroke-width="2.1" />`,
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="url(#jb-pcb-sheen)" />`,
        `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${pb.headerHeight}" rx="10.5" fill="#1B2230" />`,
        `<line x1="${x + 10}" y1="${bodyTop}" x2="${x + w - 10}" y2="${bodyTop}" stroke="#EAB308" stroke-width="0.7" opacity="0.35" />`,
        castellatedNotches(pb),
        // Subtle copper traces
        `<path d="M ${cx - 10} ${bodyTop + 10} V ${bodyCy - canH / 2} M ${cx + 10} ${bodyTop + 10} V ${bodyCy - canH / 2}" stroke="#EAB308" stroke-width="0.8" opacity="0.18" fill="none" />`,
        // Central metallic RF/MCU shield can
        rfShieldCan(cx - canW / 2, bodyCy - canH / 2 - 4, canW, canH, "XIAO", "MCU"),
        // Flanking micro SMD passives & power LED
        smdCap(cx - 12, bodyCy + canH / 2 + 8),
        smdResistor(cx + 12, bodyCy + canH / 2 + 8),
        smdStatusLed(cx, bodyCy + canH / 2 + 16, "#22C55E"),
      ].join("");
    },
  });

  registerBoardSilhouette({
    id: "esp32-s3",
    label: "ESP32-S3 DevKitC (Tall WROOM-1, Dual USB-C)",
    priority: 25,
    proportions: { width: 196, minHeight: 332, pinPitch: 24 },
    match: (_board, text) => /esp32[-\s]?s3|wroom[-\s]?1|wroom[-\s]?1u/.test(text),
    style: () => ({
      darkSurface: true,
      headerText: "#F8FAFC",
      badgeBg: "#334155",
      badgeText: "#E2E8F0",
      pinLabelColor: "#F1F5F9",
    }),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      const bodyTop = y + pb.headerHeight;
      const bodyH = h - pb.headerHeight;
      const shieldW = Math.min(64, w * 0.34);
      const shieldH = Math.min(62, Math.max(40, bodyH * 0.26));
      const shieldX = cx - shieldW / 2;
      const shieldY = bodyTop + 14;
      const hasAnt = !/1u/i.test(pb.board.name);
      const midY = shieldY + shieldH + 26;

      return [
        // PCB meander antenna or u.FL coaxial jack protruding cleanly from top edge
        hasAnt
          ? `<rect x="${cx - 28}" y="${y - 13}" width="56" height="15" rx="3" fill="#131924" stroke="#475569" stroke-width="1.3" />` +
            `<path d="M ${cx - 20} ${y - 3} V ${y - 9} H ${cx - 12} V ${y - 4.5} H ${cx - 4} V ${y - 9} H ${cx + 4} V ${y - 4.5} H ${cx + 12} V ${y - 9} H ${cx + 20} V ${y - 3}" fill="none" stroke="url(#jb-gold-pad)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />`
          : `<circle cx="${cx}" cy="${y - 5}" r="6" fill="url(#jb-gold-pad)" stroke="#713F12" stroke-width="1.1" /><circle cx="${cx}" cy="${y - 5}" r="2.2" fill="#0F172A" />`,
        // Matte black PCB body with subtle specular sheen
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#11161F" stroke="#475569" stroke-width="1.9" />`,
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="url(#jb-pcb-sheen)" />`,
        `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${pb.headerHeight}" rx="6.5" fill="#1A2232" />`,
        `<line x1="${x + 8}" y1="${bodyTop}" x2="${x + w - 8}" y2="${bodyTop}" stroke="#334155" stroke-width="0.9" />`,
        // Subtle copper traces down center corridor
        `<path d="M ${cx - 8} ${shieldY + shieldH} V ${y + h - 30} M ${cx + 8} ${shieldY + shieldH} V ${y + h - 30}" stroke="#38BDF8" stroke-width="0.8" opacity="0.14" fill="none" />`,
        // Brushed aluminum ESP32-S3 WROOM-1 RF shield can
        rfShieldCan(shieldX, shieldY, shieldW, shieldH, "ESP32-S3", "WROOM-1"),
        // Center SMD detail cluster (NanoS3-inspired passives, crystal, bridge IC, WS2812 RGB LED)
        bodyH > 155
          ? [
              smdCap(cx - 18, midY - 12),
              smdCap(cx - 18, midY - 4),
              smdResistor(cx + 18, midY - 10),
              crystalOsc(cx - 14, midY + 12, 11, 8),
              qfnChip(cx + 12, midY + 14, 18, { pinsPerSide: 4 }),
              smdCap(cx - 14, midY + 26),
              smdResistor(cx + 14, midY + 30),
              smdRgbLed(cx, y + h - 54, "#38BDF8"),
              smdStatusLed(cx - 16, y + h - 54, "#EF4444"),
            ].join("")
          : smdRgbLed(cx, y + h - 46, "#38BDF8"),
        // Metallic tactile RST & BOOT switches
        smdTactileButton(cx - 20, y + h - 28, "RST"),
        smdTactileButton(cx + 20, y + h - 28, "BOOT"),
        // Dual brushed USB-C receptacles
        usbPort(cx - 19, y + h - 9, 23, 14, "USB-C UART"),
        usbPort(cx + 19, y + h - 9, 23, 14, "USB-C Native"),
      ].join("");
    },
  });

  registerBoardSilhouette({
    id: "esp32-devkit",
    label: "ESP32 DevKit (Tall WROOM-32)",
    priority: 20,
    proportions: { width: 190, minHeight: 316, pinPitch: 24 },
    match: (_board, text) => /esp32|wroom|esp8266|nodemcu/.test(text),
    style: () => ({
      darkSurface: true,
      headerText: "#F8FAFC",
      badgeBg: "#334155",
      badgeText: "#E2E8F0",
      pinLabelColor: "#F1F5F9",
    }),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      const bodyTop = y + pb.headerHeight;
      const bodyH = h - pb.headerHeight;
      const shieldW = Math.min(64, w * 0.35);
      const shieldH = Math.min(58, Math.max(38, bodyH * 0.25));
      const shieldX = cx - shieldW / 2;
      const shieldY = bodyTop + 14;
      const midY = shieldY + shieldH + 26;

      return [
        `<rect x="${cx - 25}" y="${y - 12}" width="50" height="14" rx="3" fill="#131924" stroke="#475569" stroke-width="1.3" />`,
        `<path d="M ${cx - 17} ${y - 3} V ${y - 8} H ${cx - 9} V ${y - 4.5} H ${cx - 1} V ${y - 8} H ${cx + 7} V ${y - 4.5} H ${cx + 15} V ${y - 3}" fill="none" stroke="url(#jb-gold-pad)" stroke-width="1.6" stroke-linecap="round" />`,
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#121824" stroke="#3B82F6" stroke-width="1.9" />`,
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="url(#jb-pcb-sheen)" />`,
        `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${pb.headerHeight}" rx="6.5" fill="#1E3A8A" />`,
        `<line x1="${x + 8}" y1="${bodyTop}" x2="${x + w - 8}" y2="${bodyTop}" stroke="#3B82F6" stroke-width="0.8" opacity="0.45" />`,
        rfShieldCan(shieldX, shieldY, shieldW, shieldH, "ESP32", "WROOM-32"),
        bodyH > 150
          ? [
              smdCap(cx - 16, midY - 8),
              smdResistor(cx + 16, midY - 8),
              qfnChip(cx, midY + 14, 20, { label: "CP21", pinsPerSide: 5 }),
              smdCap(cx - 18, midY + 34),
              smdStatusLed(cx + 16, midY + 34, "#EF4444"),
              smdStatusLed(cx + 16, midY + 42, "#38BDF8"),
            ].join("")
          : "",
        mountingHole(x + 12, y + h - 12, 4.2),
        mountingHole(x + w - 12, y + h - 12, 4.2),
        smdTactileButton(cx - 20, y + h - 28, "EN"),
        smdTactileButton(cx + 20, y + h - 28, "BOOT"),
        usbPort(cx, y + h - 9, 26, 14, "USB"),
      ].join("");
    },
  });
}
