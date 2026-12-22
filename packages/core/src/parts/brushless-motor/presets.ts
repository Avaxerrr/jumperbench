import type { ComponentTemplate } from "../types.js";

const xing = "https://shop.iflight.com/xing2-2207-4s-6s-fpv-motor-unibell-pro1464";
const eco = "https://shop.emaxmodel.com/products/emax-eco-ii-series-2207-3-6s-1700kv-1900kv-2400kv-brushless-motor-for-rc-drone-fpv-racing";
const whoop = "https://betafpv.com/products/1103-brushless-motors";
const micro = "https://betafpv.com/collections/globo_basis_collection/products/0802se-22000kv-brushless-motors";

// The KV winding, published operating conditions and mechanical envelope belong
// to the same product revision. Do not infer current from the KV or stator code.
type Winding = {
  kv: number;
  supply: string;
  peakA?: number;
  resistanceMohm?: number;
  idleAt10V?: number;
};
type Series = {
  manufacturer: string;
  model: string;
  size: string;
  source: string;
  diameterMm: number;
  heightMm: number;
  shaftMm: number;
  mount: string;
  estimatedDiameter?: boolean;
  variants: Winding[];
};

export const series: Series[] = [
  {
    manufacturer: "iFlight", model: "XING2", size: "2207", source: xing,
    diameterMm: 29.08, heightMm: 32.6, shaftMm: 5, mount: "16 × 16 mm, Ø3 mm",
    variants: [
      { kv: 1855, supply: "24 V", resistanceMohm: 50, peakA: 35.08 },
      { kv: 2755, supply: "16 V", resistanceMohm: 41.5, peakA: 40.35 },
    ],
  },
  {
    manufacturer: "EMAX", model: "ECO II", size: "2207", source: eco,
    diameterMm: 27.5, heightMm: 33.2, shaftMm: 5, mount: "16 × 16 mm",
    variants: [
      { kv: 1700, supply: "3–6S", resistanceMohm: 72, idleAt10V: 1.2, peakA: 38 },
      { kv: 1900, supply: "3–6S", resistanceMohm: 59, idleAt10V: 1.4, peakA: 45 },
      { kv: 2400, supply: "3–4S", resistanceMohm: 41, idleAt10V: 2.2, peakA: 43 },
    ],
  },
  {
    manufacturer: "BETAFPV", model: "1103", size: "1103", source: whoop,
    diameterMm: 14, estimatedDiameter: true, heightMm: 14, shaftMm: 1.5, mount: "M1.6 on Ø8.5 mm circle",
    variants: [
      { kv: 8000, supply: "3S recommended" },
      { kv: 11000, supply: "2S recommended, exclude 3S" },
      { kv: 15000, supply: "1S recommended" },
    ],
  },
  {
    manufacturer: "BETAFPV", model: "0802SE (2022)", size: "0802", source: micro,
    diameterMm: 10.5, heightMm: 13.8, shaftMm: 1, mount: "M1.4, spacing unknown",
    variants: [{ kv: 19500, supply: "1S" }],
  },
];

export const motorScope = "Three-phase wiring reference. ESC input current, speed, thrust and heating require operating data.";
const search = ["brushless motor", "bldc", "drone", "fpv", "quadcopter", "outrunner", "robotics"];
export const presets: ComponentTemplate[] = [{
  templateId: "motor-brushless", category: "actuator", label: "Brushless motor (configurable)",
  shortDesc: "Generic BLDC · edit stator size, KV and dimensions",
  searchTerms: [...search, "2207", "1900KV"],
  spec: { kind: "brushless-motor", name: "BLDC", value: "2207 · 1900KV" },
}];

for (const s of series) {
  const model = s.model.startsWith(s.size) ? s.model : s.model + " " + s.size;
  const slug = model.toLowerCase().replace(/[()]/g, "").replaceAll(" ", "-");
  for (const v of s.variants) {
    const kv = v.kv + "KV";
    const ratings = [
      v.supply,
      v.peakA && v.peakA + " A peak",
      v.resistanceMohm && v.resistanceMohm + " mΩ",
      v.idleAt10V && v.idleAt10V + " A idle at 10 V",
      s.estimatedDiameter && "Diameter estimated",
    ].filter(Boolean).join(" · ");
    presets.push({
      templateId: s.manufacturer.toLowerCase() + "/" + slug + "-" + kv.toLowerCase(),
      manufacturer: s.manufacturer, datasheetUrl: s.source,
      category: "actuator", label: s.manufacturer + " " + model + " " + kv,
      shortDesc: "BLDC · " + v.supply + " · " + (s.estimatedDiameter ? "estimated diameter" : s.mount),
      searchTerms: [...search, s.size, kv],
      spec: {
        kind: "brushless-motor", name: model, value: kv,
        props: { size: s.size, catalogSize: s.size, kv: v.kv, diameterMm: s.diameterMm, heightMm: s.heightMm,
          shaftMm: s.shaftMm, mounting: s.mount, supply: v.supply,
          ...(v.peakA ? { peakA: v.peakA } : {}) },
        powerProfile: {
          version: 1, kind: "reference", label: s.manufacturer + " " + model + " " + kv,
          reason: motorScope,
          evidence: { basis: "documented", source: s.source,
            conditions: "Stock " + kv + " only · " + ratings + ". Verify all ratings after customization." },
        },
      },
    });
  }
}
