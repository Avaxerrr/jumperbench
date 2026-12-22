import type { NormalizedBoard } from "../../schema.js";

/** Compact package key between terminal columns on the shared IC card. */
export function packageKey(board: NormalizedBoard, x: number, y: number) {
  if (board.customWidth && board.customWidth < 154) return null;
  if (board.pins.length === 3) {
    return `<g data-ic-case="TO-220" transform="translate(${x} ${y - 36})">
      <rect x="-13" y="-18" width="26" height="22" rx="2" fill="#b1b9c4"/>
      <circle cx="0" cy="-11" r="4" fill="#2d343c" stroke="#eef2f6"/>
      <path d="M-8 0v21M0 0v21M8 0v21" stroke="#a1a9b5" stroke-width="4"/>
      <rect x="-14" y="-4" width="28" height="17" rx="1.5" fill="#151921" stroke="#8893a2"/>
    </g>`;
  }
  const rows = board.pinsBySide.left.length;
  if (![4, 7, 8].includes(rows) || board.pinsBySide.right.length !== rows) return null;
  const height = (rows - 1) * 7 + 10;
  const leads = Array.from({ length: rows }, (_, i) => `M-16 ${i * 7 + 5}h32`).join(" ");
  return `<g data-ic-case="PDIP" transform="translate(${x} ${y - height + 5})">
    <path d="${leads}" stroke="#b1b9c4" stroke-width="3.5"/>
    <path d="M-10 0H-3a3 3 0 0 0 6 0H10V${height}H-10Z" fill="#151921" stroke="#8893a2"/>
    <circle cx="-5" cy="6" r="1.8" fill="#f6c56c"/>
  </g>`;
}
