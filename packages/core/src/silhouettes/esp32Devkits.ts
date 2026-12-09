import { getBoardDatabaseEntry } from "../boardDatabase.js";
import { qfnChip, rfShieldCan, smdTactileButton, smdStatusLed } from "./helpers.js";
import { boardConnector, registerBoardSilhouette } from "./registry.js";
import { getPcbPalette, getPcbStyle } from "./pcbPalette.js";

/** Schematic overview artwork; header order and USB centers carry the wiring meaning. */
export function registerEsp32DevkitSilhouettes(): void {
  for (const dual of [false, true]) {
    registerBoardSilhouette({
      id: dual ? "esp32-c6-devkitc" : "esp32-devkitc",
      label: dual ? "ESP32-C6 / H2 DevKit (dual USB-C overview)" : "Espressif DevKit / Saola (Micro-USB overview)",
      proportions: { width: 206, minHeight: 350, pinPitch: 24 },
      connectors: pb => {
        const cx = pb.rect.x + pb.rect.width / 2;
        const y = pb.rect.y + pb.rect.height + 2;
        return dual
          ? [boardConnector("USB", cx - 28, y, 32, 16, "usb-c"), boardConnector("USB_NATIVE", cx + 28, y, 32, 16, "usb-c")]
          : [boardConnector("USB", cx, y, 32, 16, "micro-usb")];
      },
      style: board => getPcbStyle(board, "#27272A"),
      render(pb) {
        const { x, y, width: w, height: h } = pb.rect;
        const cx = x + w / 2;
        const top = y + pb.headerHeight;
        const shieldY = top + 49;
        const model = getBoardDatabaseEntry(pb.board.template)?.silkscreenModel ?? "ESP32";
        const palette = getPcbPalette(pb.board, "#27272A");
        return [
          `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${palette.body}" stroke="${palette.border}" stroke-width="1.8"/>`,
          `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${pb.headerHeight}" rx="7" fill="${palette.header}"/>`,
          `<rect x="${cx - 35}" y="${top + 7}" width="70" height="31" rx="2" fill="#27272A" stroke="#71717A"/>`,
          `<path d="M ${cx - 29} ${top + 29} v-16 h9 v16 h9 v-16 h9 v16 h9 v-16 h9" fill="none" stroke="#D8BF77" stroke-width="2.2"/>`,
          rfShieldCan(cx - 37, shieldY, 74, 70, "ESPRESSIF", model),
          qfnChip(cx, y + h - 103, 25, { label: "UART", pinsPerSide: 5 }),
          smdStatusLed(cx + 25, y + h - 68, "#68DCA4"),
          smdTactileButton(cx - 30, y + h - 34, "RST"),
          smdTactileButton(cx + 30, y + h - 34, "BOOT"),
          `<text x="${cx}" y="${y + h - 12}" text-anchor="middle" fill="${palette.text}" font-size="7" font-family="ui-monospace,monospace">${dual ? "UART · USB/JTAG" : "USB · UART"}</text>`,
        ].join("");
      },
    });
  }
}
