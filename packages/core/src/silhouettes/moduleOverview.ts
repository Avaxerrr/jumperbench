import { getPcbPalette, getPcbStyle } from "./pcbPalette.js";
import { registerBoardSilhouette } from "./registry.js";

/** Manufacturer carrier wiring overview without invented component placement. */
export function registerModuleOverviewSilhouette(): void {
  registerBoardSilhouette({
    id: "module-overview", label: "Module / carrier wiring overview",
    style: board => getPcbStyle(board),
    render(pb) {
      const { x, y, width, height } = pb.rect, p = getPcbPalette(pb.board);
      return `<g data-module-overview="true"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="6" fill="${p.body}" stroke="${p.border}" stroke-width="1.5"/>` +
        `<rect x="${x + 1}" y="${y + 1}" width="${width - 2}" height="${pb.headerHeight}" rx="5" fill="${p.header}"/>` +
        `<title>WIRING OVERVIEW · NOT TO SCALE</title></g>`;
    },
  });
}
