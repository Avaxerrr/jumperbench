import { withControllerPowerModel, switchingRail, diodePath, usbScenario } from "./controllerPowerModels.js";
// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/XIAO-R4AM1/img/2-102010551-Seeed-Studio-XIAO-RA4M1-45font.jpg
import { xiaoHeader } from "./xiaoProfile.js";
const baseBoard = xiaoHeader({ color: "#242629",
  "id": "seeed/xiao-ra4m1",
  "model": "XIAO RA4M1",
  "chip": "RA4M1",
  "source": "https://wiki.seeedstudio.com/getting_started_xiao_ra4m1/",
  "pads": [
    "P014",
    "P000",
    "P001",
    "P002",
    "P206",
    "P100",
    "P302",
    "P301",
    "P111",
    "P110",
    "P109"
  ],
  "analog": [
    0,
    1,
    2,
    3,
    5
  ],
  "notes": [
    "D4/P206 is SDA, not ADC; D5/P100 also has ADC. Underside D11–D18 and battery pads are outside this edge-header profile."
  ]
});

export const board = withControllerPowerModel(baseBoard, {source:"https://files.seeedstudio.com/wiki/XIAO-R4AM1/res/XIAO%20RA4M1%20V1.01_SCH_PDF_260114%20.pdf.pdf",detail:"XIAO exact header power model: SGM6029 buck. Source V1.01: USB D1 feeds system+5V; source switching and battery charging require the omitted underside battery pads. Published42.6uA at3.7V is not a5V USB input rating. Own MCU/flash/LED/bridge current remains unknown; internal battery nodes are not invented. Fixed switching efficiency and LDO aggregate headroom are editable estimates; no guaranteed external rail budget is asserted.",loadPin:"3V3",ground:"GND",nominalV:3.3,range:[3,3.6],logic:{pin:"3V3",voltageV:3.3},usbSource:usbScenario("USB","GND"),converters:[switchingRail("system-3v3","5V","3V3","GND",3.3,4.3,5.5)],paths:[diodePath("usb-isolation","USB","5V")],});
