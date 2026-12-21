/** User-facing software distribution. Independent of the circuit and firmware versions. */
export type SoftwareRequest =
  | { action: "status" | "check" }
  | { action: "automatic"; enabled: boolean }
  | { action: "skip" | "later" | "rollback"; version: string }
  | { action: "install"; version: string; digest: string };

export interface SoftwareStatus {
  running: string;
  next: string;
  previous?: string;
  managed: boolean;
  automatic: boolean;
  checkedAt?: number;
  release?: { version: string; notes: string; digest?: string };
  notify: boolean;
  available: boolean;
  warning?: string;
}
