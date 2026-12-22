import type { PositionedBoard } from "../../layout.js";
import { escapeXml } from "../../silhouettes/helpers.js";

const segments = "M-12 -29H12M15 -26V-3M15 3V26M12 29H-12M-15 26V3M-15 -3V-26M-12 0H12";
export function renderArtwork({ board, rect, pins }: PositionedBoard) {
  const x = rect.x + rect.width / 2;
  const y = rect.y + rect.height / 2;
  const digits = pins.some(p => p.pin.id === "DIG1") ? 4 : 1;
  const width = digits === 4 ? 220 : 100;
  const leads = pins.map(p => {
    const end = x + (p.x - x) * (digits === 4 ? 0.6 : 0.5);
    return `M${p.x} ${p.y} L${end} ${y + (p.pin.side === "top" ? -45 : 45)}`;
  }).join(" ");
  const faces = Array.from({ length: digits }, (_, i) =>
    `<g transform="translate(${(i - (digits - 1) / 2) * 51 - 3} -7) skewX(-6)">
      <path d="${segments}" stroke="#a44740" stroke-width="4.5" fill="none" />
      <circle cx="21" cy="29" r="2.8" fill="#a44740" />
    </g>`).join("");
  const name = board.name.length > 14 ? board.name.slice(0, 13) + "…" : board.name;
  return `<path d="${leads}" stroke="#64748b" fill="none" stroke-width="3" />
    <g data-display-digits="${digits}" transform="translate(${x} ${y})">
      <rect x="${-width / 2}" y="-46" width="${width}" height="92" rx="5" fill="#20242a" stroke="#687481" stroke-width="2" />
      ${faces}
      ${digits === 4 ? '<circle cx="0" cy="-17" r="2.5" fill="#545058"/><circle cx="0" cy="3" r="2.5" fill="#545058"/>' : ""}
      <text x="0" y="39" font-size="10" text-anchor="middle" fill="#e2e8f0">${escapeXml(name)}</text>
    </g>`;
}
