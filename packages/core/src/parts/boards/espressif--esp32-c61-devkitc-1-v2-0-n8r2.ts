import { attachEspressifBoardPower } from "./espressifBoardPower.js";
// PCB appearance only, related carrier photo in current guide: https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c61/_images/esp32-c61-devkitc-1-isometric.png
// The guide also illustrates v1.0 carriers; v2.0/N8R2 pin assignments below do not come from this photograph.
import { espHeader } from "./espHeaderProfile.js";
// Current guide tables J1/J3, stock N8R2 carrier; PW >= PW-2025-05-0781.
export const board = espHeader({ color: "#242629",
  id: "espressif/esp32-c61-devkitc-1-v2-0-n8r2", model: "ESP32-C61-DevKitC-1 N8R2", revision: "v2.0", sku: "ESP32-C61-DevKitC-1-N8R2", chip: "ESP32-C61HR2",
  memory: "8 MB flash · 2 MB PSRAM", source: "https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c61/esp32-c61-devkitc-1/user_guide.html",
  left: ["3V3", "RST", 4, 5, 6, 7, 0, 1, 8, 29, "NC (PSRAM14)", 2, 3, "5V", "GND", "NC"],
  right: ["GND", 11, 10, 24, 23, 22, 28, 27, 26, 25, 9, "GND", 13, 12, "GND", "NC"],
  adc: [1, 3, 4, 5], tx: 11, rx: 10, straps: [3, 4, 7, 8, 9], notes: [
    "Current ESP32-C61 chip datasheet v1.1 Table3-1 also identifies MTMS/GPIO3 and MTDI/GPIO4 as SDIO clock-edge straps. The board guide's shorter GPIO7/8/9 footnote is incomplete; all five are marked here. Source: https://documentation.espressif.com/esp32-c61_datasheet_en.pdf",
    "Carrier v2.0 applies from PW-2025-05-0781; earlier v1.0 header assignments differ. Module ESP32-C61-WROOM-1 with PCB antenna is the selected N8R2 variant.",
    "J1.11 is reserved for integrated PSRAM SPICS1 on N8R2; GPIO14 is not exposed. Native USB shares GPIO12 D- and GPIO13 D+; disconnect native USB before reusing these signals.",
    "GPIO8 drives the onboard RGB LED and is a reset strap. GPIO11 TX / GPIO10 RX share the USB/UART bridge. Native USB software support is not fully implemented according to the current guide; use the USB/UART port for initial programming.",
  ],
});

attachEspressifBoardPower(board, {"exclusiveHeaderSupply": true,
  "source": "https://dl.espressif.com/dl/schematics/esp32-c61-devkitc-1-schematics_v2.0.pdf",
  "regulatorName": "U2 SGM2212-3.3",
  "regulatorMaxMa": 800,
  "regulatorSource": "https://www.sg-micro.com/product/SGM2212",
  "conditions": "v2.0 schematic, J5 fitted. Two DSS24 USB diode inputs feed5V. The guide500mA source recommendation is not measured board consumption or spare output current.",
  "regulator": "linear"
});
