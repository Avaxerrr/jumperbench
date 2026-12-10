# MCU and SBC assembly power models

These catalog profiles describe the exact represented assembly and exposed
connectors. They support DC design checks and explicitly selected consumption
scenarios. They do not run firmware, boot Linux or reproduce physical power
management. A sourced schematic establishes topology, not a measured current,
regulator efficiency or safe available peripheral budget.

## Implemented scope

All 32 non-ESP controller/SBC catalog records below have an explicit power
profile. Canonical pin identities and documented passive signal bonds are
preserved. A profile can model a useful regulator/GPIO path while whole-board
consumption remains unknown. Unknown input current is never assigned zero in a
complete power budget.

| Assembly | Implemented power scope | Data still needed |
| --- | --- | --- |
| Arduino UNO R3 | Barrel rectifier to VIN; VIN-to-5V linear stage; nominal comparator-selected USB path; 5V-to-3V3 LDO; GPIO supplied by 5V | Assembly workload and regulator quiescent current; comparator/diode tolerances; thermal capacity. Default45/50mA is the previous editable estimate, not an Arduino rating. |
| Arduino Nano V3, original FT232RL | USB Schottky to 5V; VIN linear stage; FT232RL 3V3 output; 5V GPIO | USB bridge suspend state, regulator/bridge draw and exact assembly. Default25/40mA is a legacy estimate. CH340 clones need a separate profile. |
| Mega2560 Rev3 | VIN linear5V, nominal USB selector, 3V3 LDO, 5V GPIO and physical rail copies | Own consumption, limits and regulator conditions; barrel connector is outside the exposed terminal scope. |
| UNO R4 Minima ABX00080 V1.2 | VIN ISL854102 buck, USB D3 path, RA4M1 USB3V3 LDO, 5V GPIO | Own consumption, USB-LDO spare current, buck efficiency and input-protection losses. Internal VIN protection is aggregated into the configured stage. |
| Raspberry Pi Pico | USB/VBUS copper, D1 to VSYS, RT6150 buck-boost to3V3, supplied GPIO | Voltage/workload-specific assembly draw and efficiency. Previous25/90mA3V3 assumption remains an explicit legacy mode. |
| Pico W | Same documented power domains, with its own exact assembly source | Wireless and application-specific assembly consumption; no Pico/Pico2 current table is copied. |
| Pico2 SC1631 | Documented USB/VBUS/D1/VSYS/3V3 path and GPIO; three manufacturer-indicative USB5V examples | External-voltage/workload/temperature behavior, peripheral spare current and efficiency. |
| Pico2 W | Its own documented USB/VBUS/D1/VSYS/3V3 path and GPIO | Radio/application current and limits; non-wireless Pico2 figures are not transferred. |
| XIAO SAMD21 | USB diode to header5V, XC6206 linear3V3, supplied GPIO | Whole-board current; exact diode/regulator behavior. Standard board, not Plus. |
| XIAO RP2040 | USB and header5V are raw VBUS; D2 plus RS3236 LDO is an aggregate linear3V3 path | Whole-board current and aggregate headroom. No charger is inferred. |
| XIAO nRF52840 | USB/header VBUS to aggregate Schottky and SGM2040 linear3V3 path; supplied GPIO | Physical revision, bridge/LED/radio current and battery behavior. Current source schematic is V1.2; the non-Sense assembly is selected. |
| XIAO RP2350 | USB isolation and SGM6029 buck3V3; supplied GPIO | Own current and charger/battery state. Published BAT low-power measurements are not USB5V ratings. |
| XIAO RA4M1 | USB D1 to system5V; SGM6029 buck3V3; supplied GPIO | Own current and battery/charger behavior. Published3.7V low-power figures are not copied onto5V. |
| XIAO MG24 | USB D1 to header5V/VIN; TPS62843 buck3V3; supplied GPIO | Extra SAMD11 regulator/bridge and radio demand, battery state, conversion efficiency. Standard board, not Sense. |
| NUCLEO-F401RE MB1136 C04 | Stock JP5 U5V supplies5V, LD39050 target3V3 and GPIO; alternate VIN stage is disabled | Enumeration/current authorization, ST-LINK demand, regulator loss. Match physical JP5 E5V selection before enabling VIN and removing the USB path. |
| NUCLEO-G431KB MB1430 A02 | Stock supply path and target LD39050 rail, all fitted stock signal bonds, disabled alternate VIN path | ST-LINK/target demand, actual supply solder bridges and limits. The previous policy disabling synthetic USB/GPIO remains. |
| Teensy4.1 | Intact stock VIN/VUSB copper link and linear3V3 generation | Actual4.1 consumption; the product page's100mA statement names4.0 and is not transferred. GPIO execution/synthetic USB remain disabled. |
| Raspberry Pi3B+,4B,5,Zero W,Zero2 W | Typical bare-board active5V input scenarios and estimated incremental3V3 load conversion; no OS/GPIO execution | Actual workload and peripherals, output limits and PMIC efficiency. Typical currents are500,600,800,150,350mA respectively, not recommended PSU currents. |
| CM4+CM4IO and CM5+CM5IO, default3V3 header | Unknown own demand at the represented5V boundary and estimated incremental5V-to-3V3 aggregate conversion | Main carrier input loss, USB-PD, physical rework and source selection are outside the exposed header; the boundary source is not header back-power approval. |
| Luckfox Pico Plus and Pico Max | Separate VBUS-to-VSYS Schottky and regulated3V3 distribution; no GPIO/OS execution | SoC/storage/workload draw, efficiency and external rail capacity. Raspberry Pi Pico's1.8V input range is not borrowed. |
| Luckfox Pico Ultra W | Unknown5V assembly demand and estimated incremental5V-to-3V3 aggregate conversion | PMIC sequencing, omitted main connectors,1V8 rail and workload-specific draw; no Plus/Max topology is copied. |
| Orange Pi Zero3 and5Plus | Unknown5V assembly demand and estimated incremental5V-to-3V3 aggregate conversion | Actual PMIC efficiency, board/input revision,3V3 spare current and Linux workloads. PSU recommendation is not consumption. |
| Radxa ZERO3W V1.12 | Unknown5V assembly demand and estimated incremental5V-to-3V3 aggregate conversion | Actual RK817 behavior,3V3 capacity, revision-specific input protection and workloads; use documented USB-C1 main input. |
| NanoPi NEO V1.4 | Documented4.7–5.5V header input domain and estimated incremental SYS3V3 conversion | Assembly draw, efficiency and rail allowance.5V/2A is a PSU recommendation. |
| BeagleBone Black RevC | Selected DC path VDD5V→SYS5V and TL5209 linear3V3B conversion, unknown own SYS5V demand, distinct copper domains | Full TPS65217 USB/DC source priority, PMIC enable/sequencing, VDDADC1V8 and current/thermal limits. Energized SYS5V can represent the omitted USB boundary without back-feeding VDD5V. |

## Exact conditions and approximations

Power-profile evidence contains the assembly source and assumptions. Fixed copper
and path resistances, nominal diode drops, GPIO drive resistance and90% switching
efficiency are editable engineering assumptions. They are not manufacturer
tolerance curves. A zero *additional* converter quiescent term is an incremental
load approximation; it does not establish zero assembly quiescent consumption.
An unknown own load keeps that total incomplete.

When own consumption is assigned on a logic/output rail, a separate unknown
input-side auxiliary port retains regulator quiescent and USB bridge/debugger
scope. Filling only the logic current cannot silently make the whole board
complete. A whole-assembly input-side baseline, such as the Pico2 VSYS or Pi5
5V examples, already includes that draw and receives no duplicate auxiliary load.

Regulator IC capability and recommended external spare current are different.
Pico's recommendation to keep external3V3 loads below300mA depends on VSYS and MCU
draw. Teensy4.1's250mA external recommendation similarly is not a total current
limit including unknown processor demand. Such recommendations are retained in
evidence; a guaranteed total converter limit is not invented.

The Pico2 selected examples use manufacturer table2 VBUS5V currents12.427mA
(Hello_serial),5.470mA (USB boot idle), and14.260mA (observed boot peak). They are
scenarios, not worst-case ratings. The USB-host/debug-probe conditions belong to
those examples. D1 carries the same current into VSYS, so own consumption is
represented there once; the3V3 stage adds only incremental external/GPIO demand.
The configured diode operating point restricts those examples to VSYS4.65–4.75V.
Select **Uncharacterized workload** for other VSYS conditions and enter matched
measurements. The software does not select these examples by observing firmware.

## Software scope versus hardware characterization

Every exposed3V3 controller/SBC distribution path now has an implemented DC model.
Complex SBCs use explicit aggregate incremental-load conversion, so external
header loads contribute upstream watts even while own workload remains unknown.
An energized header5V boundary stands for an upstream supply domain; it does not
assert that connecting a source to that physical header bypasses protection safely.

The remaining **software scope** is exact internal PMIC control, source priority,
USB-PD/PoE negotiation, register-controlled power-down, clock/radio/OS-driven mode
changes, detailed boot sequencing, omitted1V8/reference domains, charging and
switching transients. These require additional behavioral models or exposed
canonical connector/internal-node definitions; hardware measurements alone do not
implement them. The selected CMIO3V3 configuration remains fixed unless the
profile is edited to match a physical modification.

The remaining **hardware evidence** is measured assembly draw, efficiency across
voltage/load/temperature, diode/selector tolerances, startup waveforms, protection
response, thermal behavior and genuinely available peripheral current. Existing
software fields and measurement import can accept characterized data. The default
numeric assumptions must not be relabeled measured merely because tests pass.

## What requires real hardware

For each exact PCB/revision and firmware image, measure the following before
claiming accuracy beyond a configured estimate:

1. Own input draw with external loads removed, including bridge/debugger, LEDs,
   radios and storage. Record clock, workload, radio mode, supply and ambient.
2. Simultaneous input/output voltage and current at multiple external rail loads.
   Separate own consumption from incremental conversion loss and avoid counting
   it twice. Characterize efficiency against input voltage, current and temperature.
3. USB/VIN/battery source switching, jumper configuration, diode drop and reverse
   current. Disconnect sources using the board maker's procedure; the software
   selector threshold is not proof of backfeed safety.
4. Startup peaks, brownout, current-limit response, thermal behavior and voltage
   ripple with appropriate instruments. DC scenario or first-order estimates do
   not replace waveform/temperature measurements.
5. Available external rail current under the intended input, cooling and workload.
   A regulator's headline rating is insufficient evidence for board-level capacity.

Record instrument identification/accuracy, assembly revision, firmware, conditions
and terminal test points. Import genuine recordings through the
[measurement-comparison workflow](power-scenarios-and-validation.md). Synthetic
data exercises that workflow and must retain its synthetic label.

## Primary references

- Arduino assembly schematics: [UNO R3](https://docs.arduino.cc/resources/schematics/A000066-schematics.pdf), [Nano](https://docs.arduino.cc/resources/schematics/A000005-schematics.pdf), [Mega2560](https://docs.arduino.cc/resources/schematics/A000067-schematics.pdf), [UNO R4 Minima V1.2](https://docs.arduino.cc/resources/schematics/ABX00080-schematics.pdf).
- Raspberry Pi: [Pico](https://datasheets.raspberrypi.com/pico/pico-datasheet.pdf), [Pico W](https://datasheets.raspberrypi.com/picow/pico-w-datasheet.pdf), [Pico2](https://datasheets.raspberrypi.com/pico/pico-2-datasheet.pdf), [Pico2 W](https://datasheets.raspberrypi.com/picow/pico-2-w-datasheet.pdf), [computer power requirements](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#typical-power-requirements), [Compute Module documentation](https://www.raspberrypi.com/documentation/computers/compute-module.html).
- Seeed assembly schematics: [SAMD21](https://files.seeedstudio.com/wiki/Seeeduino-XIAO/res/Seeeduino-XIAO-v1.0-SCH-191112.pdf), [RP2040 V1.3](https://files.seeedstudio.com/wiki/XIAO-RP2040/res/Seeed-Studio-XIAO-RP2040-v1.3.pdf), [nRF52840 V1.2](https://files.seeedstudio.com/wiki/XIAO-BLE/Res/260828_XIAO_nRF52840.pdf), [RP2350](https://files.seeedstudio.com/wiki/XIAO-RP2350/res/Seeed-Studio-XIAO-RP2350-v1.0.pdf), [RA4M1 V1.01](https://files.seeedstudio.com/wiki/XIAO-R4AM1/res/XIAO%20RA4M1%20V1.01_SCH_PDF_260114%20.pdf.pdf), [MG24 power and header sheets](https://files.seeedstudio.com/wiki/XIAO_MG24/Getting_Start/XIAO_MGM240S_KICAD_Prj.pdf).
- ST: [UM1724 MB1136](https://www.st.com/resource/en/user_manual/um1724-stm32-nucleo64-boards-mb1136-stmicroelectronics.pdf), [UM2397 MB1430](https://www.st.com/resource/en/user_manual/um2397-stm32g4-nucleo32-board-mb1430-stmicroelectronics.pdf). PJRC: [Teensy4.1 power section](https://www.pjrc.com/store/teensy41.html).
- SBC assembly sources: [Luckfox schematic repository](https://github.com/LuckfoxTECH/Luckfox-Pico-docs/tree/main/Hardware/Schematic), [Orange Pi Zero3](https://www.orangepi.org/orangepiwiki/index.php/Orange_Pi_Zero_3), [Orange Pi5Plus](https://www.orangepi.org/orangepiwiki/index.php/Orange_Pi_5_Plus), [Radxa ZERO3](https://docs.radxa.com/en/zero/zero3/hardware-design/hardware-interface), [NanoPi NEO](https://wiki.friendlyelec.com/wiki/index.php/NanoPi_NEO), [BeagleBone Black reference](https://docs.beagleboard.org/boards/beaglebone/black/ch07.html).
