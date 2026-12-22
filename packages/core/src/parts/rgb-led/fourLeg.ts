import type { ComponentDefinition } from "../types.js";
import { renderDiscreteArtwork } from "../discreteArtwork.js";
import { definition as rgb } from "./definition.js";

// Keep the original side-connected RGB presets usable in saved diagrams.
export const fourLeg: ComponentDefinition = {
  ...rgb, kind: "rgb-led-4pin", label: "Four-leg RGB LED", frameless: true,
  modelSource: "rgb-led/fourLeg.ts",
  defaultPins: { bottom: ["R", "COM", "G", "B"].map(id => ({ id, label: id, role: "other" as const })) },
  pinPitch: 30, measure: () => ({ width: 138, height: 108 }),
  templates: ["cathode", "anode"].map(common => ({
    templateId: `rgb-led-4pin-common-${common}`, category: "active",
    label: `RGB LED (4 legs, common ${common})`,
    searchTerms: ["4-pin 4 pin four leg 4-leg 4pin 5mm tricolor through hole"],
    shortDesc: "R · COM · G · B · check the lead order on your LED",
    spec: { kind: "rgb-led-4pin", name: "RGB LED", props: { common } },
  })),
  guide: { ...rgb.guide!, kind: "rgb-led-4pin", title: "Four-leg RGB LED",
    tips: ["This drawing assumes R, COM, G, B. Match the labels to the package drawing. Use a separate resistor for each channel.", ...rgb.guide!.tips] },
  renderGlyph: (pb, theme) => renderDiscreteArtwork(pb, theme, ({ rect, pins, cx, leadInner, leadOuter }) => {
    const y = rect.y + 42;
    const legs = pins.map((p, i) => {
      const x = cx + (i - 1.5) * 9;
      const d = `M ${x} ${y} v14 L ${p.x} ${y+32} V ${p.y}`;
      return `<path d="${d}" stroke="${leadOuter}" stroke-width="3.5"/><path d="${d}" stroke="${leadInner}" stroke-width="1.6"/>`;
    }).join("");
    return `<g data-physical-package="rgb-4pin" fill="none">${legs}
      <g transform="translate(${cx} ${y})">
        <path d="M-20 0v-14a20 20 0 0 1 40 0V0Z" fill="#dde8ff" stroke="#687593" stroke-width="1.5"/>
        <path d="M-14 -4v-11a14 14 0 0 1 7 -12" stroke="white" stroke-width="4" stroke-linecap="round"/>
        <circle cx="-10" cy="-10" r="4" fill="#ee4259"/><circle cy="-10" r="4" fill="#22b879"/><circle cx="10" cy="-10" r="4" fill="#3672ee"/>
        <rect x="-23" y="-2" width="46" height="7" rx="3" fill="#c3d2eb" stroke="#687593"/>
      </g></g>`;
  }, { labelAbove: true, drawLeads: false }),
};
