import { attachEspressifBoardPower } from "./espressifBoardPower.js";
// PCB appearance only, related v1.1 carrier photo: https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c5/_images/esp32-c5-devkitc-1-isometric_v1.1.png
// This is not v1.2 placement/pinout evidence; the v1.2 electrical/header references below remain authoritative.
import { espHeader } from "./espHeaderProfile.js";
// Current guide tables J1/J3, stock N8R8 carrier; PW >= PW-2025-04-0446.
export const board = espHeader({ color: "#242629",
  id: "espressif/esp32-c5-devkitc-1-v1-2-n8r8", model: "ESP32-C5-DevKitC-1 N8R8", revision: "v1.2", sku: "ESP32-C5-DevKitC-1-N8R8", chip: "ESP32-C5",
  memory: "8 MB flash · 8 MB PSRAM", source: "https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c5/esp32-c5-devkitc-1/user_guide.html",
  left: ["3V3", "RST", 2, 3, 0, 1, 6, 7, 8, 9, 10, 26, 25, "5V", "GND", "NC"],
  right: ["GND", 11, 12, 24, 23, "NC (PSRAM15)", 27, 4, 5, "NC", 28, "GND", 14, 13, "GND", "NC"],
  adc: [1, 2, 3, 4, 5, 6], tx: 11, rx: 12, straps: [2, 3, 7, 25, 26, 27, 28], notes: [
    "Carrier v1.2 applies from PW-2025-04-0446; earlier v1.1 header assignments differ. Do not use this pinout for an unidentified older board.",
    "J3.6 is reserved for integrated PSRAM SPICS1 on N8R8; GPIO15 is not exposed. Native USB shares GPIO13 D- and GPIO14 D+; disconnect native USB before reusing these signals.",
    "GPIO27 drives the onboard RGB LED and is a reset strap. GPIO11 TX / GPIO12 RX share the USB/UART bridge. C5 supports dual-band 2.4/5GHz Wi-Fi; that does not enable radio simulation.",
  ],
});

attachEspressifBoardPower(board, {"exclusiveHeaderSupply": true,
  "source": "https://dl.espressif.com/dl/schematics/SCH_ESP32-C5-DevkitC-1_V1.2_20250211.pdf",
  "regulator": "switching",
  "regulatorName": "U2 SY8088AAC buck (not an LDO)",
  "regulatorSource": "https://www.silergy.com/productsview/sy20018aac",
  "regulatorMaxMa": 1000,
  "conditions": "v1.2 SY8088AAC buck with stock J5 link, D1/D7 USB diode OR.85% path efficiency is a user-configured scenario, not a digitized efficiency curve.1A chip rating is not available external output current."
});
