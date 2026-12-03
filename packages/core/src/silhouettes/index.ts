import { registerArduinoAndPicoSilhouettes } from "./arduino.js";
import { registerEsp32Silhouettes } from "./esp32.js";
import { registerModuleSilhouettes } from "./modules.js";

// Auto-register all built-in silhouettes on module import
registerEsp32Silhouettes();
registerArduinoAndPicoSilhouettes();
registerModuleSilhouettes();

export * from "./registry.js";
export * from "./helpers.js";
