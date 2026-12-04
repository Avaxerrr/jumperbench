/** Keep fractional steps and values while trimming binary floating-point noise. */
export function stepNumberValue(value: string, delta: number, min: number, max: number): string {
  const parsed = value.trim() === "" ? NaN : Number(value);
  const base = Number.isFinite(parsed) ? parsed : min;
  const next = Number((base + delta).toPrecision(15));
  return String(Math.max(min, Math.min(max, next)));
}
