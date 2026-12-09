import { xiaoHeader } from "./xiaoProfile.js";
export const board = xiaoHeader({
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
