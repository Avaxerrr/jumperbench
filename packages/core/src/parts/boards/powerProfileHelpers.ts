import type { PowerProfileInput } from "../../powerProfiles.js";

/** Migration of existing catalog planning numbers. This deliberately does not
 * promote legacy scenario assumptions into manufacturer-verified board ratings. */
export function estimatedSupplyProfile(config: {
  nominalVoltageV: number; minVoltageV: number; maxVoltageV: number;
  typicalMa: number; peakMa: number; pinId?: string; returnPinId?: string;
  conditions?: string;
}): PowerProfileInput {
  return { version: 1, kind: "load", label: "Configured catalog current scenario", selectedMode: "catalog-scenario",
    evidence: { basis: "estimate", conditions: `Migrated legacy catalog current scenario, not assembly-verified typical/maximum ratings. ${config.conditions ?? ""}`.trim(),
      notes: "The configured typical/peak values and voltage window are editable planning assumptions. Firmware, display content, backlight duty, radio activity and hardware tolerances are not inferred." },
    modes: [{ id: "catalog-scenario", label: "Configured catalog scenario", loads: [{ id: "supply", pinId: config.pinId ?? "VCC", returnPinId: config.returnPinId ?? "GND",
      nominalVoltageV: config.nominalVoltageV, minVoltageV: config.minVoltageV, maxVoltageV: config.maxVoltageV,
      model: { type: "constant-current", typicalMa: config.typicalMa, peakMa: config.peakMa } }] }],
  };
}

/** Separate manufacturer-indicative VCC/V_IO scenarios. Backup draw is deliberately
 * unknown: its active/standby source switching is not an arbitrary extra constant. */
export function indicativeGnssProfile(config: { source: string; trackingMa: number; acquisitionMa: number; ioMa: number; conditions: string }): PowerProfileInput {
  return { version: 1, kind: "load", label: "GNSS indicative current scenarios", selectedMode: "tracking",
    evidence: { basis: "estimate", source: config.source,
      conditions: `${config.conditions} Manufacturer examples are at3.0V and25°C; constant-current use in this3.3V integration window is an approximation. Configured peak equals the selected typical scenario; it is not a startup/worst-case current rating.`,
      notes: "Receiver firmware/RF conditions are not executed. Backup current/source switching and external VCC_RF antenna loads remain unspecified. Maintain the manufacturer's V_IO<=VCC requirement and VIO_SEL setting; independent-port relationships are not inferred from their labels." },
    modes: ([['tracking', 'Continuous tracking', config.trackingMa], ['acquisition', 'Acquisition average', config.acquisitionMa]] as const).map(([id,label,current]) => ({ id, label, loads: [
      { id: "main", pinId: "VCC", returnPinId: "GND_1", nominalVoltageV: 3.3, minVoltageV: 3.2, maxVoltageV: 3.6, model: { type: "constant-current", typicalMa: current, peakMa: current } },
      { id: "io", pinId: "V_IO", returnPinId: "GND_1", nominalVoltageV: 3.3, minVoltageV: 3.2, maxVoltageV: 3.6, model: { type: "constant-current", typicalMa: config.ioMa, peakMa: config.ioMa } },
      { id: "backup", pinId: "V_BCKP", returnPinId: "GND_1", nominalVoltageV: 3.3, minVoltageV: 1.65, maxVoltageV: 3.6, model: { type: "unknown", reason: "Backup draw depends on main-rail/standby state; supply switching is not represented by this selected active-current scenario." } },
    ] })),
  };
}
