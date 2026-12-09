import { registerEsp32DevkitSilhouettes } from "./esp32Devkits.js";
import { registerArduinoAndPicoSilhouettes } from "./arduino.js";
import { registerEsp32Silhouettes } from "./esp32.js";
import { registerModuleSilhouettes } from "./modules.js";
import { registerPowerSupplySilhouette } from "./powerSupply.js";
import { registerPhysicalModuleSilhouettes } from "./physicalModules.js";

// Auto-register all built-in silhouettes on module import
registerEsp32Silhouettes();
registerEsp32DevkitSilhouettes();
registerArduinoAndPicoSilhouettes();
registerModuleSilhouettes();
registerPowerSupplySilhouette();
registerPhysicalModuleSilhouettes();

export * from "./registry.js";
export * from "./helpers.js";
