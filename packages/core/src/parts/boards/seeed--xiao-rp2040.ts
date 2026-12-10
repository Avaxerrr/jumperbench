import { withControllerPowerModel, linearRail, usbScenario } from "./controllerPowerModels.js";
// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/XIAO-RP2040/img/xiao-rp2040-pre.jpg
import { xiaoHeader } from "./xiaoProfile.js";
const baseBoard = xiaoHeader({ color: "#242629",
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

export const board = withControllerPowerModel(baseBoard, {source:"https://files.seeedstudio.com/wiki/XIAO-RP2040/res/Seeed-Studio-XIAO-RP2040-v1.3.pdf",detail:"XIAO exact header power model: RS3236 LDO and series D2. Header5V is USB VBUS before D2. D2 plus LDO is an aggregate linear path;0.6V configured headroom includes the diode. No battery charger is fitted. Own MCU/flash/LED/bridge current remains unknown; internal battery nodes are not invented. Fixed switching efficiency and LDO aggregate headroom are editable estimates; no guaranteed external rail budget is asserted.",loadPin:"3V3",ground:"GND",nominalV:3.3,range:[3,3.6],logic:{pin:"3V3",voltageV:3.3},usbSource:usbScenario("USB","GND"),converters:[linearRail("system-3v3","5V","3V3","GND",3.3,4.3,5.5,.6)],connections:[["USB","5V"]],});
