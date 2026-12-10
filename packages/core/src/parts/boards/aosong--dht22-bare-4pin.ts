import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary manufacturer/vendor reference: https://cdn.sparkfun.com/assets/f/7/d/9/c/DHT22.pdf
// Additional provenance: https://learn.adafruit.com/dht/connecting-to-a-dhtxx-sensor
export const board: BoardDatabaseEntry = {
  "id": "aosong/dht22-bare-4pin",
  "manufacturer": "Aosong",
  "model": "DHT22 bare four-lead",
  "revision": "Manufacturer four-lead front-view package · 3.3V profile",
  "sku": "DHT22",
  "datasheetUrl": "https://cdn.sparkfun.com/assets/f/7/d/9/c/DHT22.pdf",
  "silkscreenModel": "DHT22 bare four-lead",
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false
  },
  "spec": {
    powerProfile: uncharacterizedPeripheral({
  "label": "Aosong DHT22 bare four-lead · explicit incomplete supply scope",
  "source": "https://cdn.sparkfun.com/assets/f/7/d/9/c/DHT22.pdf",
  "conditions": "The cited DHT22 manufacturer document supplies voltage and timing, but not a sufficiently qualified typical/maximum supply-current table. Standby and measurement demand need a sourced revision or actual instrument readings.",
  "ports": [
    {
      "id": "VDD",
      "pinId": "VDD",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 3.3,
      "maxVoltageV": 3.3,
      "reason": "The cited DHT22 manufacturer document supplies voltage and timing, but not a sufficiently qualified typical/maximum supply-current table. Standby and measurement demand need a sourced revision or actual instrument readings."
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
    "name": "Aosong DHT22 bare four-lead",
    "subtitle": "Temperature + humidity · timed single data wire",
    "kind": "sensor",
    visual: "package-reference",
    "voltage": "3.3V",
    "pins": {
      "bottom": [
        {
          "id": "VDD",
          "label": "VDD",
          "role": "power_vcc",
          "row": "SIP.1",
          "note": "Supply input, selected 3.3V. Add local bypass capacitance; no carrier regulator is implied.",
          "voltage": "3.3V",
          "aliases": [
            "VCC"
          ]
        },
        {
          "id": "DATA",
          "label": "DATA",
          "role": "other",
          "row": "SIP.2",
          "note": "Bidirectional timed data. Use a host-safe pull-up; Adafruit reference wiring uses 10kohm. Release the line between low pulses. This is not I2C SDA.",
          "voltage": "3.3V",
          "aliases": [
            "SIG"
          ]
        },
        {
          "id": "NC",
          "label": "NC",
          "role": "other",
          "row": "SIP.3",
          "note": "Manufacturer NULL/NC position: leave unconnected.",
          "unused": true
        },
        {
          "id": "GND",
          "label": "GND",
          "role": "gnd",
          "row": "SIP.4",
          "note": "Supply and signal return; rightmost lead in the vented front view."
        }
      ]
    }
  },
  "profile": {
    "id": "aosong/dht22-bare-4pin",
    "name": "Aosong DHT22 bare four-lead",
    "manufacturer": "Aosong",
    "revision": "Manufacturer four-lead front-view package · 3.3V profile",
    "mcu": "Peripheral sensor; no user-programmable controller",
    "logicVoltage": "Selected 3.3V power and data pull-up; timed bidirectional data",
    "inputVoltage": "Selected 3.3V; legacy manufacturer manual states3.3–6V operation",
    "memory": "No user MCU memory",
    "usb": "Aosong timed single-data-wire protocol; not Dallas 1-Wire, I2C, SPI or UART",
    "gpioMaxCurrent": "Use the exact signal loading and pull-up/pull-down limits; no board power budget is invented",
    "strappingPins": [],
    "notes": [
      "Exact bare Aosong DHT22 four-lead housing from the manufacturer-authored manual hosted by SparkFun. Viewed from the vented front with leads downward, left-to-right is VDD, DATA, NC, GND. This is not a three-pin carrier or a wired cable assembly.",
      "The manual also names AM2302, but assembly and lead count still matter. Selected 3.3V supply/data baseline; no regulator, level shifter or guaranteed built-in pull-up is implied. Adafruit recommends an external10 kohm pull-up in its reference circuit.",
      "This uses an Aosong timed bidirectional single data wire, not the Dallas 1-Wire protocol used by DS18B20. It has no I2C address. Allow startup stabilization and keep requests at least 2s apart according to the host-driver guidance.",
      "Leave pin 3 NC open. No humidity/temperature reading, serial timing, checksum, internal firmware execution or hardware adapter is supplied."
    ],
    "pins": [
      {
        "keys": [
          "VDD"
        ],
        "tags": [
          {
            "label": "SUPPLY INPUT",
            "category": "power"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "DATA"
        ],
        "tags": [
          {
            "label": "DATA",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "NC"
        ],
        "tags": [
          {
            "label": "NC",
            "category": "system"
          }
        ],
        "gpioOutput": false
      },
      {
        "keys": [
          "GND"
        ],
        "tags": [
          {
            "label": "GROUND",
            "category": "gnd"
          }
        ],
        "gpioOutput": false
      }
    ]
  }
};
