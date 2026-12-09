// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/XIAO-BLE/nrf52840_front.jpg
import { xiaoHeader } from "./xiaoProfile.js";
export const board = xiaoHeader({ color: "#242629",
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
