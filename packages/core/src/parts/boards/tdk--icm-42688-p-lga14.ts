import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** TDK InvenSense DS-000347 rev 1.6, Tables 3/10/11, Figures 5–7.
 * Exact bare LGA-14 package, with a selected 3.3V VDDIO wiring profile.
 * https://product.tdk.cn/system/files/dam/doc/product/sensor/mortion-inertial/imu/data_sheet/ds-000347-icm-42688-p-v1.6.pdf
 */
const id = "tdk/icm-42688-p-lga14";
const revision = "LGA-14 · DS-000347 rev 1.6 · 3.3V VDDIO profile";
const signal = "3.3V";
const reserved = (number: number) => pin(`RESV_${number}`, "RESV", {
  role: "other", row: String(number),
  note: "Reserved: leave unconnected or connect to GND; never use as a signal or supply.",
});

export const board: BoardDatabaseEntry = {
  id, manufacturer: "TDK InvenSense", model: "ICM-42688-P (LGA-14)",
  sku: "ICM-42688-P", revision, silkscreenModel: "ICM-42688-P",
  datasheetUrl: "https://product.tdk.cn/system/files/dam/doc/product/sensor/mortion-inertial/imu/data_sheet/ds-000347-icm-42688-p-v1.6.pdf",
  definition: {
    terminals: { fixed: true }, controller: false, firmwareExport: false,
    controls: { gpio: false, usbPower: false },
  },
  electrical: {
    hasUsbPower: false,
    defaultI2cAddress: "0x68", altI2cAddress: "0x69",
    i2cAddrHint: "0x68 assumes AP_AD0 is externally tied LOW; HIGH selects 0x69. Tie AP_CS to VDDIO for I2C/I3C. No onboard straps or pull-ups; static checks do not evaluate strap voltages or protocol mode.",
  },
  spec: {
        // Package terminal overview only; no carrier PCB or component placement is implied.
    name: "TDK InvenSense ICM-42688-P (LGA-14)",
    subtitle: "6-axis IMU · bare IC · 3.3V I/O reference",
    kind: "sensor", visual: "ic-package", voltage: "1.71V-3.6V",
    powerProfile: {
      version: 1, kind: "load", label: "ICM-42688-P · per-rail consumption unspecified", selectedMode: "low-noise-6axis",
      evidence: { basis: "documented", source: "https://product.tdk.cn/system/files/dam/doc/product/sensor/mortion-inertial/imu/data_sheet/ds-000347-icm-42688-p-v1.6.pdf",
        conditions: "DS-000347 rev1.6 Table3 characterizes typical overall mode current at VDD=VDDIO=1.8V and25°C:6-axis0.88mA,accel0.28mA,gyro0.73mA,sleep7.5µA. It supplies neither separate VDD/VDDIO allocation nor a peak maximum. No combined figure is arbitrarily charged to one independent rail.",
        notes: "Both rail loads remain explicitly unknown until a per-rail measurement or verified allocation is supplied. Mode selection does not write sensor registers or produce sensor data." },
      modes: [
        { id: "low-noise-6axis", label: "Low-noise 6-axis · total typical0.88mA at1.8V", loads: [
          { id: "main", pinId: "VDD", returnPinId: "GND", nominalVoltageV: 1.8, minVoltageV: 1.71, maxVoltageV: 3.6, model: { type: "unknown", reason: "Separate VDD current and maximum are not specified by the cited combined-mode figure." } },
          { id: "io", pinId: "VDDIO", returnPinId: "GND", nominalVoltageV: 3.3, minVoltageV: 1.71, maxVoltageV: 3.6, model: { type: "unknown", reason: "VDDIO current depends on interface activity/loading; the selected3.3V I/O case lacks a verified separate current." } },
        ] },
        { id: "sleep", label: "Sleep · total typical7.5µA at1.8V", loads: [
          { id: "main", pinId: "VDD", returnPinId: "GND", nominalVoltageV: 1.8, minVoltageV: 1.71, maxVoltageV: 3.6, model: { type: "unknown", reason: "Separate VDD sleep current and maximum are not supplied;7.5µA is a combined typical condition." } },
          { id: "io", pinId: "VDDIO", returnPinId: "GND", nominalVoltageV: 3.3, minVoltageV: 1.71, maxVoltageV: 3.6, model: { type: "unknown", reason: "Separate VDDIO sleep demand at3.3V is unverified." } },
        ] },
      ],
    },
    pins: {
      left: [
        pin("AP_SDO", "SDO / AD0", { role: "spi_miso", row: "1", voltage: signal, aliases: ["AP_AD0", "AD0", "SDO", "MISO"], note: "SPI data output or I2C/I3C address LSB input; tie LOW for the catalog's assumed 0x68 address. No address strap is modeled." }),
        reserved(2), reserved(3),
        pin("INT1", "INT1 / INT", { role: "other", row: "4", voltage: signal, aliases: ["INT"], note: "Configurable interrupt output, push-pull or open-drain; depends on VDDIO and register settings." }),
      ],
      bottom: [
        pin("VDDIO", "VDDIO", { role: "power_vcc", row: "5", voltage: signal, note: "Separate digital I/O supply; this profile selects 3.3V. Actual operating range 1.71–3.6V; signal levels follow VDDIO. Not internally bonded to VDD." }),
        pin("GND", "GND", { role: "gnd", row: "6" }),
        pin("RESV_7", "RESV → GND", { role: "other", row: "7", note: "Reserved pad MUST be connected externally to GND. Separate contact, not a modeled internal ground bond." }),
      ],
      right: [
        reserved(11), reserved(10),
        pin("INT2", "INT2 / FSYNC / CLKIN", { role: "other", row: "9", voltage: signal, aliases: ["FSYNC", "CLKIN"], note: "Shared configurable interrupt output, frame-sync input or external clock input. Ground when unused as FSYNC; do not ground a pin configured as push-pull interrupt output. No clock or synchronization simulation." }),
        pin("VDD", "VDD", { role: "power_vcc", row: "8", voltage: "1.71V-3.6V", note: "Main supply, independent of VDDIO. External bypass capacitors required; no regulator or supply connection is included." }),
      ],
      top: [
        pin("AP_SDA", "SDA / SDI", { role: "i2c_sda", row: "14", voltage: signal, aliases: ["AP_SDIO", "AP_SDI", "SDA", "SDIO", "SDI", "MOSI"], note: "Shared I2C/I3C data or SPI SDI/3-wire SDIO; not independent buses. I2C needs an external pull-up to VDDIO." }),
        pin("AP_SCL", "SCL / SCLK", { role: "i2c_scl", row: "13", voltage: signal, aliases: ["AP_SCLK", "SCL", "SCLK", "SCK"], note: "Shared I2C/I3C clock or SPI clock. I2C needs an external pull-up to VDDIO." }),
        pin("AP_CS", "CS", { role: "spi_cs", row: "12", voltage: signal, aliases: ["CS", "nCS"], note: "Active-low SPI select; connect externally to VDDIO for I2C/I3C operation." }),
      ],
    },
  },
  profile: {
    id, name: "TDK InvenSense ICM-42688-P (LGA-14)", manufacturer: "TDK InvenSense", revision,
    mcu: "ICM-42688-P: 3-axis accelerometer plus 3-axis gyroscope; no magnetometer",
    logicVoltage: "Selected 3.3V VDDIO profile; all digital signals are relative to actual VDDIO, not 5V tolerant",
    inputVoltage: "VDD and VDDIO each operate at 1.71–3.6V; separate external supplies/decoupling",
    memory: "2kB sensor FIFO; no user-programmable MCU memory or simulated registers",
    usb: "No USB; I2C up to 1MHz, SPI up to 24MHz, I3C up to 12.5MHz (reference only)",
    gpioMaxCurrent: "No generic load or peak-current estimate; consumption depends on configured sensor modes",
    strappingPins: [],
    notes: [
      "Owner clarified the earlier unidentified sensor as ICM-42688-P. Exact bare 2.5×3.0×0.91mm LGA-14, not a breakout or another ICM variant. Generic chip artwork is a schematic overview, not a fabrication footprint.",
      "Source: DS-000347 revision 1.6, electrical specifications, Table 10 and Figures 5–7. Top-view positions: left 1–4, bottom 5–7, right 11–8, top 14–12. All 14 contacts remain distinct; there is no REGOUT terminal.",
      "Pin 7 must be grounded externally. Reserved pins 2, 3, 10 and 11 may be left open or grounded. No internal bonds, onboard pull-ups, level shifters or regulator are invented.",
      "This profile selects 3.3V VDDIO and therefore 3.3V signal annotations. A different VDDIO requires matching signal-domain metadata; the static model does not derive signal limits dynamically from VDDIO wiring. Neither supply nor signals are 5V tolerant.",
      "For I2C, tie CS to VDDIO, strap AD0 explicitly and provide bus pull-ups to VDDIO (datasheet example 10kΩ). 0x68 assumes AD0 LOW; 0x69 requires HIGH. Address hints do not program the chip or evaluate straps, I3C dynamic addressing or SPI mode.",
      "Provide local VDD bypass capacitors 0.1µF and 2.2µF, and VDDIO bypass 10nF (X7R, ±10%, Table 11). Supplies are not internally joined by the model. Follow source power-up, layout and host configuration requirements.",
      "Pin 9 is multiplexed INT2/FSYNC/CLKIN; ground an unused FSYNC input, but avoid grounding an enabled interrupt output. External clock and interrupt modes require correct host register configuration.",
      "Accelerometer ranges ±2/4/8/16g; gyro ranges ±15.625 through ±2000 degrees/s. No accelerometer/gyro readings, fusion, APEX motion processing, FIFO, temperature conversions, interrupts, clock or I2C/SPI/I3C execution is simulated. Catalog availability is wiring reference only, not physical hardware support.",
    ],
    pins: [
      { keys: ["VDD"], tags: [{ label: "MAIN SUPPLY", category: "power" }], gpioOutput: false, maxVoltage: "3.6V" },
      { keys: ["VDDIO"], tags: [{ label: "I/O SUPPLY 3.3V", category: "power" }], gpioOutput: false, maxVoltage: signal },
      { keys: ["GND"], tags: [{ label: "GROUND", category: "gnd" }], gpioOutput: false },
      { keys: ["RESV_7"], tags: [{ label: "MUST GROUND", category: "system" }], gpioOutput: false },
      { keys: ["RESV_2", "RESV_3", "RESV_10", "RESV_11"], tags: [{ label: "OPEN OR GND", category: "system" }], gpioOutput: false },
      { keys: ["AP_SDO"], tags: [{ label: "SDO / AD0", category: "spi" }], gpioOutput: false, maxVoltage: signal },
      { keys: ["AP_CS"], tags: [{ label: "CS / I2C HIGH", category: "spi" }], gpioOutput: false, inputOnly: true, maxVoltage: signal },
      { keys: ["AP_SCL", "AP_SDA"], tags: [{ label: "SHARED HOST BUS", category: "i2c" }], gpioOutput: false, maxVoltage: signal },
      { keys: ["INT1", "INT2"], tags: [{ label: "INT / SPECIAL", category: "system" }], gpioOutput: false, maxVoltage: signal },
    ],
  },
};
