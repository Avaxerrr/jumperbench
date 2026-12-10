import { withControllerPowerModel, switchingRail, diodePath, usbScenario } from "./controllerPowerModels.js";
// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/XIAO_MG24/Getting_Start/top.jpg
import { xiaoHeader } from "./xiaoProfile.js";
const baseBoard = xiaoHeader({ color: "#242629",
  "id": "seeed/xiao-mg24",
  "model": "XIAO MG24",
  "chip": "EFR32MG24",
  "source": "https://wiki.seeedstudio.com/xiao_mg24_getting_started/",
  "pads": [
    "PC00",
    "PC01",
    "PC02",
    "PC03",
    "PC04",
    "PC05",
    "PC06",
    "PC07",
    "PA03",
    "PA04",
    "PA05"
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
    "Non-Sense assembly: no microphone or six-axis sensor. External power to the 5V pad needs the manufacturer's series diode arrangement. D11–D18 underside expansion pads are outside this header scope."
  ]
});

export const board = withControllerPowerModel(baseBoard, {source:"https://files.seeedstudio.com/wiki/XIAO_MG24/Getting_Start/XIAO_MGM240S_KICAD_Prj.pdf",detail:"XIAO exact header power model: TPS62843 buck. Schematic sheets4–5: header5V is VIN downstream of D1, not raw USB VBUS. Extra SAMD11 regulator/charger draw is unknown. Standard non-Sense assembly, not microphone/IMU current. Published sleep figures lack matched USB/rail test conditions and are not silently assigned. Own MCU/flash/LED/bridge current remains unknown; internal battery nodes are not invented. Fixed switching efficiency and LDO aggregate headroom are editable estimates; no guaranteed external rail budget is asserted.",loadPin:"3V3",ground:"GND",nominalV:3.3,range:[3,3.6],logic:{pin:"3V3",voltageV:3.3},usbSource:usbScenario("USB","GND"),converters:[switchingRail("system-3v3","5V","3V3","GND",3.3,4.3,5.5)],paths:[diodePath("usb-isolation","USB","5V")],});
