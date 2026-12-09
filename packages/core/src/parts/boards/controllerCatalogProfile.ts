import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
import type { NormalizedBoard, PinRole, PinSide } from "../../schema.js";

export interface ControllerHeaderPin {
  id: string; label: string; role: PinRole; row: string; voltage?: string;
  aliases?: string[]; note?: string; unused?: boolean;
  adc?: boolean; gpioOutput?: boolean; inputOnly?: boolean; strapping?: boolean;
}
interface ControllerCatalogConfig {
  id: string; manufacturer: string; model: string; revision: string; sku: string;
  chip: string; memory: string; voltage: string; inputVoltage: string;
  usb: string; source: string; notes: string[];
  visual: string; color?: string;
  inputPins?: string[];
  headers: Partial<Record<PinSide, ControllerHeaderPin[]>>;
  /** Reference mode has only explicit conductive header ties; no GPIO or supplies. */
  referenceOnly?: boolean;
  ties?: Array<readonly [string, string]>;
  bonds?: Array<readonly [string, string]>;
}

/** Data-only manufacturer records share conservative capability policy, not pinouts. */
export function controllerCatalog(c: ControllerCatalogConfig): BoardDatabaseEntry {
  const terminals = Object.values(c.headers).flat();
  const pairs = (board: NormalizedBoard): Array<readonly [string, string]> => {
    const rails = ["gnd", "power_3v3", "power_5v"].flatMap(role => {
      const pins = board.pins.filter(p => p.role === role && !p.unused);
      return pins.slice(1).map(p => [pins[0]!.id, p.id] as const);
    });
    return [...rails, ...(c.ties ?? [])];
  };
  return {
    id: c.id, manufacturer: c.manufacturer, model: c.model, revision: c.revision,
    sku: c.sku, silkscreenModel: c.model, datasheetUrl: c.source,
    definition: {
      controller: true, firmwareExport: false, terminals: { fixed: true },
      ...(c.bonds ? { bonds: () => c.bonds! } : {}),
      controls: { gpio: !c.referenceOnly, usbPower: !c.referenceOnly },
      power: c.referenceOnly ? { usb: false, sources: () => [], connections: pairs } : { usb: true, ...(c.inputPins ? { inputPins: c.inputPins } : {}) },
    },
    ...(c.referenceOnly ? { simulation: {
      connections: pairs, continuity: pairs,
      stamp: ({ board, resistor }) => { for (const [a, b] of pairs(board)) resistor(a, b, 0.01); },
      readout: ({ board }) => ({ boardId: board.id, status: "idle" as const, active: false,
        detail: "Header reference · passive ties only" }),
    } satisfies NonNullable<BoardDatabaseEntry["simulation"]> } : {}),
    spec: {
      name: c.model, subtitle: `${c.revision} · ${c.referenceOnly ? "header reference only" : "static GPIO approximation"}`,
      kind: "mcu", visual: c.visual, color: c.color, voltage: c.voltage,
      pins: Object.fromEntries(Object.entries(c.headers).map(([side, pins]) => [side, pins.map(p => {
        const { adc, gpioOutput, inputOnly, strapping, ...physical } = p;
        return pin(p.id, p.label, physical);
      })])),
    },
    profile: {
      id: c.id, name: c.model, manufacturer: c.manufacturer, revision: c.revision,
      mcu: c.chip, memory: c.memory, inputVoltage: c.inputVoltage, usb: c.usb,
      logicVoltage: `${c.voltage} nominal logic; individual reference and analog pin restrictions take precedence`,
      gpioMaxCurrent: "No whole-board current draw or safe peripheral-rail/IO load budget asserted; consult exact board documentation",
      strappingPins: terminals.filter(p => p.strapping).map(p => ({ pin: p.id, note: p.note ?? "Preserve reset-sampled state." })),
      notes: [
        "Physical terminal identities and connector positions are preserved; the header overview is not a PCB-scale outline. Unlisted internal pads/connectors are reference-only.",
        c.referenceOnly
          ? "This exact assembly is a wiring reference with passive documented rail/signal continuity only. No GPIO output, regulator power generation, CPU, bus protocol or firmware execution is modeled."
          : "The shared MCU model is a steady-state GPIO/power approximation. It does not execute CPU instructions, firmware, peripheral protocols, regulator transients or a physical device.",
        "Firmware constant export is disabled until mappings are verified for each offered language and this exact board/runtime. Catalog presence does not add a hardware adapter, flashing or installed firmware.",
        ...c.notes,
      ],
      pins: terminals.map(p => ({
        keys: [p.id], tags: [tag(p.label, p.role === "gnd" ? "gnd" : p.role.startsWith("power_") || p.role === "usb_power" ? "power" : p.adc ? "adc" : p.role === "other" ? "system" : "io")],
        ...(p.voltage ? { maxVoltage: p.voltage } : {}),
        ...(p.unused || p.role === "other" || p.gpioOutput === false ? { gpioOutput: false } : {}),
        ...(p.inputOnly ? { inputOnly: true } : {}),
        ...(p.strapping ? { strapping: true } : {}),
        ...(p.note ? { note: p.note } : {}),
      })),
    },
  };
}
