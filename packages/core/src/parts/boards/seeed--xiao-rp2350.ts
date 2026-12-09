// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/XIAO-RP2350/img/XIAO_RP2350_front_pinout.png
import { xiaoHeader } from "./xiaoProfile.js";
export const board = xiaoHeader({ color: "#242629",
  "id": "seeed/xiao-rp2350",
  "model": "XIAO RP2350",
  "chip": "RP2350",
  "source": "https://wiki.seeedstudio.com/xiao_rp2350_arduino/",
  "pads": [
    "GPIO26",
    "GPIO27",
    "GPIO28",
    "GPIO5",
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
    2
  ],
  "notes": [
    "D3 is GPIO5 / SPI0 CSn, not an ADC. The additional D11–D18 underside expansion pads and battery circuitry are outside this edge-header profile."
  ],
  "firmware": "rp2040"
});
