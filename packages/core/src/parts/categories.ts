import type { PartCategory } from "./types.js";
import { getComponentDefinition } from "./registry.js";
import { PART_ICONS } from "./iconCatalog.js";
import type { PartIcon } from "./types.js";
export interface PartCategoryMeta {
    id: PartCategory;
    label: string;
    description: string;
    icon: PartIcon;
}
export const PART_CATEGORIES: ReadonlyArray<PartCategoryMeta> = [
    { id: "mcu", icon: PART_ICONS.mcu, label: "MCUs", description: "Microcontrollers, SoCs & dev boards (ESP32, Arduino, Pico, STM32)" },
    { id: "sensor", icon: PART_ICONS.sensor, label: "Sensors", description: "Environmental, motion, distance & input sensors" },
    { id: "display", icon: PART_ICONS.display, label: "Displays", description: "OLED, TFT, LCD, e-Paper & LED matrix displays" },
    { id: "actuator", icon: PART_ICONS.actuator, label: "Actuators", description: "Motor drivers, relays, servos, motors, buzzers & solenoids" },
    { id: "module", icon: PART_ICONS.module, label: "Modules", description: "Comms (LoRa/CAN/RS485), storage (SD), RTC, level shifters & helper breakouts" },
    { id: "passive", icon: PART_ICONS.resistor, label: "Passives", description: "Resistors, capacitors, inductors, potentiometers, buttons & switches" },
    { id: "active", icon: PART_ICONS.transistor, label: "Active", description: "LEDs, diodes, transistors, MOSFETs & optocouplers" },
    { id: "ic", icon: PART_ICONS.mcu, label: "ICs", description: "Integrated circuits, timers, amplifiers, logic & drivers" },
    { id: "power", icon: PART_ICONS.psu, label: "Power", description: "Batteries, solar/MPPT chargers, bench PSUs, regulators & power rails" },
    { id: "connector", icon: PART_ICONS.connector, label: "Connectors", description: "Headers, DC barrel jacks, breadboards & screw terminals" },
];
const PART_CATEGORY_BY_ID = new Map<PartCategory, PartCategoryMeta>(PART_CATEGORIES.map((c) => [c.id, c]));
export function getPartCategoryLabel(category: PartCategory): string {
    return PART_CATEGORY_BY_ID.get(category)?.label ?? category;
}
/**
 * Resolves a canonical PartCategory from an explicit category (including legacy "board")
 * or infers it automatically from a board's `kind`.
 */
export function resolvePartCategory(category: PartCategory | "board" | undefined, kind?: string): PartCategory {
    if (category && category !== "board" && PART_CATEGORY_BY_ID.has(category)) {
        return category;
    }
    const defined = kind ? getComponentDefinition(kind)?.category : undefined;
    if (defined)
        return defined;
    switch ((kind ?? "").toLowerCase()) {
        case "mcu":
            return "mcu";
        case "sensor":
            return "sensor";
        case "display":
            return "display";
        case "actuator":
        case "motor":
        case "servo":
        case "buzzer":
            return "actuator";
        case "resistor":
        case "capacitor":
        case "potentiometer":
        case "button":
        case "switch":
            return "passive";
        case "led":
        case "diode":
        case "transistor":
        case "mosfet":
            return "active";
        case "battery":
        case "psu":
        case "regulator":
        case "rail":
            return "power";
        case "connector":
            return "connector";
        default:
            return "module";
    }
}
