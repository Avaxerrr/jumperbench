# Flight controllers and brushless ESCs

Search **Add Part** for `drone` or `FPV`. Flight controllers (FCs) are under
MCU and electronic speed controllers (ESCs) are under Modules. Choose a
manufacturer profile when you know the board revision. **Board info** includes
contact notes, source and model limits.

## Generic references

| Catalog ID | Interfaces |
| --- | --- |
| `fc-quad` | VIN, ground, M1–M4, current sense, two UARTs and I²C |
| `esc-single` | One signal, signal return, battery pads and three phase pads |
| `esc-4in1` | Four signals, shared return, current sense, battery pads and four phase groups |

The inspector accepts supply, protocol and processor or current-rating notes.
These settings describe hardware and leave power consumption unknown. The generic
ESCs assume a non-isolated signal return and have no regulator output. Confirm
the actual input voltage, regulator requirements and signal levels separately.

## Read the wiring overview

The FC sends commands to an ESC. For a quad, `M1` on the FC corresponds to
`S1` on the ESC. Use `U1`, `V1`, `W1` to identify that ESC channel's three
motor pads. The single ESC uses `SIG` and `U`, `V`, `W`. These phase letters
identify distinct wires. They imply no universal color or rotation direction.
Connector views can be mirrored. Always check the drawing for your revision.

The left bank of each manufacturer entry follows the drawing order specified
below. Repeated stack battery and return contacts have individual IDs and
shared electrical paths. Accessory contacts with the same function are grouped.
USB, repeated peripheral pads and accessory sockets are outside this overview.

### SpeedyBee

The [SpeedyBee F405 V4 stack manual](https://store-fhxxhuiq8q.mybigcommerce.com/product_images/img_SpeedyBee_F405_V4_Stack/SpeedyBee_F405_V4_Stack_Manual_EN.pdf)
shows both solder-pad banks on printed page 5. Read each from top to bottom.

| Catalog ID | Stack contacts in drawing order | Body bounds in mm |
| --- | --- | --- |
| `speedybee/f405-v4` | GND, BAT, M1–M4, CUR, TEL | 39.4 × 41.6 × 7.8 |
| `speedybee/bls-55a` | N/A, CURRENT, S4–S1, VBAT, GND | 44 × 45.6 × 8 |

The ESC has no telemetry. Its N/A position is marked unused. The FC's TEL pad
is UART5 receive. The manual gives outer bounds on page 2. Check additional
space for cable bends, grommets and the external capacitor.

### iFlight

| Catalog ID | Source orientation and contacts |
| --- | --- |
| `iflight/blitz-f7-v1-2` | [F7 V1.2 rear socket](https://iflight-public.oss-cn-hongkong.aliyuncs.com/Support/lnstructions/BLITZ-FC/BLITZ-F7-V1.2-FC-Wiring-Diagram-EN-20251010.pdf) left to right — R6, CUR, M4–M1, two BAT and two GND |
| `iflight/blitz-e55s` | [Full-size E55S socket](https://iflight-public.oss-cn-hongkong.aliyuncs.com/Support/lnstructions/BLITZ-ESC/BLITZ-E55S-4IN1-Wiring-diagram.pdf) top to bottom — two GND, two VBAT, M1–M4, CUR and LED |

The E55S drawing labels its end signal LED while the F7 diagram shows TX
on an example ESC. JumperBench flags this position as unused until you verify
the exact hardware. The ESC uses stable `S1`–`S4` IDs with the M1–M4 labels
from the iFlight diagram.

The [standalone E55S listing](https://iflight-rc.eu/en/products/blitz-e55s-4in1-esc)
gives 55 A continuous. The [F7 stack packing list](https://shop.iflight.com/BLITZ-F7-Stack-E55S-4-IN-1-ESC-Pro2148)
says 45 A. Verify the installed part before choosing a current rating. The
[F7 product page](https://shop.iflight.com/BLITZ-F7-Flight-Controller-Pro1692)
gives two board dimensions. Its height and the ESC envelope remain estimates.

## Scope

The diagrams support wiring, continuity through documented supply contacts,
and 3D body placement. The published current and BEC ratings give limits.
Operating current depends on the build. The references provide no implicit
regulated outputs, motor drive, firmware execution, protocol simulation or
thrust model. Verify mounting holes, connector clearances and the complete
assembled stack against real hardware before manufacturing.
