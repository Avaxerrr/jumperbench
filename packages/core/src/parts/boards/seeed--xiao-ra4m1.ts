import { xiaoHeader } from "./xiaoProfile.js";
export const board = xiaoHeader({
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
