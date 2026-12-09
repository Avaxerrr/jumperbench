import type { PinProfileEntry } from "../boardProfiles.js";
import type { NormalizedPin } from "../schema.js";

function normalizePinToken(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s_()-]+/g, "").replace(/^GPIO(\d+)$/, "IO$1");
}

/** Pure matching shared by profile display, GPIO controls and exports. */
export function matchPinProfile(
  entries: readonly PinProfileEntry[] | undefined,
  pin: Partial<Pick<NormalizedPin, "id" | "label" | "aliases">>,
): PinProfileEntry | null {
  if (!entries) return null;
  const candidates = new Set<string>();
  for (const raw of [pin.id, pin.label, ...(pin.aliases ?? [])]) {
    if (!raw) continue;
    candidates.add(normalizePinToken(raw));
    for (const token of raw.toUpperCase().match(/\b(?:GPIO\d+|IO\d+|GP\d+|D\d+|A\d+|3V3|3\.3V|5V|VIN|VBUS|VSYS|GND|RST|RESET|EN|BOOT|SDA|SCL|TX|RX|MOSI|MISO|SCK|SS|CS)\b/g) ?? []) {
      candidates.add(normalizePinToken(token));
    }
  }
  // Exact canonical IDs take precedence over ambiguous compound labels/aliases.
  const canonical = pin.id && normalizePinToken(pin.id);
  return (canonical && entries.find(entry => entry.keys.some(key => normalizePinToken(key) === canonical))) ||
    entries.find(entry => entry.keys.some(key => candidates.has(normalizePinToken(key)))) || null;
}
