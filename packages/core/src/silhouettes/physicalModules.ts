import type { PositionedBoard } from "../layout.js";
import { mountingHole, qfnChip, smdCap, smdResistor, smdStatusLed } from "./helpers.js";
import { registerBoardSilhouette } from "./registry.js";
import { getPcbPalette, getPcbStyle } from "./pcbPalette.js";

const blueStyle = () => ({ darkSurface: true, headerText: "#F8FAFC", badgeBg: "#163D66", badgeText: "#DBEAFE", pinLabelColor: "#EFF6FF" });
function pcb(pb: PositionedBoard, color = "#123D63", border = "#60A5FA") {
  const { x, y, width: w, height: h } = pb.rect;
  if (pb.board.color) {
    const palette = getPcbPalette(pb.board, color);
    color = palette.body;
    border = palette.border;
  }
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${color}" stroke="${border}" stroke-width="1.8" />` +
    `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${pb.headerHeight}" rx="6" fill="#000" opacity="0.2" />` +
    [mountingHole(x + 10, y + pb.headerHeight + 10, 4), mountingHole(x + w - 10, y + pb.headerHeight + 10, 4),
      mountingHole(x + 10, y + h - 10, 4), mountingHole(x + w - 10, y + h - 10, 4)].join("");
}
export function terminalBlock(x: number, y: number, count: number, pitch = 18) {
  return `<g><rect x="${x}" y="${y}" width="${count * pitch}" height="25" rx="3" fill="#2276BA" stroke="#93C5FD" />` +
    Array.from({ length: count }, (_, i) => {
      const cx = x + pitch * (i + 0.5);
      return `<rect x="${cx - 6}" y="${y + 18}" width="12" height="5" rx="1" fill="#082F49" />` +
        `<circle cx="${cx}" cy="${y + 9}" r="5.5" fill="url(#jb-metal-v)" stroke="#475569" />` +
        `<path d="M ${cx - 3} ${y + 12} L ${cx + 3} ${y + 6}" stroke="#334155" stroke-width="1.4" />`;
    }).join("") + `</g>`;
}

/** Distinct silhouettes for familiar parts; electrical terminals remain in the pin layer. */
export function registerPhysicalModuleSilhouettes() {
  registerBoardSilhouette({
    id: "servo-sg90", label: "SG90 Micro Servo", priority: 35,
    proportions: { width: 260, minHeight: 260, pinPitch: 28 },
    match: (board, text) => board.kind === "servo" || /\bsg90\b/.test(text),
    style: (_board, theme) => theme === "light"
      ? { ...blueStyle(), darkSurface: false, headerText: "#0F172A", pinLabelColor: "#0F172A" } : blueStyle(),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const bw = Math.min(110, w - 100), bx = x + (w - bw) / 2;
      const by = y + pb.headerHeight + 12, bh = h - pb.headerHeight - 90;
      const shaftX = bx + bw * 0.64, shaftY = by + 25;
      const cables = pb.pins.map((p, i) => {
        const color = /gnd/i.test(p.pin.role) ? "#996443" : /power|vcc/i.test(p.pin.role) ? "#EF4444" : "#FB923C";
        const sx = bx + 10 + i * 7, sy = by + bh - 2;
        return `<path d="M ${sx} ${sy} C ${sx} ${sy + 20}, ${p.x} ${p.y - 22}, ${p.x} ${p.y}" fill="none" stroke="${color}" stroke-width="3.5" stroke-linejoin="round" />`;
      }).join("");
      return `<g data-physical-package="sg90">${cables}` +
        (pb.terminalLayout === "servo-connector" ? `<rect x="${x + w / 2 - 68}" y="${y + h - 44}" width="136" height="20" rx="3" fill="#172033" stroke="#64748B" />` : "") +
        `<rect x="${bx - 12}" y="${by + 54}" width="${bw + 24}" height="18" rx="3" fill="#1D4ED8" stroke="#93C5FD" />` +
        mountingHole(bx - 6, by + 63, 3.5) + mountingHole(bx + bw + 6, by + 63, 3.5) +
        `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="8" fill="url(#jb-cap-blue)" stroke="#93C5FD" stroke-width="1.8" />` +
        `<path d="M ${bx + 5} ${by + bh - 16} H ${bx + bw - 5} M ${bx + 5} ${by + 51} H ${bx + bw - 5}" stroke="#1E40AF" stroke-width="2" />` +
        `<rect x="${bx + 10}" y="${by + bh - 43}" width="${bw - 20}" height="25" rx="2" fill="#E2E8F0" />` +
        `<text x="${bx + bw / 2}" y="${by + bh - 26}" fill="#1E3A8A" text-anchor="middle" font-size="11" font-weight="800">SG90</text>` +
        `<circle cx="${shaftX}" cy="${shaftY}" r="14" fill="#E2E8F0" stroke="#64748B" />` +
        `<rect x="${shaftX - 7}" y="${shaftY - 30}" width="14" height="60" rx="7" fill="#F8FAFC" stroke="#94A3B8" transform="rotate(30 ${shaftX} ${shaftY})" />` +
        `<circle cx="${shaftX}" cy="${shaftY}" r="5" fill="url(#jb-metal-v)" stroke="#475569" />` +
        `<path d="M ${shaftX - 2} ${shaftY} H ${shaftX + 2}" stroke="#475569" /></g>`;
    },
  });
  for (const oled of [true, false]) registerBoardSilhouette({
    id: oled ? "display-ssd1306" : "display-st7789", label: oled ? "SSD1306 Landscape OLED" : "ST7789 Square TFT", priority: 32,
    proportions: { width: oled ? 280 : 286, minHeight: oled ? 190 : 266, pinPitch: 24 },
    match: (board, text) => oled ? /ssd1306/.test(`${board.template} ${text}`) : /st7789/.test(`${board.template} ${text}`), style: board => board.color ? getPcbStyle(board) : blueStyle(),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const availableW = w - 94, availableH = h - pb.headerHeight - 32;
      const sw = oled ? Math.min(availableW, availableH * 2) : Math.min(availableW, availableH);
      const sh = oled ? sw / 2 : sw;
      const sx = x + 80 + (availableW - sw) / 2, sy = y + pb.headerHeight + 14 + (availableH - sh) / 2;
      return `<g data-physical-package="${oled ? "ssd1306" : "st7789"}">` + pcb(pb, "#101C30", "#64748B") +
        `<rect x="${sx - 4}" y="${sy - 4}" width="${sw + 8}" height="${sh + 8}" rx="3" fill="#111827" stroke="#94A3B8" />` +
        `<rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="1" fill="url(#jb-oled-glass)" stroke="#334155" />` +
        `<path d="M ${sx + 2} ${sy + 2} H ${sx + sw * 0.55} L ${sx + 2} ${sy + sh * 0.65} Z" fill="#CBD5E1" opacity="0.07" />` +
        `<rect x="${sx + sw * 0.3}" y="${sy + sh + 4}" width="${sw * 0.4}" height="7" rx="1" fill="url(#jb-copper-top)" />` +
        `<path d="M ${sx + sw * 0.35} ${sy + sh + 5} H ${sx + sw * 0.65}" stroke="#FCD34D" stroke-width="0.7" /></g>`;
    },
  });
  for (const imu of [true, false]) registerBoardSilhouette({
    id: imu ? "sensor-gy521" : "sensor-bme280", label: imu ? "GY-521 IMU Breakout" : "BME280 Metal Sensor Breakout", priority: 32,
    proportions: { width: imu ? 246 : 230, minHeight: 208, pinPitch: 22 },
    match: (board, text) => imu ? /gy-?521|mpu-?6050/.test(`${board.template} ${text}`) : /bme280|bmp280/.test(`${board.template} ${text}`), style: board => board.color ? getPcbStyle(board) : blueStyle(),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w * 0.72, cy = y + pb.headerHeight + (h - pb.headerHeight) * 0.45;
      const chip = imu ? qfnChip(cx, cy, 47, { pinsPerSide: 6 }) :
        `<rect x="${cx - 22}" y="${cy - 17}" width="44" height="34" rx="3" fill="url(#jb-metal-v)" stroke="#64748B" stroke-width="1.5" />` +
        `<circle cx="${cx + 10}" cy="${cy - 6}" r="3.5" fill="#0F172A" stroke="#94A3B8" />` +
        `<text x="${cx - 3}" y="${cy + 8}" fill="#334155" font-size="6.5" text-anchor="middle">BME280</text>`;
      return `<g data-physical-package="${imu ? "gy521" : "bme280"}">` + pcb(pb, imu ? "#0F4771" : "#234F76") + chip +
        smdCap(cx - 21, cy + 43) + smdResistor(cx, cy + 43) + smdResistor(cx + 21, cy + 43) +
        `<rect x="${cx - 12}" y="${cy - 55}" width="24" height="10" rx="2" fill="#222E40" stroke="#94A3B8" />` +
        smdStatusLed(cx + 29, cy - 42, "#EF4444") +
        `<text x="${cx}" y="${y + h - 25}" fill="#CBD5E1" text-anchor="middle" font-size="10">${imu ? "GY-521" : "BME / BMP"}</text></g>`;
    },
  });
}
