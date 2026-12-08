import logoSvg from "../../../assets/logo.svg?raw";

/** Use the repository's brand asset in both browser and embedded viewers. */
export const JUMPERBENCH_LOGO_URL = `data:image/svg+xml,${encodeURIComponent(logoSvg.trim())}`;
