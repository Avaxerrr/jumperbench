import { escapeXml, qfnChip, smdTactileButton } from "./helpers.js";
import { boardConnector, registerBoardSilhouette } from "./registry.js";
import { getPcbPalette } from "./pcbPalette.js";

/** Schematic connector/header overviews, not component-placement drawings or footprints. */
export function registerCatalogControllerSilhouettes(): void {
  registerBoardSilhouette({
    id:"usb-power-source",label:"USB power source",proportions:{width:180,minHeight:120},
    style:()=>({darkSurface:true,headerText:"#FFFFFF",badgeBg:"#18181B",badgeText:"#F4F4F5",pinLabelColor:"#F4F4F5"}),
    connectors:pb=>[{...boardConnector("USB",pb.rect.x+pb.rect.width+4,pb.rect.y+pb.rect.height/2,30,14,"usb-a"),side:"right"}],
    render:pb=>`<rect x="${pb.rect.x}" y="${pb.rect.y}" width="${pb.rect.width}" height="${pb.rect.height}" rx="16" fill="#27272A" stroke="#71717A"/><text x="${pb.rect.x+pb.rect.width/2}" y="${pb.rect.y+pb.rect.height*.64}" text-anchor="middle" fill="#FAFAFA" font-size="24">${escapeXml(pb.board.voltage?.raw??"5V")} USB</text>`,
  });
  for (const id of ["rpi-pico-w", "rpi-pico2", "rpi-pico2-w", "xiao-overview", "sbc-header", "sbc-dual-header", "sbc-beaglebone", "controller-header", "controller-mini-usb", "controller-micro-usb", "controller-usb-b", "controller-usb-c"]) {
    const pico = id.startsWith("rpi-pico"), xiao = id === "xiao-overview", sbc = id.startsWith("sbc-");
    registerBoardSilhouette({
      id, label: `${id} · header overview`,
      proportions: { width: xiao ? 180 : sbc ? 310 : 190, minHeight: xiao ? 210 : 330, pinPitch: 22 },
      connectors: pico || xiao ? pb => [boardConnector("USB", pb.rect.x + pb.rect.width / 2, pb.rect.y - 4, pico ? 28 : 32, 14, pico ? "micro-usb" : "usb-c")]
        : id.startsWith("controller-") ? pb => {
          const ports = pb.board.pins.filter(p => p.role === "usb_power");
          const type = id === "controller-mini-usb" ? "mini-usb" : id === "controller-micro-usb" ? "micro-usb" : id === "controller-usb-b" ? "usb-b" : "usb-c";
          return ports.map((p,i) => boardConnector(p.id, pb.rect.x + pb.rect.width * (i+1)/(ports.length+1), p.side === "top" ? pb.rect.y-4 : pb.rect.y+pb.rect.height+4, 30, 14, type));
        } : undefined,
      style: board => {
        const p = getPcbPalette(board);
        return { darkSurface: p.darkSurface, headerText: p.text, badgeBg: p.header, badgeText: p.text, pinLabelColor: p.text };
      },
      render(pb) {
        const { x, y, width: w, height: h } = pb.rect;
        const cx = x + w / 2, bodyY = y + pb.headerHeight, cy = bodyY + (h - pb.headerHeight) / 2;
        const palette = getPcbPalette(pb.board);
        const wireless = /-w$/.test(id);
        return [
          `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${palette.body}" stroke="${palette.border}" stroke-width="1.5"/>`,
          `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${pb.headerHeight}" rx="5" fill="${palette.header}"/>`,
          qfnChip(cx, cy, Math.min(36, w * .23), { label: sbc ? "SoC" : "MCU", pinsPerSide: 7 }),
          pico ? smdTactileButton(cx, bodyY + 20, "BOOTSEL", "#F8FAFC") : "",
          wireless ? `<rect x="${cx - 23}" y="${cy + 45}" width="46" height="34" rx="2" fill="#A1A1AA" stroke="#D4D4D8"/><text x="${cx}" y="${cy + 65}" text-anchor="middle" fill="#18181B" font-size="8">RADIO</text>` : "",
          `<text x="${cx}" y="${y + h - 20}" text-anchor="middle" fill="${palette.text}" font-size="8">${sbc ? "HEADER REFERENCE" : "PINOUT OVERVIEW"}</text>`,
        ].join("");
      },
    });
  }
}
