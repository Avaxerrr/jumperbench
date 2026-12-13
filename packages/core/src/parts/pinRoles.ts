import type { PinRole } from "../schema.js";
export function uartRoleLabel(role: PinRole): string {
    return role === "uart_rx" ? "UART RX" : role === "uart_tx" ? "UART TX" : "";
}

export interface PinRoleOption {
    value: PinRole;
    label: string;
    group: "Power" | "Bus" | "Signal";
}
export const PIN_ROLE_OPTIONS: readonly PinRoleOption[] = [
    { value: "power_5v", label: "5V Power", group: "Power" },
    { value: "power_3v3", label: "3.3V Power", group: "Power" },
    { value: "power_vin", label: "VIN / Supply", group: "Power" },
    { value: "power_vcc", label: "VCC / Power", group: "Power" },
    { value: "gnd", label: "GND (Ground)", group: "Power" },
    { value: "i2c_sda", label: "I2C SDA", group: "Bus" },
    { value: "i2c_scl", label: "I2C SCL", group: "Bus" },
    { value: "spi_mosi", label: "SPI MOSI", group: "Bus" },
    { value: "spi_miso", label: "SPI MISO", group: "Bus" },
    { value: "spi_sck", label: "SPI SCK / CLK", group: "Bus" },
    { value: "spi_cs", label: "SPI CS / SS", group: "Bus" },
    { value: "uart_tx", label: "UART TX", group: "Bus" },
    { value: "uart_rx", label: "UART RX", group: "Bus" },
    { value: "gpio", label: "GPIO / Digital", group: "Signal" },
    { value: "pwm", label: "PWM", group: "Signal" },
    { value: "analog", label: "Analog / ADC", group: "Signal" },
    { value: "other", label: "Other / Passive", group: "Signal" },
] as const;
