import { withControllerPowerModel, linearRail } from "./controllerPowerModels.js";
// PCB appearance (coarse reference color, not a footprint): https://www.pjrc.com/store/teensy41_4.jpg
import { controllerCatalog, type ControllerHeaderPin as H } from "./controllerCatalogProfile.js";
// Official Teensy 4.1 pinout card revision 4; main two 24-position edge rows only.
// https://www.pjrc.com/teensy/card11a_rev4_web.pdf
// https://www.pjrc.com/teensy/card11b_rev4_web.pdf
const left = ["GND","0","1","2","3","4","5","6","7","8","9","10","11","12","3V3","24","25","26","27","28","29","30","31","32"];
const right = ["VIN","GND","3V3","23","22","21","20","19","18","17","16","15","14","13","GND","41","40","39","38","37","36","35","34","33"];
const adc = [14,15,16,17,18,19,20,21,22,23,24,25,26,27,38,39,40,41];
const pins = (names: string[], side: string): H[] => names.map((name,i) => {
 const base = {id:`${side}_${i+1}`,label:name,row:`${side}.${i+1}`};
 if (name==="GND") return {...base,role:"gnd",aliases:side==="LEFT"&&i===0?["GND"]:[]};
 if (name==="3V3") return {...base,role:"power_3v3",voltage:"3.3V",aliases:side==="LEFT"?["3V3"]:[],note:"Regulated 3.3V output in a stock board. Normal external 3.3V power requires special hardware modification; this reference does not model that modification."};
 if (name==="VIN") return {...base,role:"power_vin",voltage:"3.6V-5.5V",aliases:["VIN"],note:"VIN and VUSB are linked on the stock board. Cut the documented link before combining external VIN with USB power; the power mux/link is not simulated."};
 const n=Number(name),a=adc.indexOf(n); let role: H["role"] = a>=0?"analog":"gpio";
 const aliases=[name,`D${n}`,`GPIO${n}`,...a>=0?[`A${a}`]:[]];
 if(n===0){role="uart_rx";aliases.push("RX","RX1");} if(n===1){role="uart_tx";aliases.push("TX","TX1");}
 if(n===18){role="i2c_sda";aliases.push("SDA","SDA0");} if(n===19){role="i2c_scl";aliases.push("SCL","SCL0");}
 if(n===11){role="spi_mosi";aliases.push("MOSI");} if(n===12){role="spi_miso";aliases.push("MISO");} if(n===13){role="spi_sck";aliases.push("SCK");} if(n===10){role="spi_cs";aliases.push("CS");}
 return {...base,label:a>=0?`${n} / A${a}`:name,role,voltage:"3.3V",aliases,adc:a>=0,note:n===13?"Default SPI SCK and onboard LED signal; all digital pins are 3.3V only, not 5V tolerant.":"Digital inputs and ADC inputs must remain within 0–3.3V; pins are not 5V tolerant."};
});
const baseBoard = controllerCatalog({ color: "#0B7146",id:"pjrc/teensy-4-1",manufacturer:"PJRC",model:"Teensy 4.1",revision:"Standard TEENSY41 · pinout card Rev4 main headers",sku:"TEENSY41",chip:"NXP i.MX RT1062 · Arm Cortex-M7 · 600MHz",memory:"8MB flash · 1MB RAM; no fitted optional PSRAM asserted",voltage:"3.3V",inputVoltage:"VIN 3.6–5.5V; stock VIN/VUSB link must be considered",usb:"Micro-B native USB; this reference does not source USB or emulate USB devices",visual:"controller-micro-usb",source:"https://www.pjrc.com/store/teensy41.html",referenceOnly:true,
 notes:["Scope: main 48 edge contacts and USB connector only. Rear Program/On-Off/VBAT pads, underside memory pads, USB host, Ethernet, microSD and other connectors are not represented.","3.3V contacts are regulator outputs in a normal stock board, not an ordinary alternate power input. Passive reference mode avoids suggesting that an external 3.3V rail powers the board automatically.","The Program button requests bootloader operation; it is not a reset button. This board exposes no normal reset pin in the selected main-header scope.","All digital and analog inputs are 3.3V maximum; the 5V VIN/USB supply does not make GPIO 5V tolerant. Firmware, CPU, USB, buses and regulator behavior are not simulated."],headers:{left:pins(left,"LEFT"),right:pins(right,"RIGHT"),bottom:[{id:"USB",label:"USB",role:"usb_power",row:"USB",voltage:"5V",aliases:["USB"]}]}});

export const board = withControllerPowerModel(baseBoard, {
 source:"https://www.pjrc.com/store/teensy41.html",
 detail:"Teensy4.1 stock VIN/VUSB link intact: USB is copper-connected to VIN and feeds the3V3 regulator. Cutting the link requires editing the model. PJRC recommends up to250mA external3V3, but the modeled stage shares unknown own demand, so no whole-stage current budget is invented. The page's approximate100mA statement names Teensy4.0 and is deliberately not transferred to4.1.",
 loadPin:"LEFT_15",ground:"LEFT_1",nominalV:3.3,range:[3,3.6],
 converters:[linearRail("vin-3v3-ldo","RIGHT_1","LEFT_15","LEFT_1",3.3,3.6,5.5,.3)],connections:[["USB","RIGHT_1"]]
});
