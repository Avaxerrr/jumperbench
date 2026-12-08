declare const __JUMPERBENCH_VERSION__: string;
declare const __JUMPERBENCH_BUILD__: string;

/** Vite injects package metadata and the automatic viewer-input fingerprint. */
export const APP_VERSION = typeof __JUMPERBENCH_VERSION__ === "string" ? __JUMPERBENCH_VERSION__ : "dev";
export const UI_BUILD = typeof __JUMPERBENCH_BUILD__ === "string" ? __JUMPERBENCH_BUILD__ : "development";
