import type { ComponentDefinition } from "../types.js";
import { renderDiscreteArtwork } from "../discreteArtwork.js";

// Vent slots, copper windings and spokes are illustrative. Every terminal
// attaches to the same physical point used by the router and exported SVG.
const windings = Array.from({ length: 12 }, (_, i) =>
  `<g transform="rotate(${30 * i})"><rect x="-5" y="-27" width="10" height="16" rx="3" fill="#b85521" stroke="#713015"/>
  <path d="M-4 -22H4 M-4 -19H4 M-4 -16H4" stroke="#f7a055" stroke-width="1.6"/></g>`).join("");
const spokes = Array.from({ length: 6 }, (_, i) =>
  `<path transform="rotate(${60 * i})" d="M-5 -8 L-10 -28 L-3 -30 L4 -10Z" fill="#334155" stroke="#64748b"/>`).join("");

export const renderMotor: ComponentDefinition["renderGlyph"] = (pb, theme) =>
  renderDiscreteArtwork(pb, theme, ({ cx, cy, pins }) => {
    const cables = pins.map(pin =>
      `<path d="M ${pin.x} ${pin.y} L ${cx} ${cy}" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>`).join("");
    return `<g data-physical-package="brushless-motor">${cables}
      <g transform="translate(${cx} ${cy})">
        <circle r="33" fill="#111827" stroke="#94a3b8" stroke-width="1.4"/>
        ${windings}${spokes}
        <circle r="29" fill="none" stroke="#334155" stroke-width="5"/>
        <circle r="31" fill="none" stroke="#64748b"/>
        <circle r="12" fill="#1e293b" stroke="#64748b" stroke-width="2"/>
        <circle r="7" fill="url(#jb-metal-h)" stroke="#334155"/>
        <circle r="2" fill="#334155"/>
      </g></g>`;
  }, { drawLeads: false });
