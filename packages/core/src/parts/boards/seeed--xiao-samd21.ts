// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/Seeeduino-XIAO/img/xiao-samd21-pre.jpg
import { xiaoHeader } from "./xiaoProfile.js";
export const board = xiaoHeader({ color: "#242629",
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
