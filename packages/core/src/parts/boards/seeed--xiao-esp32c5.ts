import { attachEspressifBoardPower } from "./espressifBoardPower.js";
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

attachEspressifBoardPower(board, {"usbCopper": true,
  "source": "https://files.seeedstudio.com/wiki/XIAO_ESP32C5/res/Seeed_Studio_XIAO_ESP32C5.pdf",
  "regulator": "switching",
  "regulatorName": "U1 SGM6029C with TPS2116/TPS22916 paths",
  "regulatorSource": "https://www.sg-micro.com/product/SGM6029",
  "regulatorMaxMa": 1000,
  "usbDropV": 0,
  "conditions": "v1.1 schematic USB-only edge-header scenario; TPS22916 load switches assumed closed and TPS2116 selectsUSB. Battery absent, so battery-priority handover and charging are outside this model. Internal mux/switch loss is lumped in configured efficiency/output resistance."
});
