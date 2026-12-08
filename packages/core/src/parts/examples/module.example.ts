import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
import type { PartPackage } from "../register.js";
// Fictional teaching module. Replace ratings, references and pinout with verified data.
export const module: BoardDatabaseEntry = {
    id: "example/i2c-sensor", manufacturer: "Example", model: "I2C Sensor", revision: "Example only",
    silkscreenModel: "EXAMPLE", electrical: { typicalMa: 1, peakMa: 2, defaultI2cAddress: "0x40" },
    spec: { name: "Example I2C sensor", kind: "sensor", visual: "breakout", voltage: "3.3V",
        pins: { left: [pin("VCC", "3V3", { role: "power_3v3", voltage: "3.3V" }), pin("GND", "GND", { role: "gnd" }),
                pin("SDA", "SDA", { role: "i2c_sda" }), pin("SCL", "SCL", { role: "i2c_scl" })] } },
    profile: { id: "example/i2c-sensor", name: "Example I2C sensor", mcu: "Example sensor",
        logicVoltage: "3.3V", inputVoltage: "3.3V", memory: "N/A", usb: "None", gpioMaxCurrent: "N/A",
        strappingPins: [], notes: ["Demonstration data; verify the real device before use."],
        pins: [{ keys: ["VCC"], maxVoltage: "3.3V", tags: [tag("3.3V", "power")] },
            { keys: ["GND"], tags: [tag("GND", "gnd")] }, { keys: ["SDA"], tags: [tag("SDA", "i2c")] },
            { keys: ["SCL"], tags: [tag("SCL", "i2c")] }] },
};
// One database entry automatically generates the catalog/search/MCP entry.
export const moduleExample: PartPackage = { boards: [module] };
