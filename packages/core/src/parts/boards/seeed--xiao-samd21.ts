import { withControllerPowerModel, linearRail, diodePath, usbScenario } from "./controllerPowerModels.js";
// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/Seeeduino-XIAO/img/xiao-samd21-pre.jpg
import { xiaoHeader } from "./xiaoProfile.js";
const baseBoard = xiaoHeader({ color: "#242629",
  "id": "seeed/xiao-samd21",
  "model": "XIAO SAMD21",
  "chip": "SAMD21G18",
  "source": "https://wiki.seeedstudio.com/Seeeduino-XIAO/",
  "pads": [
    "PA02",
    "PA04",
    "PA10",
    "PA11",
    "PA08",
    "PA09",
    "PB08",
    "PB09",
    "PA07",
    "PA05",
    "PA06"
  ],
  "analog": [
    0,
    1,
    2,
    3,
    4,
    5,
    6,
    7,
    8,
    9,
    10
  ],
  "notes": [
    "D0/PA02 provides DAC output but no hardware PWM. Standard SAMD21 has no battery charger; underside VIN/GND bypass protection and are not a direct Li-ion connection."
  ]
});

export const board = withControllerPowerModel(baseBoard, {source:"https://files.seeedstudio.com/wiki/Seeeduino-XIAO/res/Seeeduino-XIAO-v1.0-SCH-191112.pdf",detail:"XIAO exact header power model: XC6206 LDO. Header5V is downstream of the USB isolation diode (net5V); USB VBUS and header5V are not copper-shorted. Own MCU/flash/LED/bridge current remains unknown; internal battery nodes are not invented. Fixed switching efficiency and LDO aggregate headroom are editable estimates; no guaranteed external rail budget is asserted.",loadPin:"3V3",ground:"GND",nominalV:3.3,range:[3,3.6],logic:{pin:"3V3",voltageV:3.3},usbSource:usbScenario("USB","GND"),converters:[linearRail("system-3v3","5V","3V3","GND",3.3,4.3,5.5,.6)],paths:[diodePath("usb-isolation","USB","5V")],});
