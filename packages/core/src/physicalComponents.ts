import type { PositionedBoard } from "./layout.js";
import type { ThemeMode } from "./presets.js";
import { escapeXml } from "./silhouettes/helpers.js";
import type { NormalizedBoard } from "./schema.js";

/** Existing side-pin circuits keep their identities while displaying a physical three-lead package. */
export function getThreeLeadTerminalOrder(board: NormalizedBoard): string[] | null {
  const orders: Record<string, string[]> = {
    transistor: ["E", "B", "C"], mosfet: ["G", "D", "S"],
    regulator: ["GND", "OUT", "IN"], potentiometer: ["VCC", "OUT", "GND"],
  };
  const order = orders[board.kind];
  if (!order || board.pins.length !== 3 || !order.every((id) => board.pins.some((p) => p.id === id))) return null;
  if (board.pins.every((p) => p.side === "bottom")) return board.pinsBySide.bottom.map((p) => p.id);
  // Preserve the pin-flip control for legacy left/right pin layouts.
  const reference = board.kind === "transistor" ? "B" : board.kind === "mosfet" ? "G" : board.kind === "regulator" ? "IN" : "VCC";
  return board.pins.find((p) => p.id === reference)?.side === "right" ? [...order].reverse() : order;
}

export function getTwoLeadTerminalOrder(board: NormalizedBoard): string[] | null {
  const radialCap = board.kind === "capacitor" && board.polarized;
  const pouch = board.kind === "battery" && /lipo|pouch/i.test(`${board.name} ${board.value}`) && !/18650/i.test(board.name);
  if ((!radialCap && !pouch) || board.pins.length !== 2 || !board.pins.some((p) => p.id === "POS") || !board.pins.some((p) => p.id === "NEG")) return null;
  return board.pins.map((p) => p.id);
}

/** Package illustrations with visible legs fanning out to the existing logical contacts. */
export function renderPhysicalComponent(pb: PositionedBoard, theme: ThemeMode): string | null {
  const { board, rect, pins } = pb;
  const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2 - 10;
  const color = theme === "light" ? "#0F172A" : "#E2E8F0";
  const label = `${board.name}${board.value ? ` · ${board.value}` : ""}`;
  const caption = `<text x="${cx}" y="${rect.y + rect.height - 2}" text-anchor="middle" fill="${color}" font-size="11" font-weight="700">${escapeXml(label)}</text>`;
  const lead = (d: string, wireColor?: string) => `<path d="${d}" fill="none" stroke="${wireColor ?? "#94A3B8"}" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round" />` +
    (wireColor ? "" : `<path d="${d}" fill="none" stroke="#E2E8F0" stroke-width="1.1" stroke-linejoin="round" />`);
  const legs = (ids: string[], bodyBottom: number, spread = 12) => pins.map((p, i) => {
    if (pb.terminalLayout === "three-lead") return lead(`M ${p.x} ${bodyBottom} V ${p.y}`);
    const slot = ids.indexOf(p.pin.id.toUpperCase());
    const sx = cx + ((slot < 0 ? i : slot) - (ids.length - 1) / 2) * spread;
    const bend = bodyBottom + 14 + i * 4;
    return lead(p.pin.side === "bottom" ? `M ${sx} ${bodyBottom} V ${bend} L ${p.x} ${p.y}` :
      `M ${sx} ${bodyBottom} V ${bend} H ${p.x + (p.x < cx ? 8 + i * 7 : -8 - i * 7)} V ${p.y} H ${p.x}`);
  }).join("");
  if (["regulator", "mosfet", "transistor"].includes(board.kind)) {
    const transistor = board.kind === "transistor", regulator = board.kind === "regulator";
    const ids = transistor ? ["E", "B", "C"] : regulator ? ["GND", "OUT", "IN"] : ["G", "D", "S"];
    const bottom = cy + 12;
    let body: string;
    if (transistor) body = `<path d="M ${cx - 21} ${bottom} V ${cy - 12} Q ${cx - 21} ${cy - 28} ${cx} ${cy - 28} Q ${cx + 21} ${cy - 28} ${cx + 21} ${cy - 12} V ${bottom} Z" fill="url(#jb-ic-pkg)" stroke="#94A3B8" stroke-width="1.3" />` +
      `<path d="M ${cx - 17} ${cy - 11} H ${cx + 17}" stroke="#64748B" />` +
      `<text x="${cx}" y="${cy + 3}" fill="#E2E8F0" font-size="7.5" text-anchor="middle">${escapeXml((board.value ?? "NPN").slice(0, 9))}</text>`;
    else body = `<rect x="${cx - (regulator ? 26 : 20)}" y="${cy - 36}" width="${regulator ? 52 : 40}" height="${regulator ? 23 : 26}" rx="2" fill="url(#jb-metal-v)" stroke="#64748B" />` +
      (regulator ? `<path d="M ${cx - 20} ${cy - 33} H ${cx + 20}" stroke="#FFFFFF" />` : `<circle cx="${cx}" cy="${cy - 25}" r="5" fill="#0F172A" stroke="#64748B" />`) +
      `<rect x="${cx - (regulator ? 36 : 24)}" y="${cy - 17}" width="${regulator ? 72 : 48}" height="29" rx="3" fill="url(#jb-ic-pkg)" stroke="#94A3B8" stroke-width="1.3" />` +
      `<path d="M ${cx - 20} ${cy - 13} H ${cx + 20}" stroke="#FFFFFF" opacity="0.25" />` +
      `<text x="${cx}" y="${cy - 3}" text-anchor="middle" fill="#E2E8F0" font-size="7.5">${regulator ? "LDO" : escapeXml((board.value ?? "MOSFET").slice(0, 9))}</text>` +
      `<text x="${cx}" y="${cy + 7}" text-anchor="middle" fill="#94A3B8" font-size="6.5">${regulator ? escapeXml(board.voltage?.raw ?? "REG") : "MOSFET"}</text>`;
    return `<g data-physical-package="${transistor ? "to92" : regulator ? "sot223" : "to220"}">${legs(ids, bottom)}${body}</g>${caption}`;
  }
  if (board.kind === "capacitor" && board.polarized) {
    const neg = pins.find((p) => p.pin.id.toUpperCase() === "NEG");
    const pos = pins.find((p) => p.pin.id.toUpperCase() === "POS");
    const reversed = !!neg && !!pos && (neg.x < pos.x || (neg.x === pos.x && neg.y < pos.y));
    const stripeX = reversed ? cx - 20 : cx + 9;
    const capLeads = pins.map((p, i) => {
      if (pb.terminalLayout === "two-lead") return lead(`M ${p.x} ${cy + 20} V ${p.y}`);
      const negative = p.pin.id.toUpperCase() === "NEG";
      const sx = cx + ((negative !== reversed) ? 9 : -9);
      const bend = cy + 29 + i * 5;
      return lead(`M ${sx} ${cy + 20} V ${bend} H ${p.x + (p.x < cx ? 7 : -7)} V ${p.y} H ${p.x}`);
    }).join("");
    return `<g data-physical-package="radial-electrolytic" data-polarity-angle="${reversed ? 180 : 0}" data-negative-side="${reversed ? "left" : "right"}">${capLeads}` +
      `<rect x="${cx - 23}" y="${cy - 25}" width="46" height="49" rx="6" fill="url(#jb-cap-blue)" stroke="#60A5FA" stroke-width="1.4" />` +
      `<rect x="${stripeX}" y="${cy - 20}" width="11" height="40" rx="2" fill="#CBD5E1" />` +
      `<text x="${stripeX + 5.5}" y="${cy - 5}" text-anchor="middle" fill="#0F172A" font-size="12" font-weight="900">−</text>` +
      `<text x="${stripeX + 5.5}" y="${cy + 11}" text-anchor="middle" fill="#0F172A" font-size="12" font-weight="900">−</text>` +
      `<text x="${reversed ? cx + 7 : cx - 7}" y="${cy - 5}" text-anchor="middle" fill="#EFF6FF" font-size="12" font-weight="800">+</text>` +
      `<ellipse cx="${cx}" cy="${cy - 24}" rx="22" ry="7" fill="url(#jb-metal-v)" stroke="#94A3B8" />` +
      `<path d="M ${cx - 12} ${cy - 27} L ${cx + 12} ${cy - 21} M ${cx + 12} ${cy - 27} L ${cx - 12} ${cy - 21}" stroke="#64748B" />` +
      `<path d="M ${cx - 18} ${cy - 14} V ${cy + 17}" stroke="#FFFFFF" opacity="0.22" stroke-width="2" /></g>${caption}`;
  }
  if (board.kind === "potentiometer") {
    const trimmer = /trimm|3296|3362/i.test(`${board.name} ${board.value}`);
    const radiusX = pb.terminalLayout === "three-lead" ? Math.max(31, (Math.max(...pins.map((p) => p.x)) - Math.min(...pins.map((p) => p.x))) / 2 + 10) : 31;
    const body = trimmer ? `<rect x="${cx - radiusX}" y="${cy - 23}" width="${radiusX * 2}" height="46" rx="4" fill="url(#jb-cap-blue)" stroke="#60A5FA" />` :
      `<rect x="${cx - radiusX - 5}" y="${cy - 7}" width="${radiusX * 2 + 10}" height="16" rx="3" fill="url(#jb-metal-v)" stroke="#64748B" />` +
      `<ellipse cx="${cx}" cy="${cy}" rx="${radiusX}" ry="26" fill="#87572F" stroke="#D6B58B" stroke-width="2" />` +
      `<circle cx="${cx}" cy="${cy}" r="21" fill="url(#jb-metal-v)" stroke="#64748B" />`;
    return `<g data-physical-package="${trimmer ? "trimmer" : "rotary-potentiometer"}">${legs(["VCC", "OUT", "GND"], cy + 8, 15)}${body}` +
      `<circle cx="${cx}" cy="${cy}" r="${trimmer ? 13 : 12}" fill="url(#jb-metal-h)" stroke="#475569" />` +
      `<path d="M ${cx - 8} ${cy + 7} L ${cx + 8} ${cy - 7}" stroke="#334155" stroke-width="3" />` +
      (!trimmer ? Array.from({length: 10}, (_, i) => `<path d="M ${cx - 7 + i * 1.5} ${cy - 9} V ${cy + 9}" stroke="#FFFFFF" opacity="0.25" />`).join("") : "") +
      `</g>${caption}`;
  }
  if (board.kind === "battery" && /lipo|pouch/i.test(`${board.name} ${board.value}`) && !/18650/i.test(board.name)) {
    const neg = pins.find((p) => p.pin.role === "gnd"), pos = pins.find((p) => p.pin.role !== "gnd");
    const reversed = !!neg && !!pos && neg.x > pos.x;
    const cables = pins.map((p, i) => lead(pb.terminalLayout === "two-lead" ? `M ${p.x} ${cy + 24} V ${p.y}` : `M ${cx - 8 + i * 16} ${cy - 19} V ${cy - 32 - i * 6} H ${p.x + (p.x < cx ? 10 : -10)} V ${p.y} H ${p.x}`,
      p.pin.role === "gnd" ? "#475569" : "#EF4444")).join("");
    return `<g data-physical-package="lipo-pouch" data-polarity-angle="${reversed ? 180 : 0}">${cables}` +
      `<rect x="${cx - 35}" y="${cy - 22}" width="70" height="50" rx="4" fill="url(#jb-metal-v)" stroke="#64748B" />` +
      `<path d="M ${cx - 31} ${cy - 18} H ${cx + 31} V ${cy + 24} H ${cx - 31} Z" fill="none" stroke="#F8FAFC" stroke-width="2" />` +
      `<rect x="${cx - 34}" y="${cy + 19}" width="68" height="9" rx="2" fill="#E9B349" opacity="0.8" />` +
      `<rect x="${cx - 25}" y="${cy - 7}" width="50" height="23" rx="1" fill="#F8FAFC" />` +
      `<text x="${cx}" y="${cy + 3}" text-anchor="middle" fill="#334155" font-size="8" font-weight="700">LiPo 3.7V</text>` +
      `<text x="${cx}" y="${cy + 12}" text-anchor="middle" fill="#64748B" font-size="6.5">RECHARGEABLE</text></g>${caption}`;
  }
  return null;
}
