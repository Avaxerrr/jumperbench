import { getPsuChannel } from "../powerSupply.js";
import { registerBoardSilhouette, boardConnector as connector } from "./registry.js";

export function registerPowerSupplySilhouette(): void {
  registerBoardSilhouette({
    id: "bench-psu",
    connectors: pb => {
      const { x, y, width: w, height: h } = pb.rect;
      const cx = x + w / 2;
      return pb.pins.filter((p) => ["USB", "DC_OUT", "V5", "GND"].includes(p.pin.id)).map((p) => ({
        ...connector(p.pin.id, p.x, p.y, p.pin.id === "USB" ? 32 : p.pin.id === "DC_OUT" ? 26 : 20, p.pin.id === "USB" ? 18 : 20,
          p.pin.id === "USB" ? "usb-a" : p.pin.id === "DC_OUT" ? "barrel" : "binding-post"), side: "right" as const,
      }));
    }, label: "Bench Power Supply", priority: 40,
    proportions: { width: 310, minHeight: 290, pinPitch: 54 },
    match: (board) => board.kind === "psu" && board.props?.benchPsu === true,
    style: () => ({ darkSurface: true, headerText: "#F8FAFC", badgeBg: "#334155", badgeText: "#F8FAFC", pinLabelColor: "#F8FAFC" }),
    render(pb) {
      const { x, y, width: w, height: h } = pb.rect;
      const controlsY = pb.pins.find((p) => p.pin.id === "GND")?.y ?? y + h - 45;
      const dial = (cx: number, r: number, label: string) =>
        `<g><circle cx="${cx}" cy="${controlsY}" r="${r + 3}" fill="#0B1220" stroke="#475569" stroke-width="0.8" />` +
        `<circle cx="${cx}" cy="${controlsY}" r="${r}" fill="url(#jb-metal-h)" stroke="#CBD5E1" stroke-width="0.7" />` +
        `<circle cx="${cx}" cy="${controlsY}" r="${r - 3}" fill="#263448" stroke="#64748B" stroke-width="0.7" />` +
        `<path d="M ${cx} ${controlsY - r + 4} V ${controlsY - r + 8}" stroke="#F1F5F9" stroke-width="2" stroke-linecap="round" />` +
        `<text x="${cx}" y="${controlsY + r + 14}" text-anchor="middle" fill="#94A3B8" font-size="7" letter-spacing="1">${label}</text></g>`;
      const vents = Array.from({ length: 5 }, (_, i) =>
        `<rect x="${x + 146}" y="${controlsY - 14 + i * 6}" width="${Math.max(20, w - 190)}" height="2.8" rx="1.4" fill="#080F19" stroke="#475569" stroke-width="0.35" />`,
      ).join("");
      const screws = [x + 11, x + w - 11].flatMap((sx) => [y + pb.headerHeight + 5, y + h - 11].map((sy) =>
        `<circle cx="${sx}" cy="${sy}" r="2.5" fill="url(#jb-metal-h)" stroke="#0F172A" stroke-width="0.7" /><path d="M ${sx - 1.2} ${sy} H ${sx + 1.2}" stroke="#334155" stroke-width="0.8" />`,
      )).join("");
      const rows = pb.pins.map((p) => {
        const c = getPsuChannel(pb.board, p.pin.id);
        if (!c) return "";
        const color = c.enabled ? "#34D399" : "#94A3B8";
        return `<g><rect x="${x + 13}" y="${p.y - 20}" width="${w - 44}" height="40" rx="6" fill="#080E17" stroke="#526074" stroke-width="0.8" />` +
          `<rect x="${x + 16}" y="${p.y - 17}" width="${w - 50}" height="34" rx="4" fill="#081A20" />` +
          `<path d="M ${x + 19} ${p.y - 15} H ${x + w - 39}" stroke="#D1FAE5" stroke-width="0.6" opacity="0.12" />` +
          `<circle cx="${x + 25}" cy="${p.y}" r="3" fill="${color}" />` +
          `<text x="${x + 36}" y="${p.y - 4}" fill="#CBD5E1" font-size="10">${c.id === "usb" ? "USB · 5V fixed" : c.id === "barrel" ? "BARREL · center +" : "DC OUTPUT"}</text>` +
          `<text x="${x + 36}" y="${p.y + 11}" fill="${color}" font-family="ui-monospace, monospace" font-size="13">${c.voltageV.toFixed(1)} V · ${c.maxCurrentA.toFixed(2)} A${c.enabled ? "" : " · OFF"}</text></g>`;
      }).join("");
      return `<rect x="${x + 17}" y="${y + h - 3}" width="34" height="7" rx="2" fill="#090E16" stroke="#475569" stroke-width="0.6" />` +
        `<rect x="${x + w - 51}" y="${y + h - 3}" width="34" height="7" rx="2" fill="#090E16" stroke="#475569" stroke-width="0.6" />` +
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="11" fill="url(#jb-metal-h)" stroke="#94A3B8" stroke-width="1.5" />` +
        `<rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="8" fill="#1C293A" stroke="#080F19" stroke-width="1.2" />` +
        `<rect x="${x + 8}" y="${y + pb.headerHeight}" width="${w - 16}" height="${h - pb.headerHeight - 10}" rx="5" fill="#243244" stroke="#3D4B5E" stroke-width="0.7" />` +
        `<rect x="${x + 5}" y="${y + 5}" width="${w - 10}" height="${pb.headerHeight - 5}" rx="6" fill="#334155" />` +
        `<path d="M ${x + 13} ${y + pb.headerHeight - 1} H ${x + w - 13}" stroke="#64748B" stroke-width="0.7" />` +
        rows + dial(x + 49, 14, "VOLTAGE") + dial(x + 99, 11, "CURRENT") + vents + screws;
    },
  });
}
