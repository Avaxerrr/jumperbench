import { withControllerPowerModel, linearRail, usbScenario } from "./controllerPowerModels.js";
// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/XIAO-BLE/nrf52840_front.jpg
import { xiaoHeader } from "./xiaoProfile.js";
const baseBoard = xiaoHeader({ color: "#242629",
  "id": "seeed/xiao-nrf52840",
  "model": "XIAO nRF52840",
  "chip": "nRF52840",
  "source": "https://wiki.seeedstudio.com/XIAO_BLE/",
  "pads": [
    "P0.02",
    "P0.03",
    "P0.28",
    "P0.29",
    "P0.04",
    "P0.05",
    "P1.11",
    "P1.12",
    "P1.13",
    "P1.14",
    "P1.15"
  ],
  "analog": [
    0,
    1,
    2,
    3,
    4,
    5
  ],
  "notes": [
    "Non-Sense assembly; no onboard IMU or microphone is claimed. Arduino core variants differ in numeric D6–D10 mappings: use the chosen core's named aliases."
  ]
});

export const board = withControllerPowerModel(baseBoard, {source:"https://files.seeedstudio.com/wiki/XIAO-BLE/Res/260828_XIAO_nRF52840.pdf",detail:"XIAO exact header power model: SGM2040 LDO and Schottky input. Header5V is VBUS. Standard non-Sense assembly is selected; battery pads/charging are outside header scope. Consult physical revision; current source schematic is V1.2. Own MCU/flash/LED/bridge current remains unknown; internal battery nodes are not invented. Fixed switching efficiency and LDO aggregate headroom are editable estimates; no guaranteed external rail budget is asserted.",loadPin:"3V3",ground:"GND",nominalV:3.3,range:[3,3.6],logic:{pin:"3V3",voltageV:3.3},usbSource:usbScenario("USB","GND"),converters:[linearRail("system-3v3","5V","3V3","GND",3.3,4.3,5.5,.6)],connections:[["USB","5V"]],});
