// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/XIAO-RP2040/img/xiao-rp2040-pre.jpg
import { xiaoHeader } from "./xiaoProfile.js";
export const board = xiaoHeader({ color: "#242629",
  "id": "seeed/xiao-rp2040",
  "model": "XIAO RP2040",
  "chip": "RP2040",
  "source": "https://wiki.seeedstudio.com/XIAO-RP2040/",
  "pads": [
    "GPIO26",
    "GPIO27",
    "GPIO28",
    "GPIO29",
    "GPIO6",
    "GPIO7",
    "GPIO0",
    "GPIO1",
    "GPIO2",
    "GPIO4",
    "GPIO3"
  ],
  "analog": [
    0,
    1,
    2,
    3
  ],
  "notes": [
    "No battery charger is fitted to the standard RP2040 board. Follow the manufacturer warning against simultaneous battery input and USB."
  ],
  "firmware": "rp2040"
});
