import { getBoardDatabaseEntry } from "../boardDatabase.js";
import { escapeXml, qfnChip, smdTactileButton } from "./helpers.js";
import { boardConnector, registerBoardSilhouette } from "./registry.js";

/** Connector/header overviews, not component-placement drawings. Pin positions remain exact. */
export function registerCatalogControllerSilhouettes(): void {
  for (const id of ["rpi-pico-w", "rpi-pico2", "rpi-pico2-w", "xiao-overview", "sbc-header", "sbc-dual-header", "controller-header"]) {
    const pico = id.startsWith("rpi-pico"), xiao = id === "xiao-overview", sbc = id.startsWith("sbc-");
    registerBoardSilhouette({
      id, label: `${id} · header overview`,
      proportions: { width: xiao ? 180 : sbc ? 310 : 190, minHeight: xiao ? 210 : 330, pinPitch: 22 },
      connectors: pico || xiao ? pb => [boardConnector("USB", pb.rect.x + pb.rect.width / 2, pb.rect.y - 4, pico ? 28 : 32, 14, pico ? "micro-usb" : "usb-c")] : undefined,
      style: () => ({ darkSurface: true, headerText: "#FFFFFF", badgeBg: "#166534", badgeText: "#DCFCE7", pinLabelColor: "#F0FDF4" }),
      render(pb) {
        const { x, y, width: w, height: h } = pb.rect;
        const cx = x + w / 2, bodyY = y + pb.headerHeight, cy = bodyY + (h - pb.headerHeight) / 2;
        const chip = getBoardDatabaseEntry(pb.board.template)?.silkscreenModel ?? "HEADER";
        const wireless = /-w$/.test(id);
        return [
          `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="#0B5330" stroke="#4ADE80" stroke-width="1.5"/>`,
          `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${pb.headerHeight}" rx="5" fill="#166534"/>`,
          qfnChip(cx, cy, Math.min(36, w * .23), { label: escapeXml(chip), pinsPerSide: 7 }),
          pico ? smdTactileButton(cx, bodyY + 20, "BOOTSEL", "#F8FAFC") : "",
          wireless ? `<rect x="${cx - 23}" y="${cy + 45}" width="46" height="34" rx="2" fill="#A1A1AA" stroke="#D4D4D8"/><text x="${cx}" y="${cy + 65}" text-anchor="middle" fill="#18181B" font-size="8">RADIO</text>` : "",
          `<text x="${cx}" y="${y + h - 20}" text-anchor="middle" fill="#DCFCE7" font-size="8">${sbc ? "HEADER REFERENCE" : "PINOUT OVERVIEW"}</text>`,
        ].join("");
      },
    });
  }
}
