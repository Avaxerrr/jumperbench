import { mountingHole, qfnChip, rfShieldCan, smdTactileButton } from "./helpers.js";
import { boardConnector, registerBoardSilhouette } from "./registry.js";
import { getPcbPalette, getPcbStyle } from "./pcbPalette.js";

/** Numbered J1 breakout overview; specialist interfaces are reference artwork. */
export function registerEsp32P4Silhouette(): void {
  registerBoardSilhouette({
    id: "esp32-p4-function",
    label: "ESP32-P4X Function EV (J1 breakout overview)",
    proportions: { width: 320, minHeight: 570, pinPitch: 24 },
    connectors: pb => {
      const cx = pb.rect.x + pb.rect.width / 2;
      const y = pb.rect.y + pb.rect.height + 2;
      return [
        boardConnector("USB", cx - 74, y, 36, 18, "usb-c"),
        boardConnector("USB_FS", cx, y, 36, 18, "usb-c"),
        boardConnector("USB_HS", cx + 74, y, 36, 18, "usb-c"),
      ];
    },
    style: board => getPcbStyle(board, "#27272A"),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      const top = y + pb.headerHeight;
      const centerY = top + (h - pb.headerHeight) * 0.42;
      const palette = getPcbPalette(pb.board, "#27272A");
      const smallText = (dy: number, text: string, fill = palette.text) =>
        `<text x="${cx}" y="${dy}" text-anchor="middle" fill="${fill}" font-size="8" font-family="ui-monospace,monospace">${text}</text>`;
      return [
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${palette.body}" stroke="${palette.border}" stroke-width="1.8"/>`,
        `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${pb.headerHeight}" rx="9" fill="${palette.header}"/>`,
        `<g pointer-events="none">`,
        mountingHole(cx - 42, top + 17, 4), mountingHole(cx + 42, top + 17, 4),
        smallText(top + 34, "J1 HEADER BREAKOUT", "#E2C780"),
        smallText(top + 47, "ODD &#8592; &#8594; EVEN"),
        qfnChip(cx, centerY, 56, { label: "ESP32-P4", pinsPerSide: 10 }),
        smallText(centerY + 48, "P4X · RISC-V", "#D9EAF4"),
        `<rect x="${cx - 46}" y="${centerY + 65}" width="92" height="57" rx="3" fill="#163749" stroke="#406A7C"/>`,
        rfShieldCan(cx - 29, centerY + 74, 58, 34, "ESP32-C6", "Wi-Fi / BLE"),
        smallText(centerY + 139, "INTERFACE OVERVIEW"),
        `<rect x="${cx - 49}" y="${centerY + 150}" width="98" height="63" rx="4" fill="#193D4B" stroke="#5D8791" stroke-dasharray="3 3"/>`,
        smallText(centerY + 166, "MIPI CSI / DSI"),
        smallText(centerY + 180, "ETH · AUDIO · SD"),
        smallText(centerY + 198, "REFERENCE ONLY", "#9AAEB8"),
        smdTactileButton(cx - 30, y + h - 45, "RST"),
        smdTactileButton(cx + 30, y + h - 45, "BOOT"),
        ...[[-74, "SERIAL/JTAG"], [0, "OTG FS"], [74, "OTG HS"]].map(([dx, label]) =>
          `<text x="${cx + Number(dx)}" y="${y + h - 11}" text-anchor="middle" fill="#C2DDE9" font-size="7" font-family="ui-monospace,monospace">${label}</text>`),
        `</g>`,
      ].join("");
    },
  });
}
