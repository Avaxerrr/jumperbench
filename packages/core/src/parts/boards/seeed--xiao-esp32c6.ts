// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32C6/img/xiaoc6.jpg
import { xiaoHeader } from "./xiaoProfile.js";
export const board = xiaoHeader({ color: "#242629",
  "id": "seeed/xiao-esp32c6",
  "model": "XIAO ESP32C6",
  "chip": "ESP32-C6",
  "source": "https://wiki.seeedstudio.com/xiao_esp32c6_getting_started/",
  "pads": [
    "GPIO0",
    "GPIO1",
    "GPIO2",
    "GPIO21",
    "GPIO22",
    "GPIO23",
    "GPIO16",
    "GPIO17",
    "GPIO19",
    "GPIO20",
    "GPIO18"
  ],
  "analog": [
    0,
    1,
    2
  ],
  "notes": [
    "GPIO3 enables RF-switch control LOW; GPIO14 selects onboard antenna LOW / external HIGH. GPIO9 BOOT and GPIO15 LED are internal, not additional edge GPIOs."
  ],
  "firmware": "esp32"
});
