import { registerArduinoAndPicoSilhouettes } from "./arduino.js";
import { registerEsp32Silhouettes } from "./esp32.js";
import { registerModuleSilhouettes } from "./modules.js";
import { registerPowerSupplySilhouette } from "./powerSupply.js";

// Auto-register all built-in silhouettes on module import
registerEsp32Silhouettes();
registerArduinoAndPicoSilhouettes();
registerModuleSilhouettes();
registerPowerSupplySilhouette();

export * from "./registry.js";
export * from "./helpers.js";
