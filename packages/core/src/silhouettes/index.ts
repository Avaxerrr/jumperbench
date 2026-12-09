import { registerEsp32P4Silhouette } from "./esp32P4.js";
import { registerEsp32DevkitSilhouettes } from "./esp32Devkits.js";
import { registerArduinoAndPicoSilhouettes } from "./arduino.js";
import { registerEsp32Silhouettes } from "./esp32.js";
import { registerModuleSilhouettes } from "./modules.js";
import { registerPowerSupplySilhouette } from "./powerSupply.js";
import { registerPhysicalModuleSilhouettes } from "./physicalModules.js";
import { registerIcPackageSilhouette } from "./icPackage.js";
import { registerModuleOverviewSilhouette } from "./moduleOverview.js";

// Auto-register all built-in silhouettes on module import
registerEsp32Silhouettes();
registerEsp32DevkitSilhouettes();
registerEsp32P4Silhouette();
registerArduinoAndPicoSilhouettes();
registerModuleSilhouettes();
registerPowerSupplySilhouette();
registerPhysicalModuleSilhouettes();
registerIcPackageSilhouette();
registerModuleOverviewSilhouette();
registerCatalogControllerSilhouettes();

export * from "./registry.js";
export * from "./helpers.js";
import { registerCatalogControllerSilhouettes } from "./catalogControllers.js";
