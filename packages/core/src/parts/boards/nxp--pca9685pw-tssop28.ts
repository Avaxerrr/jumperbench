import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** NXP Rev. 4, Fig. 2 and Table 3 (TSSOP28 column).
 * https://www.nxp.com/docs/en/data-sheet/PCA9685.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "nxp/pca9685pw-tssop28",
    silkscreenModel: "PCA9685",
    manufacturer: "NXP",
    model: "PCA9685PW (TSSOP-28)",
    sku: "PCA9685PW,118",
    revision: "PW / SOT361-1 · top view",
    datasheetUrl: "https://www.nxp.com/docs/en/data-sheet/PCA9685.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    electrical: { defaultI2cAddress: "0x40", i2cAddrHint: "Assumes all address pins LOW; see profile. Address straps are not evaluated by static checks." },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "PCA9685PW (TSSOP-28) · selected supply scenario",
  "source": "https://www.nxp.com/docs/en/data-sheet/PCA9685.pdf",
  "conditions": "Rev4 Table14: unloaded operating6mA typical/10mA maximum at1MHz; standby2.2µA/15.5µA with static inputs. Baseline supply current only; PWM, LED loading and protocol/register state are not modeled.",
  "port": {
    "id": "supply",
    "pinId": "VDD",
    "returnPinId": "VSS",
    "nominalVoltageV": 3.3,
    "minVoltageV": 2.3,
    "maxVoltageV": 5.5
  },
  "modes": [
    {
      "id": "oscillator-unloaded",
      "label": "oscillator unloaded",
      "typicalMa": 6,
      "peakMa": 10
    },
    {
      "id": "sleep-unloaded",
      "label": "sleep unloaded",
      "typicalMa": 0.0022,
      "peakMa": 0.0155
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "PCA9685PW (TSSOP-28)",
        subtitle: "Sixteen 12-bit PWM LED outputs · Reference only",
        kind: "module",
        voltage: "2.3V-5.5V",
        pins: {
            left: [
            pin("A0", "A0", {"role":"gpio","row":"1","voltage":"2.3V-5.5V"}),
            pin("A1", "A1", {"role":"gpio","row":"2","voltage":"2.3V-5.5V"}),
            pin("A2", "A2", {"role":"gpio","row":"3","voltage":"2.3V-5.5V"}),
            pin("A3", "A3", {"role":"gpio","row":"4","voltage":"2.3V-5.5V"}),
            pin("A4", "A4", {"role":"gpio","row":"5","voltage":"2.3V-5.5V"}),
            pin("LED0", "LED0", {"role":"other","row":"6","voltage":"2.3V-5.5V"}),
            pin("LED1", "LED1", {"role":"other","row":"7","voltage":"2.3V-5.5V"}),
            pin("LED2", "LED2", {"role":"other","row":"8","voltage":"2.3V-5.5V"}),
            pin("LED3", "LED3", {"role":"other","row":"9","voltage":"2.3V-5.5V"}),
            pin("LED4", "LED4", {"role":"other","row":"10","voltage":"2.3V-5.5V"}),
            pin("LED5", "LED5", {"role":"other","row":"11","voltage":"2.3V-5.5V"}),
            pin("LED6", "LED6", {"role":"other","row":"12","voltage":"2.3V-5.5V"}),
            pin("LED7", "LED7", {"role":"other","row":"13","voltage":"2.3V-5.5V"}),
            pin("VSS", "VSS", {"role":"gnd","row":"14"}),
            ],
            right: [
            pin("VDD", "VDD", {"role":"power_vcc","row":"28","voltage":"2.3V-5.5V"}),
            pin("SDA", "SDA", {"role":"i2c_sda","row":"27","voltage":"2.3V-5.5V"}),
            pin("SCL", "SCL", {"role":"i2c_scl","row":"26","voltage":"2.3V-5.5V"}),
            pin("EXTCLK", "EXTCLK", {"role":"gpio","row":"25","voltage":"2.3V-5.5V","note":"Connect to ground when external clock is unused."}),
            pin("A5", "A5", {"role":"gpio","row":"24","voltage":"2.3V-5.5V"}),
            pin("OE", "OE", {"role":"gpio","row":"23","voltage":"2.3V-5.5V","aliases":["nOE"]}),
            pin("LED15", "LED15", {"role":"other","row":"22","voltage":"2.3V-5.5V"}),
            pin("LED14", "LED14", {"role":"other","row":"21","voltage":"2.3V-5.5V"}),
            pin("LED13", "LED13", {"role":"other","row":"20","voltage":"2.3V-5.5V"}),
            pin("LED12", "LED12", {"role":"other","row":"19","voltage":"2.3V-5.5V"}),
            pin("LED11", "LED11", {"role":"other","row":"18","voltage":"2.3V-5.5V"}),
            pin("LED10", "LED10", {"role":"other","row":"17","voltage":"2.3V-5.5V"}),
            pin("LED9", "LED9", {"role":"other","row":"16","voltage":"2.3V-5.5V"}),
            pin("LED8", "LED8", {"role":"other","row":"15","voltage":"2.3V-5.5V"}),
            ],
        },
    },
    profile: {
        id: "nxp/pca9685pw-tssop28",
        name: "PCA9685PW (TSSOP-28)",
        manufacturer: "NXP",
        revision: "PW / SOT361-1 · top view",
        mcu: "PCA9685",
        logicVoltage: "2.3V-5.5V supply; consult supply-relative input thresholds and pull-up requirements",
        inputVoltage: "2.3V-5.5V operating supply; no regulator or level shifter implied",
        memory: "No user-programmable nonvolatile storage model",
        usb: "No USB; bare IC reference",
        gpioMaxCurrent: "No board current estimate; consult per-pin, total-package and thermal limits in the datasheet",
        strappingPins: [],
        notes: ["Exact bare PCA9685PW TSSOP-28, not a servo breakout with a separate V+ rail. LED0–LED15 are outputs only, with one shared PWM frequency.","OE is active-low. Ground EXTCLK when unused. Provide decoupling, I2C pull-ups and external LED current-limiting resistors or load drivers; PWM outputs do not supply servo or motor power.","A0–A5 must be tied HIGH or LOW. Catalog 0x40 assumes all LOW. Static checks do not evaluate address straps or software addresses.","The default enabled All Call address is also 0x70; it can conflict with a TCA9548A at 0x70. Additional/changed software addresses are not covered by the single-address collision check.","Reference only: physical pinout and wiring metadata. No register, protocol, signal-transfer or peripheral execution model; the powered-state indicator does not verify functional operation.","Package pin order is source-based; the schematic overview is illustrative and is not a physical footprint."],
        pins: [
            {"keys":["A0"],"tags":[{"label":"A0","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["A1"],"tags":[{"label":"A1","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["A2"],"tags":[{"label":"A2","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["A3"],"tags":[{"label":"A3","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["A4"],"tags":[{"label":"A4","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["LED0"],"tags":[{"label":"LED0","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED1"],"tags":[{"label":"LED1","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED2"],"tags":[{"label":"LED2","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED3"],"tags":[{"label":"LED3","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED4"],"tags":[{"label":"LED4","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED5"],"tags":[{"label":"LED5","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED6"],"tags":[{"label":"LED6","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED7"],"tags":[{"label":"LED7","category":"pwm"}],"gpioOutput":false},
            {"keys":["VSS"],"tags":[{"label":"VSS","category":"gnd"}],"gpioOutput":false},
            {"keys":["LED8"],"tags":[{"label":"LED8","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED9"],"tags":[{"label":"LED9","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED10"],"tags":[{"label":"LED10","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED11"],"tags":[{"label":"LED11","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED12"],"tags":[{"label":"LED12","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED13"],"tags":[{"label":"LED13","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED14"],"tags":[{"label":"LED14","category":"pwm"}],"gpioOutput":false},
            {"keys":["LED15"],"tags":[{"label":"LED15","category":"pwm"}],"gpioOutput":false},
            {"keys":["OE","nOE"],"tags":[{"label":"OE","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["A5"],"tags":[{"label":"A5","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["EXTCLK"],"tags":[{"label":"EXTCLK","category":"system"}],"gpioOutput":false,"inputOnly":true,"note":"Connect to ground when external clock is unused."},
            {"keys":["SCL"],"tags":[{"label":"SCL","category":"i2c"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["SDA"],"tags":[{"label":"SDA","category":"i2c"}],"gpioOutput":false},
            {"keys":["VDD"],"tags":[{"label":"VDD","category":"power"}],"gpioOutput":false},
        ],
    },
};
