import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    mechanical: { model: "display", width: 26, depth: 27, height: 4, lift: 5,
        anchors: [{ id: "screen", x: 0, y: 1.35, z: 4, angle: 0, accuracy: "estimated" }] },
    icon: PART_ICONS.display,
    kind: "display", label: "Display / Screen", category: "display",
    frameless: false,
    templates: [{
            templateId: "display-ssd1306",
            category: "display",
            label: '0.96" OLED (SSD1306)',
            shortDesc: "Solomon · 128×64 I2C OLED display",
            spec: {
                template: "solomon/ssd1306-oled-096",
                kind: "display",
            },
        },
        {
            templateId: "display-st7789",
            category: "display",
            label: '1.3" IPS TFT (ST7789)',
            shortDesc: "Sitronix · 240×240 SPI TFT (3.3V only)",
            spec: {
                template: "sitronix/st7789-tft-13",
                kind: "display",
            },
        }],
};
