import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition } from "../types.js";
import { compass, currentSense, flightTerms, ground, motorOut, signal, uart } from "./stack.js";

const reason = "Generic quad flight controller wiring. No implicit regulator, CPU, radio, control loop or firmware behavior.";
export const definition: ComponentDefinition = {
  kind: "flight-controller", label: "Flight controller", category: "mcu", icon: PART_ICONS.mcu,
  controller: true, firmwareExport: false, controls: { gpio: false, usbPower: false },
  terminals: { fixed: true },
  power: { support: { scope: "reference", detail: reason }, profile: { version: 1, kind: "reference", reason } },
  defaultPins: {
    left: [signal("VIN", "power_vin", "Supply input. Confirm the required voltage and regulator on the actual board."), ground(), ...uart(1), ...uart(2)],
    right: [...[1, 2, 3, 4].map(motorOut), currentSense, ...compass],
  },
  mechanical: { model: "controller", width: 36, depth: 36, height: 8, accuracy: "estimated" },
  templates: [{ templateId: "fc-quad", label: "Quad flight controller (FC)", category: "mcu",
    shortDesc: "Generic · 4 motor signals, 2 UARTs, I²C and current sense",
    searchTerms: [...flightTerms, "Betaflight"],
    spec: { name: "Quad flight controller", kind: "flight-controller", visual: "controller-header", color: "#314656" } }],
  guide: {
    kind: "flight-controller", title: "Quad flight controller", category: "active", designator: "FC",
    summary: "Logical flight controller ports for a quadcopter.", howItWorks: reason,
    pinGuide: [
      { pin: "VIN / GND", cue: "Verify input requirements. Some controllers require a separate regulated supply." },
      { pin: "M1…M4", cue: "Command outputs to ESCs. Motors connect to the ESC phase wires." },
      { pin: "R1/T1, R2/T2", cue: "UART receive and transmit pairs." },
      { pin: "CUR", cue: "Current sense input. Verify the ESC signal level and scaling." },
    ],
    tips: ["These fields describe your board. For verified contact order use a matching manufacturer profile."],
    properties: [
      { key: "processor", label: "Processor", type: "text", defaultValue: "", placeholder: "e.g. STM32F405" },
      { key: "supply", label: "Required supply", type: "text", defaultValue: "", placeholder: "Check board manual" },
      { key: "protocol", label: "ESC command protocol", type: "text", defaultValue: "", placeholder: "e.g. DShot300" },
    ],
  },
};
