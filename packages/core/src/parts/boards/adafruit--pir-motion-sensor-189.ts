import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
import {pirMotionModel} from './deviceSoftwareModels.js';
import {installDeviceSoftwareModel,numeric} from './installDeviceSoftwareModel.js';
import {pirControlledOutputs} from './controlledOutputSources.js';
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
    color: "#15803D",name:"Adafruit PIR Motion Sensor #189",subtitle:"Regulated5–12V carrier · 3.3V digital output · configured software model",kind:"module",visual: "module-overview",voltage:"3.3V",pins:{bottom:[
  pin("VCC","+5V / red",{role:"power_vin",row:"HEADER.LEFT",voltage:"5V-12V",aliases:["VCC","VIN","+5V","RED"],note:"Left contact in selected component-back view, potentiometers below and connector above. Supplied red lead. Stock module requires5–12V;3.3V operation needs regulator-bypass modification and is not represented."}),
  pin("OUT","OUT / yellow",{role:"other",row:"HEADER.MIDDLE",voltage:"0V-3.3V",aliases:["OUT","SIG","YELLOW"],note:"Middle contact, supplied yellow lead. Vendor specifies digital output low/high0/3.3V even with5–12V module supply. Configured motion stimulus and timing drive this output in the software model."}),
  pin("GND","GND / black",{role:"gnd",row:"HEADER.RIGHT",aliases:["GND","BLACK"],note:"Right contact in selected component-back view. Supplied black lead; common return for supply and output."}),
 ]}},
 profile:{id,name:"Adafruit PIR Motion Sensor #189",manufacturer:"Adafruit",revision,mcu:"BISS0001 sensor conditioner; no user-programmable MCU",memory:"No user firmware memory",logicVoltage:"OUT0–3.3V digital; supply5–12V",inputVoltage:"5–12V on stock module;3.3V needs hardware modification",usb:"No USB; supplied3-wire cable",gpioMaxCurrent:"No output drive-current or module draw budget asserted; treat OUT as a logic input signal",strappingPins:[],
 notes:["Selected assembly is the green BISS0001 carrier in Adafruit product189 photograph189-06. View the component/back side with the sensitivity/time pots below and three-pin header above: left+5V, middleOUT, rightGND. Do not transfer this view to the mirrored lens side.","Product189-05 and the official connection guide identify the supplied cable: red power, yellow output, black ground. Other PIR modules and cable harnesses can reverse positions or colors; the generic HC-SR501 name does not establish this exact pinout.","The product page specifies5–12V supply and3.3V output. It explicitly requires regulator-bypass soldering for3V supply. The stock configuration retains the regulator. Motion is an explicit scenario stimulus with configurable warm-up, delay and retrigger timing; no physical motion or sensitivity measurement is inferred. Own supply current remains unspecified until configured.","Software motion stimulus, warm-up, hold and retrigger state drive OUT. No physical motion or sensitivity observation is inferred. No firmware export, controller GPIO, hardware adapter or protective guarantee is provided."],
 pins:[{keys:["VCC"],tags:[tag("5–12V","power")],maxVoltage:"12V",gpioOutput:false},{keys:["OUT"],tags:[tag("OUT3.3V","io")],maxVoltage:"3.3V",gpioOutput:false},{keys:["GND"],tags:[tag("GND","gnd")],gpioOutput:false}]},
};
installDeviceSoftwareModel(board,pirMotionModel,'Configured motion stimulus with warm-up, retrigger/single-shot hold and blocking state;3.3V output-load current is charged to the5–12V supply.',[
 {key:'motionDetected',label:'Configured motion stimulus',type:'select',defaultValue:false,options:[{value:'false',label:'No motion'},{value:'true',label:'Motion present'}],hint:'A deterministic scenario stimulus, not a fabricated hardware observation.'},numeric('warmupSeconds','Warm-up interval',60,0,86400,'s'),numeric('holdSeconds','Output hold interval',2.5,.000001,86400,'s'),numeric('blockSeconds','Post-pulse blocking interval',2.5,0,86400,'s'),{key:'triggerMode',label:'Trigger mode',type:'select',defaultValue:'retrigger',options:[{value:'retrigger',label:'Retrigger while motion present'},{value:'single',label:'Single pulse per rising stimulus'}]},{key:'currentData',label:'Assembly current data',type:'select',defaultValue:'unknown',options:[{value:'unknown',label:'Unspecified current'},{value:'configured',label:'Use configured own current'}]},numeric('idleCurrentMa','Configured own supply current',.05,0,1e6,'mA'),numeric('outputResistanceOhms','Output resistance',100,.001,1e9,'Ω'),numeric('minimumOperatingV','Configured operating/dropout threshold',4.5,.001,12,'V')]);
board.powerSupport={scope:'partial-dc',detail:'Motion state, warm-up/retrigger/pulse blocking and supply-charged output loading are implemented. Assembly sensing/idle current remains unknown until configured; motion input is an explicit scenario, not a measured event.',sources:[board.datasheetUrl!]};
board.definition!.power={...board.definition!.power,dependentSources:pirControlledOutputs,characterized:b=>b.props?.currentData==='configured'&&Number.isFinite(Number(b.props.idleCurrentMa??.05))&&Number(b.props.idleCurrentMa??.05)>=0};
