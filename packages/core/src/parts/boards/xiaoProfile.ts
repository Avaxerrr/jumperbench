import { pin, tag, type BoardDatabaseEntry } from "../../database/types.js";
import type { PinRole } from "../../schema.js";

interface XiaoHeaderProfile {
  id: string; model: string; chip: string; source: string; color?: string; pads: string[];
  analog: number[]; notes: string[]; firmware?: "rp2040" | "esp32";
  straps?: Record<number, string>;
}
/** The fourteen edge pads, USB up. Underside pads are explicitly out of scope. */
export function xiaoHeader(c: XiaoHeaderProfile): BoardDatabaseEntry {
  const roles: PinRole[] = ["gpio", "gpio", "gpio", "gpio", "i2c_sda", "i2c_scl", "uart_tx", "uart_rx", "spi_sck", "spi_miso", "spi_mosi"];
  const bus = ["", "", "", "", "SDA", "SCL", "TX", "RX", "SCK", "MISO", "MOSI"];
  const signals = c.pads.map((pad, n) => pin(`D${n}`, `D${n}`, {
    role: n < 4 && c.analog.includes(n) ? "analog" : roles[n], voltage: "3.3V",
    aliases: [pad, ...(c.analog.includes(n) ? [`A${n}`] : []), ...(bus[n] ? [bus[n]!] : [])], note: c.straps?.[n],
  }));
  return {
    id: c.id, manufacturer: "Seeed Studio", model: c.model, revision: "Standard board · fourteen edge pads only",
    datasheetUrl: c.source, silkscreenModel: c.chip,
    ...(c.firmware ? { firmware: { family: c.firmware, pins: Object.fromEntries(c.pads.map((pad, n) => [`D${n}`, {
      arduino: pad.replace(/^GPIO/, ""), micropython: pad.replace(/^GPIO/, ""), circuitpython: `board.D${n}`,
    }])) } } : {}),
    definition: { terminals: { fixed: true }, power: { usb: true }, ...(!c.firmware ? { firmwareExport: false } : {}) },
    spec: { name: `Seeed ${c.model}`, subtitle: `${c.chip} · edge-header profile`, kind: "mcu", visual: "xiao-overview", color: c.color, voltage: "3.3V",
      pins: { left: signals.slice(0, 7), right: [
        pin("5V", "5V", { role: "power_5v", voltage: "5V", aliases: ["VBUS"], note: "USB VBUS rail. External supply use requires the exact board's isolation/backfeed arrangement." }),
        pin("GND", "GND", { role: "gnd" }), pin("3V3", "3V3", { role: "power_3v3", voltage: "3.3V" }),
        ...signals.slice(7).reverse(),
      ], top: [pin("USB", "USB-C", { role: "usb_power", voltage: "5V", aliases: ["USB_PORT", "USB_PWR"] })] },
    },
    profile: { id: c.id, name: c.model, manufacturer: "Seeed Studio", revision: "Standard board, edge-header scope", mcu: c.chip,
      logicVoltage: "3.3V; no 5V signal tolerance asserted", inputVoltage: "USB-C nominal 5V; consult board-specific external supply instructions",
      memory: "Consult the exact board specification; no combined family memory claim", usb: "USB-C; USB protocols are not simulated",
      gpioMaxCurrent: "No guaranteed GPIO or rail load budget asserted; use external drivers for loads", strappingPins: Object.entries(c.straps ?? {}).map(([n, note]) => ({ pin: `D${n} (${c.pads[Number(n)]})`, note })),
      notes: [
        "Component side, USB up: left D0 through D6; right 5V, GND, 3V3, D10, D9, D8, D7. This profile exposes fourteen edge pads and USB only. Bottom/test/battery/debug pads are outside this header profile.",
        "Standard model only, not a Sense or Plus assembly. D labels and chip pad aliases are distinct. Bus labels describe alternate functions, not simultaneous protocol emulation.",
        "Simulation provides the shared MCU static GPIO/power approximation; it does not execute firmware, emulate radio, charge batteries, or perform ADC conversion. Current draw/output limits remain unspecified.",
        ...(!c.firmware ? ["Firmware constant export is disabled until each offered language's board mapping is verified. Chip pad names remain wiring references."] : ["Firmware constants use chip GPIO numbers for Arduino/MicroPython and board.Dn for CircuitPython. Install an appropriate board runtime; exported constants do not execute firmware."]),
        ...c.notes,
      ],
      pins: [...c.pads.map((pad, n) => ({ keys: [`D${n}`, pad], tags: [tag(`D${n}`, "io"), tag(pad, "io"), ...(c.analog.includes(n) ? [tag(`A${n}`, "adc")] : [])], maxVoltage: "3.3V", ...(c.straps?.[n] ? { strapping: true, note: c.straps[n] } : {}) })),
        { keys: ["USB"], tags: [tag("USB 5V", "power")], gpioOutput: false, maxVoltage: "5V" }],
    },
  };
}
