import { pin, tag, type BoardDatabaseEntry } from "../../database/types.js";
interface EspHeaderConfig {
  id: string; model: string; revision: string; sku: string; chip: string; memory: string; source: string;
  left: Array<string | number>; right: Array<string | number>; adc: number[]; straps: number[];
  notes: string[]; color?: string;
  tx: number; rx: number;
}
/** Exact two single-row J1/J3 header tables; antenna end at top. */
export function espHeader(c: EspHeaderConfig): BoardDatabaseEntry {
  const header = (values: Array<string | number>, connector: string) => values.map((value, index) => {
    const row = `${connector}.${index + 1}`;
    if (typeof value === "number") return pin(`GPIO${value}`, String(value), { role: value === c.tx ? "uart_tx" : value === c.rx ? "uart_rx" : c.adc.includes(value) ? "analog" : "gpio", row, voltage: "3.3V", aliases: [String(value), `IO${value}`, ...(value === c.tx ? ["TX", "U0TXD"] : value === c.rx ? ["RX", "U0RXD"] : [])],
      note: c.straps.includes(value) ? "Strapping pin sampled during reset; external pulls can change boot or chip configuration." : undefined });
    if (value === "3V3") return pin("3V3", value, { role: "power_3v3", voltage: "3.3V", row });
    if (value === "5V") return pin("5V", value, { role: "power_5v", voltage: "5V", row });
    if (value === "GND") return pin(`GND_${connector}_${index + 1}`, "GND", { role: "gnd", row });
    if (value === "RST") return pin("RST", value, { role: "other", voltage: "3.3V", row, aliases: ["EN", "CHIP_PU"], note: "Chip enable/reset input; not GPIO." });
    return pin(`NC_${connector}_${index + 1}`, value, { role: "other", row, unused: true, note: value.includes("PSRAM") ? "Reserved for integrated PSRAM; unavailable on this exact memory variant." : "No connection on this assembly." });
  });
  const signals = [...c.left, ...c.right].filter((n): n is number => typeof n === "number");
  return {
    id: c.id, manufacturer: "Espressif", model: c.model, revision: c.revision, sku: c.sku, datasheetUrl: c.source, silkscreenModel: c.chip,
    definition: { terminals: { fixed: true }, power: { usb: true }, firmwareExport: false },
    spec: { name: `${c.model} (${c.revision})`, subtitle: `${c.chip} · ${c.memory}`, kind: "mcu", visual: "controller-header", color: c.color, voltage: "3.3V", pins: {
      left: header(c.left, "J1"), right: header(c.right, "J3"), bottom: [
        pin("USB_UART", "USB UART", { role: "usb_power", voltage: "5V", aliases: ["USB", "USB_PWR"], note: "USB-C to USB/UART bridge; nominal 5V power/data cable." }),
        pin("USB_NATIVE", "USB native", { role: "usb_power", voltage: "5V", note: "USB-C native Serial/JTAG, shares its chip GPIO signals. Protocols and host USB power distribution are not simulated." }),
      ],
    } },
    profile: { id: c.id, name: `${c.model} ${c.revision}`, manufacturer: "Espressif", revision: `${c.revision} · ${c.sku}`,
      mcu: c.chip, logicVoltage: "3.3V; not 5V tolerant", inputVoltage: "5V USB or 5V header, or external regulated 3.3V; header/USB supply options are mutually exclusive",
      memory: c.memory, usb: "Two USB-C ports: USB/UART bridge and native USB Serial/JTAG; native software support is runtime-dependent",
      gpioMaxCurrent: "No guaranteed GPIO/rail load budget asserted; use external load drivers", strappingPins: c.straps.map(n => ({ pin: `GPIO${n}`, note: "Sampled at reset; consult chip boot-configuration table before adding external pulls." })),
      notes: [
        "Antenna end up, USB connectors down. Left J1 and right J3 follow the numbered manufacturer tables. Only these 32 header positions and two USB power ports are exposed; current-measurement jumpers are stock and not extra GPIOs.",
        "Simulation uses shared MCU static GPIO and power approximations. No CPU, radio, USB or peripheral protocol is emulated. Current draw and guaranteed rail capacity are unspecified.",
        "Firmware constant export is disabled until all offered language mappings are verified for this exact board/runtime. Physical GPIO numbers remain available as wiring aliases.", ...c.notes,
      ], pins: [
        ...signals.map(n => ({ keys: [`GPIO${n}`, `IO${n}`], tags: [tag(`GPIO${n}`, "io"), ...(c.adc.includes(n) ? [tag("ADC1", "adc")] : [])], maxVoltage: "3.3V", ...(c.straps.includes(n) ? { strapping: true } : {}) })),
        { keys: ["RST", "EN"], tags: [tag("RESET", "system")], gpioOutput: false, maxVoltage: "3.3V" },
        ...[...c.left.map((v, i) => typeof v === "string" && v.startsWith("NC") ? `NC_J1_${i + 1}` : ""), ...c.right.map((v, i) => typeof v === "string" && v.startsWith("NC") ? `NC_J3_${i + 1}` : "")].filter(Boolean).map(id => ({ keys: [id], tags: [tag("NC / reserved", "system")], gpioOutput: false })),
      ],
    },
  };
}
