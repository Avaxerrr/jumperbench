import { registerBoardSilhouette } from "./registry.js";
import { getPcbPalette } from "./pcbPalette.js";

/** A package-terminal reference, without a fictional breakout PCB or support parts. */
export function registerIcPackageSilhouette(): void {
  for (const id of ["ic-package", "package-reference"]) registerBoardSilhouette({
    id, label: id === "ic-package" ? "IC package pinout overview" : "Package / housing terminal reference",
    style: board => {
      const p = getPcbPalette(board, "#27272A");
      return { darkSurface: p.darkSurface, headerText: p.text, badgeBg: p.header, badgeText: p.text, pinLabelColor: p.text };
    },
    render(pb) {
      const { x, y, width, height } = pb.rect, p = getPcbPalette(pb.board, "#27272A");
      return `<g data-package-overview="true"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="5" fill="${p.body}" stroke="${p.border}" stroke-width="1.5"/>` +
        `<rect x="${x + 1}" y="${y + 1}" width="${width - 2}" height="${pb.headerHeight}" rx="4" fill="${p.header}"/>` +
        `<title>PACKAGE PINOUT · NOT TO SCALE</title></g>`;
    },
  });
}
