/** Display precision only: calculation values remain unrounded in the model. */
export function powerWattsValue(milliwatts: number): string {
  return Number.isFinite(milliwatts) ? String(Number((milliwatts / 1000).toPrecision(3))) : "Unavailable";
}
export function formatPowerWatts(milliwatts: number): string {
  return Number.isFinite(milliwatts) ? `${powerWattsValue(milliwatts)} W` : "Unavailable";
}
export function formatPowerRange(typicalMw: number, peakMw: number): string {
  const typical = powerWattsValue(typicalMw), peak = powerWattsValue(peakMw);
  return `${typical}${typical === peak ? "" : `–${peak}`} W`;
}
export function displayRating(value: number): string { return String(Number(value.toPrecision(3))); }
