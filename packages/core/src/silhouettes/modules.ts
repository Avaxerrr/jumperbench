import { resolveBoardAccent } from "../presets.js";
import {
  mountingHole,
  qfnChip,
  smdCap,
  smdResistor,
  smdStatusLed,
} from "./helpers.js";
import { registerBoardSilhouette } from "./registry.js";

export function registerModuleSilhouettes(): void {
  registerBoardSilhouette({
    id: "breadboard-rail",
    label: "Breadboard Power Rail Strip",
    priority: 15,
    match: (board, text) => board.kind === "rail" || /breadboard\s*rail|power\s*rail/.test(text),
    style: () => ({
      darkSurface: false,
      headerText: "#0F172A",
      badgeBg: "#E2E8F0",
      badgeText: "#334155",
      pinLabelColor: "#0F172A",
    }),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      const railTop = y + pb.headerHeight + 10;
      const railBot = y + h - 12;
      const dotYs: number[] = [];
      for (let dy = railTop + 8; dy < railBot - 6; dy += 14) dotYs.push(dy);
      return [
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#F8FAFC" stroke="#94A3B8" stroke-width="1.9" />`,
        `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${pb.headerHeight}" rx="6.5" fill="#E2E8F0" />`,
        `<line x1="${cx - 12}" y1="${railTop}" x2="${cx - 12}" y2="${railBot}" stroke="#EF4444" stroke-width="2.2" stroke-linecap="round" />`,
        `<line x1="${cx + 12}" y1="${railTop}" x2="${cx + 12}" y2="${railBot}" stroke="#2563EB" stroke-width="2.2" stroke-linecap="round" />`,
        ...dotYs.map(
          (dy) =>
            `<rect x="${cx - 6.5}" y="${dy - 2}" width="4.2" height="4.2" rx="0.8" fill="#334155" stroke="#94A3B8" stroke-width="0.6" />` +
            `<rect x="${cx + 2.3}" y="${dy - 2}" width="4.2" height="4.2" rx="0.8" fill="#334155" stroke="#94A3B8" stroke-width="0.6" />`,
        ),
      ].join("");
    },
  });

  registerBoardSilhouette({
    id: "display",
    label: "OLED / TFT Display Module",
    priority: 12,
    proportions: { width: 236, minHeight: 204, pinPitch: 26 },
    match: (board, text) =>
      board.kind === "display" || /tft|oled|ssd1306|st7789|ili9341|lcd/.test(text),
    style: () => ({
      darkSurface: true,
      headerText: "#F8FAFC",
      badgeBg: "#4C1D95",
      badgeText: "#EDE9FE",
      pinLabelColor: "#F1F5F9",
    }),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const bodyTop = y + pb.headerHeight;
      const bodyH = h - pb.headerHeight;
      const panelW = Math.max(54, w * 0.48);
      const panelH = Math.max(54, bodyH - 28);
      const panelX = x + w - panelW - 16;
      const panelY = bodyTop + 12;
      return [
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="#1A1645" stroke="#8B5CF6" stroke-width="1.9" />`,
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="url(#jb-pcb-sheen)" />`,
        `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${pb.headerHeight}" rx="7.5" fill="#4C1D95" />`,
        mountingHole(x + w - 10, bodyTop + 10, 4.2),
        mountingHole(x + w - 10, y + h - 10, 4.2),
        // Metallic outer glass bezel + glossy OLED/TFT active area
        `<rect x="${panelX - 2}" y="${panelY - 2}" width="${panelW + 4}" height="${panelH + 4}" rx="5" fill="#334155" stroke="#64748B" stroke-width="1.1" />`,
        `<rect x="${panelX}" y="${panelY}" width="${panelW}" height="${panelH}" rx="3.5" fill="url(#jb-oled-glass)" />`,
        `<rect x="${panelX + 4}" y="${panelY + 4}" width="${panelW - 8}" height="${panelH - 8}" rx="2" fill="none" stroke="#38BDF8" stroke-width="0.7" opacity="0.24" />`,
        // Subtle diagonal glass specular reflection
        `<path d="M ${panelX + 6} ${panelY + 24} L ${panelX + 26} ${panelY + 4} H ${panelX + 38} L ${panelX + 6} ${panelY + 36} Z" fill="#FFFFFF" opacity="0.07" />`,
        `<path d="M ${panelX + 6} ${panelY + 42} L ${panelX + 44} ${panelY + 4} H ${panelX + 49} L ${panelX + 6} ${panelY + 47} Z" fill="#38BDF8" opacity="0.06" />`,
        // Copper FPC flex ribbon tail
        `<rect x="${panelX + panelW / 2 - 14}" y="${panelY + panelH + 1}" width="28" height="7" rx="1.2" fill="url(#jb-copper-top)" stroke="#78350F" stroke-width="0.6" />`,
        smdCap(panelX - 10, panelY + 14, true),
        smdResistor(panelX - 10, panelY + 28, true),
      ].join("");
    },
  });

  registerBoardSilhouette({
    id: "breakout",
    label: "Sensor Breakout PCB",
    priority: 10,
    match: (board, text) =>
      board.kind === "sensor" || /gy-?\d+|mpu|bme|bmp|dht|ina219|ads1115/.test(text),
    style: () => ({
      darkSurface: true,
      headerText: "#FFFFFF",
      badgeBg: "#1E40AF",
      badgeText: "#DBEAFE",
      pinLabelColor: "#EFF6FF",
    }),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const bodyTop = y + pb.headerHeight;
      const bodyCy = bodyTop + (h - pb.headerHeight) / 2;
      const icX = x + w - 36;
      const icY = bodyCy;
      return [
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="#13224A" stroke="#3B82F6" stroke-width="1.9" />`,
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="url(#jb-pcb-sheen)" />`,
        `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${pb.headerHeight}" rx="7.5" fill="#1D4ED8" />`,
        mountingHole(x + w - 12, bodyTop + 12, 4.4),
        mountingHole(x + w - 12, y + h - 12, 4.4),
        // Detailed QFN sensor IC + flanking pull-up resistors & decoupling cap
        qfnChip(icX, icY, 22, { pinsPerSide: 5 }),
        smdCap(icX - 8, icY + 20),
        smdResistor(icX + 6, icY + 20),
        smdStatusLed(icX, icY - 20, "#22C55E"),
      ].join("");
    },
  });

  registerBoardSilhouette({
    id: "ultrasonic-hcsr04",
    label: "HC-SR04 Ultrasonic Sensor (Twin Transducers)",
    priority: 24,
    proportions: { width: 224, minHeight: 152, pinPitch: 24 },
    match: (_board, text) => /hc-?sr04|ultrasonic|sonar/.test(text),
    style: () => ({
      darkSurface: true,
      headerText: "#FFFFFF",
      badgeBg: "#1E40AF",
      badgeText: "#DBEAFE",
      pinLabelColor: "#EFF6FF",
    }),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      const bodyTop = y + pb.headerHeight;
      const bodyH = h - pb.headerHeight - 26;
      const cy = bodyTop + bodyH / 2 + 2;
      const rOuter = Math.min(27, Math.max(18, bodyH * 0.42));
      const leftCx = x + w * 0.28;
      const rightCx = x + w * 0.72;

      const transducer = (tcx: number, label: string) =>
        `<circle cx="${tcx}" cy="${cy}" r="${rOuter}" fill="url(#jb-silver-metal)" stroke="#475569" stroke-width="1.6" />` +
        `<circle cx="${tcx}" cy="${cy}" r="${(rOuter * 0.76).toFixed(1)}" fill="#334155" stroke="#94A3B8" stroke-width="1" />` +
        `<circle cx="${tcx}" cy="${cy}" r="${(rOuter * 0.52).toFixed(1)}" fill="none" stroke="#CBD5E1" stroke-width="0.8" stroke-dasharray="2.2 2" opacity="0.7" />` +
        `<text x="${tcx}" y="${cy + 3.5}" text-anchor="middle" fill="#E2E8F0" font-size="9" font-weight="700" font-family="ui-monospace, monospace">${label}</text>`;

      return [
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="#132B63" stroke="#3B82F6" stroke-width="1.9" />`,
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="url(#jb-pcb-sheen)" />`,
        `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${pb.headerHeight}" rx="7.5" fill="#1D4ED8" />`,
        mountingHole(x + 11, bodyTop + 10, 3.8),
        mountingHole(x + w - 11, bodyTop + 10, 3.8),
        transducer(leftCx, "T"),
        transducer(rightCx, "R"),
        // Central 4MHz metallic crystal oval between transducers
        `<rect x="${cx - 10}" y="${bodyTop + 8}" width="20" height="8" rx="4" fill="url(#jb-silver-metal)" stroke="#475569" stroke-width="0.9" />`,
      ].join("");
    },
  });

  registerBoardSilhouette({
    id: "motor-l298n",
    label: "L298N Dual H-Bridge Motor Driver (Red PCB + Heatsink)",
    priority: 24,
    proportions: { width: 236, minHeight: 280, pinPitch: 24 },
    match: (_board, text) => /l298n|h-?bridge|motor\s*driver/.test(text),
    style: () => ({
      darkSurface: true,
      headerText: "#FFFFFF",
      badgeBg: "#991B1B",
      badgeText: "#FEE2E2",
      pinLabelColor: "#FEF2F2",
    }),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      const bodyTop = y + pb.headerHeight;
      const bodyCy = bodyTop + (h - pb.headerHeight) / 2;
      const hsW = 46;
      const hsH = 54;
      const hsX = cx - hsW / 2;
      const hsY = bodyCy - hsH / 2 - 10;

      // Iconic black aluminum heatsink fins
      const fins = Array.from({ length: 6 }, (_, i) => {
        const fx = hsX + 4 + i * 7.4;
        return `<rect x="${fx.toFixed(1)}" y="${hsY}" width="3.8" height="${hsH}" rx="1" fill="#334155" />`;
      }).join("");

      return [
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="#7F1D1D" stroke="#EF4444" stroke-width="1.9" />`,
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="url(#jb-pcb-sheen)" />`,
        `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${pb.headerHeight}" rx="7.5" fill="#B91C1C" />`,
        mountingHole(x + w - 12, bodyTop + 12, 4.2),
        mountingHole(x + w - 12, y + h - 12, 4.2),
        // Black L298N multiwatt heatsink block
        `<rect x="${hsX}" y="${hsY}" width="${hsW}" height="${hsH}" rx="3" fill="#0F172A" stroke="#475569" stroke-width="1.3" />`,
        fins,
        `<text x="${cx}" y="${hsY + hsH + 12}" text-anchor="middle" fill="#FCA5A5" font-size="7.5" font-weight="700" font-family="ui-monospace, monospace">L298N</text>`,
        // Iconic blue screw terminal accent blocks
        `<rect x="${cx - 18}" y="${y + h - 30}" width="36" height="14" rx="2.5" fill="#2563EB" stroke="#93C5FD" stroke-width="0.9" />`,
        `<circle cx="${cx - 8}" cy="${y + h - 23}" r="2.8" fill="#CBD5E1" stroke="#1E3A8A" stroke-width="0.7" />`,
        `<circle cx="${cx + 8}" cy="${y + h - 23}" r="2.8" fill="#CBD5E1" stroke="#1E3A8A" stroke-width="0.7" />`,
        smdStatusLed(cx - 16, bodyTop + 18, "#EF4444"),
      ].join("");
    },
  });

  registerBoardSilhouette({
    id: "relay-module",
    label: "Songle 5V Relay Module (Blue Cube + Screw Terminals)",
    priority: 24,
    proportions: { width: 224, minHeight: 156, pinPitch: 26 },
    match: (_board, text) => /\brelay\b|srd-?05vdc/.test(text),
    style: () => ({
      darkSurface: true,
      headerText: "#FFFFFF",
      badgeBg: "#0F766E",
      badgeText: "#CCFBF1",
      pinLabelColor: "#F0FDFA",
    }),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      const bodyTop = y + pb.headerHeight;
      const bodyH = h - pb.headerHeight;
      const cubeW = Math.min(62, w * 0.34);
      const cubeH = Math.min(56, Math.max(38, bodyH * 0.56));
      const cubeX = cx - cubeW / 2;
      const cubeY = bodyTop + (bodyH - cubeH) / 2;

      return [
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="#0B4F4A" stroke="#14B8A6" stroke-width="1.9" />`,
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="url(#jb-pcb-sheen)" />`,
        `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${pb.headerHeight}" rx="7.5" fill="#0F766E" />`,
        // Iconic bright blue Songle relay cube
        `<rect x="${cubeX}" y="${cubeY}" width="${cubeW}" height="${cubeH}" rx="4" fill="#1D4ED8" stroke="#60A5FA" stroke-width="1.4" />`,
        `<text x="${cx}" y="${cubeY + cubeH * 0.44}" text-anchor="middle" fill="#EFF6FF" font-size="6.8" font-weight="700" font-family="ui-monospace, monospace">SONGLE</text>`,
        `<text x="${cx}" y="${cubeY + cubeH * 0.68}" text-anchor="middle" fill="#BFDBFE" font-size="5.8" font-family="ui-monospace, monospace">SRD-05VDC</text>`,
        // Power + trigger status LEDs
        smdStatusLed(cubeX - 10, cubeY + 12, "#EF4444"),
        smdStatusLed(cubeX - 10, cubeY + 24, "#22C55E"),
      ].join("");
    },
  });

  registerBoardSilhouette({
    id: "generic",
    label: "Generic Hardware PCB",
    priority: -100,
    style: (board, theme) => {
      const accent = resolveBoardAccent(board.kind, board.color, theme);
      return {
        darkSurface: theme === "dark",
        headerText: accent.headerText,
        badgeBg: accent.badgeBg,
        badgeText: accent.badgeText,
        pinLabelColor: theme === "light" ? "#0F172A" : "#F1F5F9",
      };
    },
    render(pb, theme) {
      const { x, y, width: w, height: h } = pb.rect;
      const accent = resolveBoardAccent(pb.board.kind, pb.board.color, theme);
      const r = 9;
      const hx = x + 1.5;
      const hy = y + 1.5;
      const hw = w - 3;
      const headerPath = `M ${hx + r} ${hy} H ${hx + hw - r} Q ${hx + hw} ${hy} ${hx + hw} ${hy + r} V ${hy + pb.headerHeight} H ${hx} V ${hy + r} Q ${hx} ${hy} ${hx + r} ${hy} Z`;
      return [
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${accent.bodyBg}" stroke="${accent.border}" stroke-width="1.9" />`,
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="url(#jb-pcb-sheen)" />`,
        `<path d="${headerPath}" fill="${accent.headerBg}" />`,
        mountingHole(x + w - 12, y + h - 12, 4.4),
      ].join("");
    },
  });
}
