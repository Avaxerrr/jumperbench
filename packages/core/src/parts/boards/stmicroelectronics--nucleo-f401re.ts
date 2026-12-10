import { withControllerPowerModel, linearRail, usbScenario } from "./controllerPowerModels.js";
// PCB appearance (coarse reference color, not a footprint): https://www.st.com/resource/en/user_manual/um1724-stm32-nucleo64-boards-mb1136-stmicroelectronics.pdf
import { controllerCatalog, type ControllerHeaderPin as H } from "./controllerCatalogProfile.js";
// UM1724 Rev17 Table16, factory MB1136-F401RE-C04 solder-bridge configuration.
// https://www.st.com/resource/en/user_manual/um1724-stm32-nucleo64-boards-mb1136-stmicroelectronics.pdf
const signal = (connector: string, n: number, label: string, pad: string, role: H["role"] = "gpio", note?: string): H => ({ id: `${connector}_${n}`, label, role, row: `${connector}.${n}`, voltage: "3.3V", aliases: [label, pad], note });
const power: H[] = [
 { id:"CN6_1", label:"NC", role:"other", row:"CN6.1", unused:true, note:"Unconnected reserved Arduino power-header position." },
 { id:"CN6_2", label:"IOREF", role:"other", row:"CN6.2", voltage:"3.3V", aliases:["IOREF"], note:"3.3V logic reference; not a GPIO." },
 { id:"CN6_3", label:"RESET", role:"other", row:"CN6.3", voltage:"3.3V", aliases:["NRST","RESET"], note:"Active-low target reset; not a GPIO." },
 { id:"CN6_4", label:"3V3", role:"power_3v3", row:"CN6.4", voltage:"3.3V", aliases:["3V3"] },
 { id:"CN6_5", label:"5V", role:"power_5v", row:"CN6.5", voltage:"5V", aliases:["5V"] },
 { id:"CN6_6", label:"GND", role:"gnd", row:"CN6.6", aliases:["GND"] },
 { id:"CN6_7", label:"GND", role:"gnd", row:"CN6.7" },
 { id:"CN6_8", label:"VIN", role:"power_vin", row:"CN6.8", voltage:"7V-12V", aliases:["VIN"], note:"External supply input; set JP5 and follow the board power-source procedure." },
];
const analog = ["PA0","PA1","PA4","PB0","PC1","PC0"].map((pad,i): H => ({...signal("CN8",i+1,`A${i}`,pad,"analog",i>=4 ? "Factory ADC route: PC1/PC0. I2C PB9/PB8 requires changing SB56/SB51 and SB46/SB52; those alternate pads are not stock aliases." : undefined), adc:true}));
const digital5: H[] = [
 signal("CN5",1,"D8","PA9"), signal("CN5",2,"D9","PC7","pwm"), signal("CN5",3,"D10","PB6","spi_cs"),
 signal("CN5",4,"D11","PA7","spi_mosi"), signal("CN5",5,"D12","PA6","spi_miso"), signal("CN5",6,"D13","PA5","spi_sck","Also connected to user LED LD2 through fitted SB21."),
 {id:"CN5_7",label:"GND",role:"gnd",row:"CN5.7"},
 {id:"CN5_8",label:"AREF",role:"other",row:"CN5.8",voltage:"3.3V",aliases:["AREF","AVDD"],note:"AVDD reference linked by stock SB57; remove the link before applying an external reference."},
 signal("CN5",9,"D14 / SDA","PB9","i2c_sda"), signal("CN5",10,"D15 / SCL","PB8","i2c_scl"),
];
digital5[8]!.aliases!.push("D14","SDA"); digital5[9]!.aliases!.push("D15","SCL");
digital5[2]!.aliases!.push("CS","SPI1_CS"); digital5[3]!.aliases!.push("MOSI","SPI1_MOSI"); digital5[4]!.aliases!.push("MISO","SPI1_MISO"); digital5[5]!.aliases!.push("SCK","SPI1_SCK");
const digital9: H[] = [signal("CN9",1,"D0 / RX","PA3","uart_rx","Shared with ST-LINK virtual COM port USART2; avoid simultaneous external transmitters."),signal("CN9",2,"D1 / TX","PA2","uart_tx","Shared with ST-LINK virtual COM port USART2."),signal("CN9",3,"D2","PA10"),signal("CN9",4,"D3","PB3","pwm","PB3 also carries debug SWO through SB15."),signal("CN9",5,"D4","PB5"),signal("CN9",6,"D5","PB4","pwm"),signal("CN9",7,"D6","PB10","pwm"),signal("CN9",8,"D7","PA8")];
digital9[0]!.aliases!.push("D0","RX"); digital9[1]!.aliases!.push("D1","TX");
const baseBoard = controllerCatalog({ color: "#F2F1E9",
 id:"stmicroelectronics/nucleo-f401re-mb1136-c04",manufacturer:"STMicroelectronics",model:"STM32 NUCLEO-F401RE",revision:"MB1136-F401RE-C04 · factory Arduino headers",sku:"NUCLEO-F401RE",
 chip:"STM32F401RET6 · Arm Cortex-M4F · 84MHz",memory:"512KB flash · 96KB SRAM",voltage:"3.3V",inputVoltage:"USB 5V or documented external supply; VIN planning range 7–12V",usb:"ST-LINK/V2-1 Mini-B bridge; not target native USB",visual:"controller-mini-usb",
 source:"https://www.st.com/resource/en/user_manual/um1724-stm32-nucleo64-boards-mb1136-stmicroelectronics.pdf",
 notes:["Scope: CN5/CN6/CN8/CN9 Arduino headers and the ST-LINK USB power connector only; ST Morpho CN7/CN10, jumpers and debug connectors are not represented.","Pin routes describe factory solder bridges. A4/A5 are PC1/PC0 ADC signals; dedicated D14/D15 are PB9/PB8 I2C signals, not bonded duplicates in this stock assembly.","IOREF/AREF are fixed reference signals, not controllable GPIO. Nominal 3.3V pin ceiling is conservative; do not infer universal 5V tolerance from the STM32 family name."],
 inputPins:["CN6_4","CN6_8","USB"],
 bonds:[["CN6_2","CN6_4"],["CN5_8","CN6_4"]],
 headers:{left:[...power,...analog],right:[...digital5,...digital9],bottom:[{id:"USB",label:"USB",role:"usb_power",row:"CN1",voltage:"5V",aliases:["USB"]}]},
});

export const board = withControllerPowerModel(baseBoard, {
 source:"https://www.st.com/resource/en/user_manual/um1724-stm32-nucleo64-boards-mb1136-stmicroelectronics.pdf",
 detail:"NUCLEO-F401RE MB1136 stock JP5 U5V setting: USB supplies5V and U4 LD39050 supplies3V3. USB enumeration/current authorization and JP1 are not emulated. VIN→5V stage is disabled until JP5 is physically moved to E5V; enable that stage and remove USB path when matching that hardware configuration.500mA is regulator capability, not an external spare-current guarantee; own/debugger demand remains unknown.",
 loadPin:"CN6_4",ground:"CN6_6",nominalV:3.3,range:[3,3.6],logic:{pin:"CN6_4",voltageV:3.3},usbSource:usbScenario("USB","CN6_6"),
 converters:[{...linearRail("vin-5v-jp5-e5v","CN6_8","CN6_5","CN6_6",5,7,12,1.2),enabled:false,allowExternalSupply:true},linearRail("u4-ld39050","CN6_5","CN6_4","CN6_6",3.3,4.75,5.25,.3)],connections:[["USB","CN6_5"]]
});
