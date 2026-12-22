import { pin, tag, type BoardDatabaseEntry } from "../../database/types.js";
import type { PinCapabilityCategory } from "../../boardProfiles.js";
import type { PinRole } from "../../schema.js";
import type { MechanicalPreset, PartConnections } from "../types.js";

export const speedyManual = "https://store-fhxxhuiq8q.mybigcommerce.com/product_images/img_SpeedyBee_F405_V4_Stack/SpeedyBee_F405_V4_Stack_Manual_EN.pdf";
export const blitzStack = "https://shop.iflight.com/BLITZ-F7-Stack-E55S-4-IN-1-ESC-Pro2148";
export const flightTerms = ["drone", "FPV", "quadcopter", "multirotor", "UAV"];

export type Contact = ReturnType<typeof pin>;
export const signal = (id: string, role: PinRole, note: string, label = id) => pin(id, label, { role, note });
export const ground = (id = "GND") => signal(id, "gnd", "Common return", "GND");
export const battery = (id = "BAT", label = "BAT") => signal(id, "power_vin", "Battery positive, unregulated", label);
export const currentSense = signal("CUR", "analog", "Analog current sense between ESC and FC");
export const motorOut = (n: number) => signal("M" + n, "pwm", "Motor " + n + " command to ESC");
export const uart = (n: number) => [
  signal("R" + n, "uart_rx", "UART " + n + " receive"),
  signal("T" + n, "uart_tx", "UART " + n + " transmit"),
];
export const compass = [signal("SDA", "i2c_sda", "I²C data"), signal("SCL", "i2c_scl", "I²C clock")];
export const stackRails = [
  pin("5V", "5V", { role: "power_5v", note: "5 V output rail" }),
  pin("9V", "9V", { role: "power_vcc", voltage: "9V", note: "9 V output rail" }),
  pin("3V3", "3V3", { role: "power_3v3", note: "3.3 V output rail" }),
];

function category(role?: PinRole): PinCapabilityCategory {
  if (role?.startsWith("power_")) return "power";
  if (role?.startsWith("uart_")) return "uart";
  if (role?.startsWith("i2c_")) return "i2c";
  if (role === "analog") return "adc";
  if (role === "pwm" || role === "gnd") return role;
  return "system";
}

interface StackBoard {
  id: string;
  manufacturer: string;
  model: string;
  revision: string;
  badge: string;
  chip: string;
  kind: "esc" | "flight-controller";
  color: string;
  source: string;
  sources?: string[];
  search: string[];
  input: string;
  summary: string;
  ratings: string;
  notes: string[];
  mechanical: MechanicalPreset;
  pins: Partial<Record<"left" | "right" | "top" | "bottom", Contact[]>>;
  bonds?: PartConnections;
}

/** Keep the logical overview separate from the connector order in the source drawing. */
export function stackBoard(c: StackBoard): BoardDatabaseEntry {
  const fc = c.kind === "flight-controller";
  const contacts = Object.values(c.pins).flat();
  const detail = fc
    ? "Only documented pin identities and duplicate supply contacts are represented. BEC limits do not predict draw. No regulator, GPIO or firmware simulation."
    : "Battery distribution and independent phase pads only. No switching, current sensor output, commutation or motor current prediction.";
  return {
    id: c.id, manufacturer: c.manufacturer, model: c.model, revision: c.revision,
    datasheetUrl: c.source, silkscreenModel: c.badge, searchTerms: [...flightTerms, ...c.search],
    powerSupport: { scope: "reference", detail, sources: c.sources },
    definition: {
      controller: fc, firmwareExport: false, controls: { gpio: false, usbPower: false },
      mechanical: c.mechanical,
      bonds: board => {
        const ids = new Set(board.pins.map(p => p.id));
        return (c.bonds ?? []).filter(([a, b]) => ids.has(a) && ids.has(b));
      },
      guide: {
        kind: c.kind, title: c.model, designator: fc ? "FC" : "ESC", category: "active",
        summary: c.summary, howItWorks: detail,
        pinGuide: [{ pin: "Stack", cue: c.notes[0]! }],
        tips: [c.ratings, ...c.notes.slice(1)], properties: [],
      },
    },
    spec: {
      name: c.model, subtitle: c.summary, kind: c.kind,
      visual: fc ? "controller-header" : "module-overview", color: c.color, pins: c.pins,
      powerProfile: { version: 1, kind: "reference", reason: detail,
        evidence: { basis: "documented", source: c.source, conditions: "Connector and pad reference only. Operating current unknown." } },
    },
    profile: {
      id: c.id, name: c.model, manufacturer: c.manufacturer, revision: c.revision,
      mcu: c.chip, inputVoltage: c.input, gpioMaxCurrent: fc ? "Unverified for individual I/O pins." : "No GPIO outputs modeled.",
      logicVoltage: "Check signal levels per connection. Output rail labels do not establish I/O tolerance.",
      usb: fc ? "USB connector outside the modeled stack interface" : "No USB interface modeled",
      memory: "Firmware and memory outside the wiring model", strappingPins: [],
      notes: [c.ratings, ...c.notes, detail, "Grouped wiring overview. Repeated peripheral pads are consolidated. Check connector orientation and revision against the linked manual."],
      pins: contacts.map(p => ({
        keys: [p.id], tags: [tag(p.label ?? p.id, category(p.role))], gpioOutput: false,
        ...(p.note ? { note: p.note } : {}),
      })),
    },
  };
}
