import { attachEspressifBoardPower } from "./espressifBoardPower.js";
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

attachEspressifBoardPower(board, {"usbCopper": true,
  "source": "https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32C6/XIAO_ESP32_C6_v1.0_SCH_260114.pdf",
  "regulator": "switching",
  "regulatorName": "U1 SGM6029C buck",
  "regulatorSource": "https://www.sg-micro.com/product/SGM6029",
  "regulatorMaxMa": 1000,
  "usbDropV": 0,
  "conditions": "Standard edge header, USB only, no battery. Schematic shows SGM6029C and input selection; input diode/mux loss is lumped in the85% configured conversion assumption. Published30mA/3.1mA/15uA examples are at3.8V battery input and are not transferred to this5VUSB scenario."
});
