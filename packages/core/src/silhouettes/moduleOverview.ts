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
        `<text x="${x + width / 2}" y="${y + height / 2}" text-anchor="middle" fill="${p.text}" font-size="11">CARRIER / MODULE</text>` +
        `<text x="${x + width / 2}" y="${y + height - 20}" text-anchor="middle" fill="${p.text}" font-size="8">WIRING OVERVIEW · NOT TO SCALE</text></g>`;
    },
  });
}
