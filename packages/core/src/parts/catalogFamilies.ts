import type { ComponentTemplate } from "./types.js";

/** A family groups catalog choices, never serialized board identities. First preset is the default. */
interface CatalogFamily {
  id: string;
  label: string;
  presets: string[];
  keys?: string[];
}
const families: CatalogFamily[] = [
  { id: "led", label: "LED", presets: ["led-red", "led-green", "led-blue", "led-yellow", "led-white"],
    keys: ["diameterMm", "forwardVoltageV", "maxCurrentMa"] },
  { id: "resistor", label: "Resistor", presets: ["resistor-220", "resistor-330", "resistor-1k", "resistor-4k7", "resistor-10k", "resistor-100k"],
    keys: ["resistanceOhms", "tolerancePct", "powerWatts"] },
  { id: "capacitor", label: "Capacitor", presets: ["capacitor-100uf", "capacitor-100nf", "capacitor-1uf", "capacitor-10uf", "capacitor-470uf"],
    keys: ["capacitanceUf", "capType", "ratedVoltageV"] },
  { id: "lipo", label: "LiPo battery", presets: ["battery-lipo", ...[2, 3, 4, 5, 6].map(n => "battery-lipo-" + n + "s")],
    keys: ["capacityMah"] },
  { id: "rgb-led", label: "RGB LED", presets: ["rgb-led-4pin-common-cathode", "rgb-led-4pin-common-anode",
    "rgb-led-common-cathode", "rgb-led-common-anode"] },
  { id: "barrel-jack", label: "DC barrel jack", presets: ["barrel-jack-5521", "barrel-jack-5521-switched", "barrel-jack-5525", "barrel-jack-5525-switched"] },
  { id: "terminal-block", label: "Terminal block", presets: [2, 3, 4].map(n => "terminal-block-" + n) },
  { id: "dip-switch", label: "DIP switch", presets: ["dip-switch-4", "dip-switch-8"] },
  { id: "iflight-xing2", label: "iFlight XING2 2207", presets: [1855, 2755].map(kv => "iflight/xing2-2207-" + kv + "kv") },
  { id: "emax-eco-ii", label: "EMAX ECO II 2207", presets: [1700, 1900, 2400].map(kv => "emax/eco-ii-2207-" + kv + "kv") },
  { id: "betafpv-1103", label: "BETAFPV 1103", presets: [8000, 11000, 15000].map(kv => "betafpv/1103-" + kv + "kv") },
  { id: "seven-segment-1", label: "Kingbright 1-digit 7-segment", presets: ["kingbright/sc56-11ewa", "kingbright/sa56-11ewa"] },
  { id: "seven-segment-4", label: "Kingbright 4-digit 7-segment", presets: ["kingbright/cc56-12ewa", "kingbright/ca56-12ewa"] },
  { id: "lm78xx", label: "LM78xx regulator", presets: ["ti/lm7805-to220", "ti/lm7812-to220"] },
];
const byId = new Map(families.flatMap(f => f.presets.map(id => [id, f] as const)));
export function catalogFamilyOf(templateId: string) { return byId.get(templateId); }

export function getCatalogVariantLabel(t: ComponentTemplate): string {
  const family = byId.get(t.templateId);
  const { props, value } = t.spec;
  if (!family) return t.label;
  switch (family.id) {
    case "lipo": return (family.presets.indexOf(t.templateId) + 1) + "S · " + value;
    case "rgb-led": return (t.spec.kind === "rgb-led-4pin" ? "4 legs" : "Side pins") + " · common " + props?.common;
    case "barrel-jack": return value + (t.templateId.endsWith("-switched") ? " · switched" : " · standard");
    case "seven-segment-1":
    case "seven-segment-4": return t.spec.name + " · common " + props?.common;
    default: return value ?? t.label;
  }
}

export function getCatalogVariantDetails(t: ComponentTemplate): string {
  const p = t.spec.props;
  const family = byId.get(t.templateId);
  if (family?.id === "led") return "Two leads · use a series resistor. Adjust forward voltage to match the part.";
  if (family?.id === "capacitor") return "Electrolytic is polarized. Ceramic and film are non-polar.";
  if (!p?.kv || !t.manufacturer) return t.shortDesc;
  return [t.shortDesc, p.peakA && p.peakA + " A peak",
    "Ø" + p.diameterMm + " × " + p.heightMm + " mm", p.shaftMm + " mm shaft",
    !t.shortDesc.includes(String(p.mounting)) && p.mounting].filter(Boolean).join(" · ");
}
