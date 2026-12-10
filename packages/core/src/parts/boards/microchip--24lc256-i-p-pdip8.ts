import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Microchip DS20001203Y, 8-pin PDIP pin diagram.
 * https://ww1.microchip.com/downloads/aemDocuments/documents/MPD/ProductDocuments/DataSheets/24AA256-24LC256-24FC256-256K-I2C-Serial-EEPROM-DS20001203.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "microchip/24lc256-i-p-pdip8",
    silkscreenModel: "24LC256",
    manufacturer: "Microchip",
    model: "24LC256-I/P (PDIP-8)",
    sku: "24LC256-I/P",
    revision: "P package · top view, notch up",
    datasheetUrl: "https://ww1.microchip.com/downloads/aemDocuments/documents/MPD/ProductDocuments/DataSheets/24AA256-24LC256-24FC256-256K-I2C-Serial-EEPROM-DS20001203.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    electrical: { defaultI2cAddress: "0x50", i2cAddrHint: "Assumes all address pins LOW; see profile. Address straps are not evaluated by static checks." },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "24LC256-I/P (PDIP-8) · selected supply scenario",
  "source": "https://ww1.microchip.com/downloads/aemDocuments/documents/MPD/ProductDocuments/DataSheets/24AA256-24LC256-24FC256-256K-I2C-Serial-EEPROM-DS20001203.pdf",
  "conditions": "DS20001203Y D8–D10 maximum-only cases at5.5V: read400µA at400kHz, write3mA, I-grade standby1.5µA. At3.6V standby maximum is1µA. These conservative ceiling scenarios do not fabricate typical draw or execute EEPROM transactions.",
  "port": {
    "id": "supply",
    "pinId": "VCC",
    "returnPinId": "VSS",
    "nominalVoltageV": 3.3,
    "minVoltageV": 2.5,
    "maxVoltageV": 5.5
  },
  "modes": [
    {
      "id": "read-upper-bound",
      "label": "Read · 400µA ceiling scenario",
      "typicalMa": 0.4,
      "peakMa": 0.4
    },
    {
      "id": "write-upper-bound",
      "label": "Write · 3mA ceiling scenario",
      "typicalMa": 3,
      "peakMa": 3
    },
    {
      "id": "standby-upper-bound",
      "label": "Standby I-grade · 1.5µA ceiling scenario",
      "typicalMa": 0.0015,
      "peakMa": 0.0015
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "24LC256-I/P (PDIP-8)",
        subtitle: "32KiB I2C EEPROM · Reference only",
        kind: "module",
        voltage: "2.5V-5.5V",
        pins: {
            left: [
            pin("A0", "A0", {"role":"gpio","row":"1","voltage":"2.5V-5.5V"}),
            pin("A1", "A1", {"role":"gpio","row":"2","voltage":"2.5V-5.5V"}),
            pin("A2", "A2", {"role":"gpio","row":"3","voltage":"2.5V-5.5V"}),
            pin("VSS", "VSS", {"role":"gnd","row":"4"}),
            ],
            right: [
            pin("VCC", "VCC", {"role":"power_vcc","row":"8","voltage":"2.5V-5.5V"}),
            pin("WP", "WP", {"role":"gpio","row":"7","voltage":"2.5V-5.5V"}),
            pin("SCL", "SCL", {"role":"i2c_scl","row":"6","voltage":"2.5V-5.5V"}),
            pin("SDA", "SDA", {"role":"i2c_sda","row":"5","voltage":"2.5V-5.5V"}),
            ],
        },
    },
    profile: {
        id: "microchip/24lc256-i-p-pdip8",
        name: "24LC256-I/P (PDIP-8)",
        manufacturer: "Microchip",
        revision: "P package · top view, notch up",
        mcu: "24LC256",
        logicVoltage: "2.5V-5.5V supply; consult supply-relative input thresholds and pull-up requirements",
        inputVoltage: "2.5V-5.5V operating supply; no regulator or level shifter implied",
        memory: "256Kbit = 32KiB EEPROM; 64-byte page",
        usb: "No USB; bare IC reference",
        gpioMaxCurrent: "No board current estimate; consult per-pin, total-package and thermal limits in the datasheet",
        strappingPins: [],
        notes: ["Exact 24LC256-I/P PDIP-8, not the lower-voltage 24AA256 or faster 24FC256. LC supply is 2.5–5.5V and its I2C clock limit is 400kHz.","Capacity is 256Kbit (32KiB), not 256KB. Writes must respect 64-byte page boundaries and internal write-cycle completion; a page write can wrap within the page.","WP HIGH protects the entire array; WP LOW permits writing. Tie address and WP pins to defined levels. Catalog 0x50 assumes A0–A2 LOW; addresses are 0x50–0x57. Static checks do not evaluate address straps.","Provide I2C pull-ups and decoupling. EEPROM reads, writes, ACK polling, endurance and retained data are not simulated.","Reference only: physical pinout and wiring metadata. No register, protocol, signal-transfer or peripheral execution model; the powered-state indicator does not verify functional operation.","Package pin order is source-based; the schematic overview is illustrative and is not a physical footprint."],
        pins: [
            {"keys":["A0"],"tags":[{"label":"A0","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["A1"],"tags":[{"label":"A1","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["A2"],"tags":[{"label":"A2","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["VSS"],"tags":[{"label":"VSS","category":"gnd"}],"gpioOutput":false},
            {"keys":["SDA"],"tags":[{"label":"SDA","category":"i2c"}],"gpioOutput":false},
            {"keys":["SCL"],"tags":[{"label":"SCL","category":"i2c"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["WP"],"tags":[{"label":"WP","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
        ],
    },
};
