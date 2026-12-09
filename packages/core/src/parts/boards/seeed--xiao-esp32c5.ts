// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/XIAO_ESP32C5/Getting_started/Seeed-Studio-XIAO-ESP32C5_Start.jpg
import { xiaoHeader } from "./xiaoProfile.js";
export const board = xiaoHeader({ color: "#242629",
  "id": "seeed/xiao-esp32c5",
  "straps": { "2": "GPIO25 samples the SDIO clock-edge strap at reset; external pulls change that configuration.", "3": "GPIO7 samples the JTAG-source strap at reset; consult ESP32-C5 datasheet v1.5 before adding external pulls." },
  "model": "XIAO ESP32-C5",
  "chip": "ESP32-C5",
  "source": "https://wiki.seeedstudio.com/xiao_esp32c5_getting_started/",
  "pads": [
    "GPIO1",
    "GPIO0",
    "GPIO25",
    "GPIO7",
    "GPIO23",
    "GPIO24",
    "GPIO11",
    "GPIO12",
    "GPIO8",
    "GPIO9",
    "GPIO10"
  ],
  "analog": [
    0
  ],
  "notes": [
    "Only D0/GPIO1 on the edge header has ADC capability. D3/GPIO7 is a strapping signal: consult chip boot configuration before adding external pulls. GPIO28 BOOT, GPIO27 LED and GPIO6/26 battery measurement are internal."
  ],
  "firmware": "esp32"
});
