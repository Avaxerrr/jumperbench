import { withControllerPowerModel, linearRail, diodePath, usbScenario } from "./controllerPowerModels.js";
// PCB appearance (coarse reference color, not a footprint): https://store.arduino.cc/cdn/shop/files/A000067_00.front_934x700.jpg?v=1727098253
import { controllerCatalog, type ControllerHeaderPin as H } from "./controllerCatalogProfile.js";
// Arduino A000067 full pinout, pp1–3; schematic XIO is the far-end 2x18 header.
// https://docs.arduino.cc/resources/pinouts/A000067-full-pinout.pdf
// https://docs.arduino.cc/resources/schematics/A000067-schematics.pdf
const ports = ["PE0","PE1","PE4","PE5","PG5","PE3","PH3","PH4","PH5","PH6","PB4","PB5","PB6","PB7","PJ1","PJ0","PH1","PH0","PD3","PD2","PD1","PD0","PA0","PA1","PA2","PA3","PA4","PA5","PA6","PA7","PC7","PC6","PC5","PC4","PC3","PC2","PC1","PC0","PD7","PG2","PG1","PG0","PL7","PL6","PL5","PL4","PL3","PL2","PL1","PL0","PB3","PB2","PB1","PB0"];
const d = (n: number,row: string): H => {
 let role: H["role"] = (n>=2&&n<=13)||(n>=44&&n<=46)?"pwm":"gpio";
 const aliases=[String(n),`D${n}`,ports[n]!];
 const uarts: Record<number,string>={0:"RX0",1:"TX0",14:"TX3",15:"RX3",16:"TX2",17:"RX2",18:"TX1",19:"RX1"};
 if(uarts[n]){role=uarts[n]!.startsWith("TX")?"uart_tx":"uart_rx";aliases.push(uarts[n]!);if(n<2)aliases.push(n===0?"RX":"TX");}
 if(n===20){role="i2c_sda";aliases.push("SDA");}if(n===21){role="i2c_scl";aliases.push("SCL");}
 if(n===50){role="spi_miso";aliases.push("MISO","CIPO");}if(n===51){role="spi_mosi";aliases.push("MOSI","COPI");}if(n===52){role="spi_sck";aliases.push("SCK");}if(n===53){role="spi_cs";aliases.push("SS");}
 return {id:`D${n}`,label:`D${n}`,role,row,voltage:"5V",aliases,note:n===0||n===1?"UART0 also connects to the onboard ATmega16U2 USB bridge; avoid opposing external transmitters.":n===13?"Also the onboard L LED signal.":undefined};
};
const power: H[] = [
 {id:"POWER_1",label:"NC",role:"other",row:"POWER.1",unused:true},
 {id:"POWER_2",label:"IOREF",role:"other",row:"POWER.2",voltage:"5V",aliases:["IOREF"],note:"5V logic reference, not GPIO."},
 {id:"POWER_3",label:"RESET",role:"other",row:"POWER.3",voltage:"5V",aliases:["RESET"],note:"Active-low reset; not GPIO."},
 {id:"POWER_4",label:"3V3",role:"power_3v3",row:"POWER.4",voltage:"3.3V",aliases:["3V3"]},
 {id:"POWER_5",label:"5V",role:"power_5v",row:"POWER.5",voltage:"5V",aliases:["5V"]},
 {id:"POWER_6",label:"GND",role:"gnd",row:"POWER.6",aliases:["GND"]},{id:"POWER_7",label:"GND",role:"gnd",row:"POWER.7"},
 {id:"POWER_8",label:"VIN",role:"power_vin",row:"POWER.8",voltage:"7V-12V",aliases:["VIN"],note:"Recommended external VIN planning range 7–12V; pinout states 6–20V limits. Higher input increases regulator dissipation."},
];
const analog: H[] = Array.from({length:16},(_,i)=>({id:`A${i}`,label:`A${i}`,role:"analog",row:`${i<8?"ADCL":"ADCH"}.${i%8+1}`,voltage:"5V",aliases:[`A${i}`,`D${i+54}`,String(i+54),`${i<8?"PF":"PK"}${i%8}`],adc:true,note:i>=4&&i<=7?"PF4–PF7 also provide JTAG when enabled; ADC defaults use the selected voltage reference.":undefined}));
const odd: H[] = [{id:"XIO_1",label:"5V",role:"power_5v",row:"XIO.1",voltage:"5V"},...Array.from({length:16},(_,i)=>d(i*2+22,`XIO.${i*2+3}`)),{id:"XIO_35",label:"GND",role:"gnd",row:"XIO.35"}];
const even: H[] = [{id:"XIO_2",label:"5V",role:"power_5v",row:"XIO.2",voltage:"5V"},...Array.from({length:16},(_,i)=>d(i*2+23,`XIO.${i*2+4}`)),{id:"XIO_36",label:"GND",role:"gnd",row:"XIO.36"}];
const extras: H[] = [{id:"SCL_COPY",label:"SCL / D21",role:"i2c_scl",row:"JP6.10",voltage:"5V",aliases:["SCL_COPY"],gpioOutput:false,note:"Physical duplicate of D21/PD0; shares the same electrical net, not an independent GPIO."},{id:"SDA_COPY",label:"SDA / D20",role:"i2c_sda",row:"JP6.9",voltage:"5V",aliases:["SDA_COPY"],gpioOutput:false,note:"Physical duplicate of D20/PD1."},{id:"AREF",label:"AREF",role:"other",row:"JP6.8",voltage:"5V",aliases:["AREF"],note:"ADC reference input. Follow analogReference settings before applying an external reference; not an output/GPIO."},{id:"DIGITAL_GND",label:"GND",role:"gnd",row:"JP6.7"}];
const baseBoard = controllerCatalog({ color: "#008A8A",id:"arduino/mega-2560-rev3",manufacturer:"Arduino",model:"Mega 2560 Rev3",revision:"A000067 Rev3 · main headers",sku:"A000067",chip:"ATmega2560 · 8-bit AVR · 16MHz",memory:"256KB flash · 8KB SRAM · 4KB EEPROM",voltage:"5V",inputVoltage:"USB 5V or recommended 7–12V external VIN",usb:"USB Type-B via ATmega16U2 UART0 bridge",visual:"controller-usb-b",source:"https://docs.arduino.cc/resources/pinouts/A000067-full-pinout.pdf",
 inputPins:["POWER_5","XIO_1","XIO_2","POWER_8","USB"],bonds:[["D20","SDA_COPY"],["D21","SCL_COPY"],["POWER_2","POWER_5"]],
 notes:["Scope: main power, analog, digital/communication headers and all 36 XIO contacts, plus USB. ICSP headers, barrel connector and internal pads are documented but not represented as extra terminals.","XIO is shown as odd/even breakout columns after the side headers; its two 5V and two ground contacts remain distinct physical terminals.","Hardware SPI uses D50 MISO, D51 MOSI, D52 SCK and D53 SS; Uno D11/D12/D13 SPI assumptions do not apply.","SDA/SCL beside AREF are physical duplicates of D20/D21 and are bonded in the circuit graph. Analog A0–A15 are also digital D54–D69, not additional independent pads.","Arduino's published full pinout specifies 20mA maximum per I/O and 50mA on the 3.3V output. These limits do not assert measured consumption or a universal safe aggregate budget."],
 headers:{left:[...power,...analog,...odd],right:[...extras,...[13,12,11,10,9,8,7,6,5,4,3,2,1,0,14,15,16,17,18,19,20,21].map(n=>d(n,n<14?`DIGITAL.D${n}`:`COMMUNICATION.D${n}`)),...even],bottom:[{id:"USB",label:"USB",role:"usb_power",row:"USB",voltage:"5V",aliases:["USB"]}]}});

export const board = withControllerPowerModel(baseBoard, {
 source:"https://docs.arduino.cc/resources/schematics/A000067-schematics.pdf",
 detail:"Mega2560 Rev3 main-header scope: VIN→5V linear regulation, USB→5V auto-selection comparator/FET and5V→3V3 linear output.6.6V selector threshold is nominal and tolerances, barrel connector/internal nodes and current-limit dynamics are not modeled. Whole assembly own draw remains unknown.",
 loadPin:"POWER_5",ground:"POWER_6",nominalV:5,range:[4.5,5.5],logic:{pin:"POWER_5",voltageV:5},usbSource:usbScenario("USB","POWER_6"),
 converters:[{...linearRail("vin-5v-ldo","POWER_8","POWER_5","POWER_6",5,7,12,1.2),allowExternalSupply:true},linearRail("3v3-ldo","POWER_5","POWER_4","POWER_6",3.3,4.5,5.5,.3,50)],
 paths:[{...diodePath("usb-select","USB","POWER_5",0),enableBelow:{pinId:"POWER_8",returnPinId:"POWER_6",voltageV:6.6}}]
});
