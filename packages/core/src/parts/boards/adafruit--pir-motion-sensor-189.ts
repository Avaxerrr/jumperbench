import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
// Vendor product189 + product photograph189-06 (component back view, pots below header).
// https://www.adafruit.com/product/189
// https://cdn-shop.adafruit.com/970x728/189-06.jpg
// https://learn.adafruit.com/pir-passive-infrared-proximity-motion-sensor/connecting-to-a-pir
// Exact supplied cable colors are cross-checked against product photograph189-05.
const id="adafruit/pir-motion-sensor-189";
const revision="Product189 · green BISS0001 carrier · 189-06 back-view pinout";
export const board: BoardDatabaseEntry={
 id,manufacturer:"Adafruit",model:"PIR Motion Sensor #189",revision,sku:"189",silkscreenModel:"PIR #189",datasheetUrl:"https://www.adafruit.com/product/189",
 definition:{controller:false,firmwareExport:false,terminals:{fixed:true},controls:{gpio:false,usbPower:false},power:{usb:false,sources:()=>[]}},
 simulation:{connections:()=>[],continuity:()=>[],stamp:()=>{},readout:({board})=>({boardId:board.id,status:"idle",active:false,detail:"PIR reference · motion unmodeled"})},
 spec:{
    // Appearance: https://www.adafruit.com/product/189 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#15803D",name:"Adafruit PIR Motion Sensor #189",subtitle:"Regulated5–12V carrier · 3.3V digital output · wiring reference",kind:"module",visual: "module-overview",voltage:"3.3V",pins:{bottom:[
  pin("VCC","+5V / red",{role:"power_vin",row:"HEADER.LEFT",voltage:"5V-12V",aliases:["VCC","VIN","+5V","RED"],note:"Left contact in selected component-back view, potentiometers below and connector above. Supplied red lead. Stock module requires5–12V;3.3V operation needs regulator-bypass modification and is not represented."}),
  pin("OUT","OUT / yellow",{role:"other",row:"HEADER.MIDDLE",voltage:"0V-3.3V",aliases:["OUT","SIG","YELLOW"],note:"Middle contact, supplied yellow lead. Vendor specifies digital output low/high0/3.3V even with5–12V module supply. No motion detection, timing, retrigger or configurable output is simulated."}),
  pin("GND","GND / black",{role:"gnd",row:"HEADER.RIGHT",aliases:["GND","BLACK"],note:"Right contact in selected component-back view. Supplied black lead; common return for supply and output."}),
 ]}},
 profile:{id,name:"Adafruit PIR Motion Sensor #189",manufacturer:"Adafruit",revision,mcu:"BISS0001 sensor conditioner; no user-programmable MCU",memory:"No user firmware memory",logicVoltage:"OUT0–3.3V digital; supply5–12V",inputVoltage:"5–12V on stock module;3.3V needs hardware modification",usb:"No USB; supplied3-wire cable",gpioMaxCurrent:"No output drive-current or module draw budget asserted; treat OUT as a logic input signal",strappingPins:[],
 notes:["Selected assembly is the green BISS0001 carrier in Adafruit product189 photograph189-06. View the component/back side with the sensitivity/time pots below and three-pin header above: left+5V, middleOUT, rightGND. Do not transfer this view to the mirrored lens side.","Product189-05 and the official connection guide identify the supplied cable: red power, yellow output, black ground. Other PIR modules and cable harnesses can reverse positions or colors; the generic HC-SR501 name does not establish this exact pinout.","The product page specifies5–12V supply and3.3V output. It explicitly requires regulator-bypass soldering for3V supply. This stock profile does not model bypassing the regulator, power consumption, warm-up, trigger range, sensitivity, delay, pulse timing or motion detection.","This is a wiring reference only. It does not generate a motion signal or pretend that an unmodeled peripheral has measured readings. No firmware export, controller GPIO, hardware adapter or protective guarantee is provided."],
 pins:[{keys:["VCC"],tags:[tag("5–12V","power")],maxVoltage:"12V",gpioOutput:false},{keys:["OUT"],tags:[tag("OUT3.3V","io")],maxVoltage:"3.3V",gpioOutput:false},{keys:["GND"],tags:[tag("GND","gnd")],gpioOutput:false}]},
};
