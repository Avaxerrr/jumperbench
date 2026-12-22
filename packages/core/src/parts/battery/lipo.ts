import type { ComponentTemplate } from "../types.js";

// Retain the original 1S palette ID for existing circuits and Quick Add.
export const lipoPacks: ComponentTemplate[] = [1, 2, 3, 4, 5, 6].map(cells => {
  const volts = cells * 37 / 10 + "V";
  const series = cells + "S";
  return {
    templateId: cells === 1 ? "battery-lipo" : "battery-lipo-" + series.toLowerCase(),
    category: "power",
    label: cells === 1 ? "3.7V LiPo Pouch (1S)" : series + " LiPo pack (" + volts + ")",
    shortDesc: "Nominal DC source · 3.7 V per cell · configure actual pack ratings",
    searchTerms: ["drone", "fpv", "robotics", "lithium polymer", "pouch", "battery pack", series],
    defaultValue: volts,
    spec: {
      name: cells === 1 ? "LiPo Pouch" : series + " LiPo", kind: "battery", voltage: volts, value: volts,
      props: { chemistry: "lipo" },
      pins: {
        left: [{ id: "NEG", label: "-", role: "gnd" }],
        right: [{ id: "POS", label: "+", role: "power_vin", voltage: volts }],
      },
    },
  };
});
