import { withControllerPowerModel, switchingRail, diodePath, usbScenario } from "./controllerPowerModels.js";
// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/XIAO-RP2350/img/XIAO_RP2350_front_pinout.png
import { xiaoHeader } from "./xiaoProfile.js";
const baseBoard = xiaoHeader({ color: "#242629",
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

export const board = withControllerPowerModel(baseBoard, {source:"https://files.seeedstudio.com/wiki/XIAO-RP2350/res/Seeed-Studio-XIAO-RP2350-v1.0.pdf",detail:"XIAO exact header power model: SGM6029 buck. Header5V system net and USB isolation follow the source powerchain. Published53uA low-power example is measured on BAT with special firmware; it is not assigned to this5V USB/header model. Own MCU/flash/LED/bridge current remains unknown; internal battery nodes are not invented. Fixed switching efficiency and LDO aggregate headroom are editable estimates; no guaranteed external rail budget is asserted.",loadPin:"3V3",ground:"GND",nominalV:3.3,range:[3,3.6],logic:{pin:"3V3",voltageV:3.3},usbSource:usbScenario("USB","GND"),converters:[switchingRail("system-3v3","5V","3V3","GND",3.3,4.3,5.5)],paths:[diodePath("usb-isolation","USB","5V")],});
