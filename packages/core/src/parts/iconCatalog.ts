import type { PartIcon } from "./types.js";

/** Approved 24px outline glyphs, shared by component definitions and all UI surfaces. */
export const PART_ICON_IDS = ["mcu", "sensor", "display", "module", "rail", "connector", "battery", "psu", "regulator", "resistor", "potentiometer", "capacitor", "diode", "led", "transistor", "mosfet", "button", "switch", "buzzer", "motor", "servo", "actuator", "transistor-pnp"] as const;
export type PartIconId = typeof PART_ICON_IDS[number];
export const PART_ICONS: Readonly<Record<PartIconId, PartIcon>> = {
  "mcu": {
    "paths": [
      "M6 4h12q2 0 2 2v12q0 2 -2 2h-12q-2 0 -2 -2v-12q0 -2 2 -2z",
      "M10 9h4q1 0 1 1v4q0 1 -1 1h-4q-1 0 -1 -1v-4q0 -1 1 -1z",
      "M15 2v2",
      "M15 20v2",
      "M2 15h2",
      "M2 9h2",
      "M20 15h2",
      "M20 9h2",
      "M9 2v2",
      "M9 20v2"
    ]
  },
  "sensor": {
    "paths": [
      "M14 12a2 2 0 1 0 -4 0a2 2 0 1 0 4 0",
      "M7.8 7.8a6 6 0 0 0 0 8.4m8.4-8.4a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"
    ]
  },
  "display": {
    "paths": [
      "M5 3h14q2 0 2 2v10q0 2 -2 2h-14q-2 0 -2 -2v-10q0 -2 2 -2z",
      "M8 21h8m-4-4v4M7 7h10"
    ]
  },
  "module": {
    "paths": [
      "M5 3h14q2 0 2 2v14q0 2 -2 2h-14q-2 0 -2 -2v-14q0 -2 2 -2z",
      "M9 8h6q1 0 1 1v6q0 1 -1 1h-6q-1 0 -1 -1v-6q0 -1 1 -1z",
      "M6 6h.01M18 6h.01M6 18h.01M18 18h.01"
    ]
  },
  "rail": {
    "paths": [
      "M3 7h18M6 7v9m6-9v9m6-9v9",
      "M8 18a2 2 0 1 0 -4 0a2 2 0 1 0 4 0",
      "M14 18a2 2 0 1 0 -4 0a2 2 0 1 0 4 0",
      "M20 18a2 2 0 1 0 -4 0a2 2 0 1 0 4 0"
    ]
  },
  "connector": {
    "paths": [
      "M7 4h10q2 0 2 2v12q0 2 -2 2h-10q-2 0 -2 -2v-12q0 -2 2 -2z",
      "M9 8h.01M15 8h.01M9 12h.01M15 12h.01M9 16h.01M15 16h.01M8 2v2m8-2v2M8 20v2m8-2v2"
    ]
  },
  "battery": {
    "paths": [
      "M4 7h12q2 0 2 2v6q0 2 -2 2h-12q-2 0 -2 -2v-6q0 -2 2 -2z",
      "M22 10v4",
      "M6 12h4",
      "M14 12h2",
      "M15 11v2"
    ]
  },
  "psu": {
    "paths": [
      "M6 3h12q2 0 2 2v13q0 2 -2 2h-12q-2 0 -2 -2v-13q0 -2 2 -2z",
      "M7 8h4m-2-2v4m5-2h3M8 20v2m8-2v2",
      "M9 15a1 1 0 1 0 -2 0a1 1 0 1 0 2 0",
      "M17 15a1 1 0 1 0 -2 0a1 1 0 1 0 2 0"
    ]
  },
  "regulator": {
    "paths": [
      "M8 4h8q1 0 1 1v10q0 1 -1 1h-8q-1 0 -1 -1v-10q0 -1 1 -1z",
      "M2 8h5m10 0h5m-10 8v3m-4 0h8m-6 3h4"
    ]
  },
  "resistor": {
    "paths": [
      "M2 12h3l1.5-4 3 8 3-8 3 8 1.5-4H22"
    ]
  },
  "potentiometer": {
    "paths": [
      "M2 17h3l1.5-4 3 8 3-8 3 8 1.5-4H22M12.5 2v11m-2.5-3.5 2.5 3.5 2.5-3.5"
    ]
  },
  "capacitor": {
    "paths": [
      "M2 12h7",
      "M9 5v14",
      "M15 5v14",
      "M15 12h7"
    ]
  },
  "diode": {
    "paths": [
      "M2 12h6",
      "M8 6 16 12 8 18 8 6Z",
      "M16 6v12",
      "M16 12h6"
    ]
  },
  "led": {
    "paths": [
      "M2 16h5m0-5 7 5-7 5zM14 11v10m0-5h8M12 8l4-4m-3 0h3v3M17 10l4-4m-3 0h3v3"
    ]
  },
  "transistor": {
    "paths": [
      "M2 12h6m0-6v12m0-8 9-6V2m-9 12 9 6v2",
      "m12.1 18.7 3.4.3-1.6-3"
    ]
  },
  "mosfet": {
    "paths": [
      "M2 12h5m0-6v12m4-12v12m0-10h7V2m-7 14h7v6"
    ]
  },
  "button": {
    "paths": [
      "M2 16h4m12 0h4M6 12h12m-6 0V7m-4 0h8",
      "M8 16a1 1 0 1 0 -2 0a1 1 0 1 0 2 0",
      "M18 16a1 1 0 1 0 -2 0a1 1 0 1 0 2 0"
    ]
  },
  "switch": {
    "paths": [
      "M8 15a2 2 0 1 0 -4 0a2 2 0 1 0 4 0",
      "M20 15a2 2 0 1 0 -4 0a2 2 0 1 0 4 0",
      "M2 15h2",
      "M20 15h2",
      "M7.5 13.5 16 8"
    ]
  },
  "buzzer": {
    "paths": [
      "M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"
    ]
  },
  "motor": {
    "paths": [
      "M20 12a8 8 0 1 0 -16 0a8 8 0 1 0 16 0",
      "M1 12h3m16 0h3M8 16V8l4 5 4-5v8"
    ]
  },
  "servo": {
    "paths": [
      "M6 10h12q2 0 2 2v7q0 2 -2 2h-12q-2 0 -2 -2v-7q0 -2 2 -2z",
      "M2 16h2m16 0h2M12 10V6M6 3l12 6",
      "M14 6a2 2 0 1 0 -4 0a2 2 0 1 0 4 0"
    ]
  },
  "actuator": {
    "paths": [
      "M4 7h8q1 0 1 1v8q0 1 -1 1h-8q-1 0 -1 -1v-8q0 -1 1 -1z",
      "M13 12h8m-3-3 3 3-3 3M6 4v3m4-3v3M6 17v3m4-3v3"
    ]
  },
  "transistor-pnp": {
    "paths": [
      "M2 12h6m0-6v12m0-8 9-6V2m-9 12 9 6v2",
      "m13.7 19.5-2.7-3.5 4.3 1.2"
    ]
  }
};
export const PART_ICON_OPTIONS = [
  {
    "value": "mcu",
    "label": "MCU / dev board"
  },
  {
    "value": "sensor",
    "label": "Sensor"
  },
  {
    "value": "display",
    "label": "Display"
  },
  {
    "value": "module",
    "label": "General module"
  },
  {
    "value": "rail",
    "label": "Power rail / bus"
  },
  {
    "value": "connector",
    "label": "Connector / header"
  },
  {
    "value": "battery",
    "label": "Battery"
  },
  {
    "value": "psu",
    "label": "Power supply"
  },
  {
    "value": "regulator",
    "label": "Voltage regulator"
  },
  {
    "value": "resistor",
    "label": "Resistor"
  },
  {
    "value": "potentiometer",
    "label": "Potentiometer"
  },
  {
    "value": "capacitor",
    "label": "Capacitor"
  },
  {
    "value": "diode",
    "label": "Diode"
  },
  {
    "value": "led",
    "label": "LED"
  },
  {
    "value": "transistor",
    "label": "Transistor (NPN)"
  },
  {
    "value": "mosfet",
    "label": "MOSFET"
  },
  {
    "value": "button",
    "label": "Push button"
  },
  {
    "value": "switch",
    "label": "Switch"
  },
  {
    "value": "buzzer",
    "label": "Buzzer"
  },
  {
    "value": "motor",
    "label": "DC motor"
  },
  {
    "value": "servo",
    "label": "Servo"
  },
  {
    "value": "actuator",
    "label": "Actuator / solenoid"
  },
  {
    "value": "transistor-pnp",
    "label": "Transistor (PNP)"
  }
];
export function getStandardPartIcon(id: string | undefined): PartIcon | undefined {
  return id && Object.hasOwn(PART_ICONS, id) ? PART_ICONS[id as PartIconId] : undefined;
}
