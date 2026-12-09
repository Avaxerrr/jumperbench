import type { NormalizedBoard, NormalizedPin } from "./schema.js";
import type { PositionedBoard, PositionedPin } from "./layout.js";

/** Preserve each board's authored naming; physical positions belong in details.
 * Repeated signal/reserved labels need a compact position to distinguish them.
 */
export function getPinDisplayLabels(board: NormalizedBoard): ReadonlyMap<string, string> {
  const counts = new Map<string, number>();
  for (const pin of board.pins) counts.set(pin.label, (counts.get(pin.label) ?? 0) + 1);
  return new Map(board.pins.map(pin => {
    const commonSupply = pin.role === "gnd" || pin.role.startsWith("power_");
    const position = pin.row || pin.id;
    const disambiguate = !commonSupply && (counts.get(pin.label) ?? 0) > 1 && pin.label !== position;
    return [pin.id, disambiguate ? `${pin.label} ${position}` : pin.label];
  }));
}

export function getPinDetails(pin: NormalizedPin): string {
  return [
    `${pin.label} — Terminal: ${pin.ref}`,
    pin.row ? `Position: ${pin.row}` : "",
    pin.aliases.length ? `Aliases: ${pin.aliases.join(", ")}` : "",
    pin.unused ? "Unused / leave disconnected" : "",
    pin.note ?? "",
  ].filter(Boolean).join("\n");
}

/** Conservative width for the shared monospace pin label font. */
export function estimatePinLabelWidth(text: string, fontSize = 11.5): number {
  return Math.ceil(Array.from(text).reduce((sum, char) => sum + (char.charCodeAt(0) > 127 ? 1 : 0.65), 0) * fontSize);
}

export interface PinLabelPlacement {
  text: string;
  x: number;
  y: number;
  anchor: "start" | "end" | "middle";
  fontSize: number;
}

/** One visible label placement shared by the interactive board and SVG export. */
export function getPinLabelPlacement(pb: PositionedBoard, pp: PositionedPin, text: string, frameless: boolean): PinLabelPlacement | null {
  if (pp.connector || pb.hidePinLabels) return null;
  if (frameless || pb.terminalLayout === "servo-connector") {
    const bottom = pb.pins.filter(p => p.pin.side === "bottom");
    const i = pp.pin.side === "bottom" ? bottom.findIndex(p => p.pin.id === pp.pin.id) : -1;
    let x = pp.pin.side === "left" ? pp.x + 8 : pp.pin.side === "right" ? pp.x - 8 : pp.x;
    let y = pp.pin.side === "top" ? pp.y - 10 : pp.y - 8;
    let anchor: PinLabelPlacement["anchor"] = pp.pin.side === "left" ? "start" : pp.pin.side === "right" ? "end" : "middle";
    if (pb.terminalLayout) { x = pp.x; y = pp.y + 18; anchor = "middle"; }
    else if (pp.pin.side === "bottom" && bottom.length >= 2) {
      if (i === 0) { x = pp.x - 9; y = pp.y + 3; anchor = "end"; }
      else if (i === bottom.length - 1) { x = pp.x + 9; y = pp.y + 3; anchor = "start"; }
      else y = pp.y + 15;
    }
    return { text, x, y, anchor, fontSize: 9.5 };
  }
  if (pp.pin.side === "left") return { text, x: pp.x + 11, y: pp.y + 4, anchor: "start", fontSize: 11.5 };
  if (pp.pin.side === "right") return { text, x: pp.x - 11, y: pp.y + 4, anchor: "end", fontSize: 11.5 };
  return { text, x: pp.x, y: pp.pin.side === "top" ? pb.rect.y + pb.headerHeight + 18 : pp.y - 11, anchor: "middle", fontSize: 10.5 };
}

/** Keep hover tools clear of labels on compact frameless packages. */
export function getFramelessChromeY(pb: PositionedBoard, hasInfo: boolean): number {
  const labels = getPinDisplayLabels(pb.board);
  const left = pb.rect.x + pb.rect.width - (hasInfo ? 41 : 20);
  const right = pb.rect.x + pb.rect.width - 2;
  const placements = pb.pins.map(pin => getPinLabelPlacement(pb, pin, labels.get(pin.pin.id) ?? pin.pin.label, true)).filter((p): p is PinLabelPlacement => p !== null);
  const overlaps = (y: number) => placements.some(p => {
    const width = estimatePinLabelWidth(p.text, p.fontSize);
    const x = p.anchor === "end" ? p.x - width : p.anchor === "middle" ? p.x - width / 2 : p.x;
    return x < right + 2 && x + width > left - 2 && p.y - p.fontSize < y + 20 && p.y + p.fontSize * 0.25 > y - 2;
  });
  for (const y of [pb.rect.y + 2, pb.rect.y - 24, pb.rect.y - 48]) if (!overlaps(y)) return y;
  return pb.rect.y - 72;
}
