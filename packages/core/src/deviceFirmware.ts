export interface FirmwareDevice { chip: "esp32s3"; mac: string; flashBytes: number; description: string }
export interface FirmwareArtifact {
  name: string; version?: string; packagePath: string; fingerprint: string;
  segments: Array<{ path: string; offset: number; size: number; sha256: string }>;
}
export interface FirmwareJob {
  id: string; action: string; status: "running" | "succeeded" | "failed";
  phase: string; startedAt: string; finishedAt?: string; percent?: number;
  logs: string; error?: string; device?: FirmwareDevice;
  backup?: { path: string; sha256: string; size: number };
  firmware?: FirmwareArtifact; port?: string;
}
export interface FirmwareHistoryItem {
  id: string; action: string; status: FirmwareJob["status"] | "unknown"; phase: string;
  startedAt: string; finishedAt?: string; port?: string; device?: FirmwareDevice;
  error?: string; backup?: FirmwareJob["backup"];
  firmware?: Pick<FirmwareArtifact, "name" | "version" | "fingerprint">;
}
export interface FirmwareBackupInfo {
  id: string; path: string; bytes: number; createdAt?: string; board?: string; mac?: string;
  status: "ready" | "incomplete" | "invalid"; canDelete: boolean; problem?: string;
  sizeIncomplete?: boolean;
}
export interface FirmwareStorage {
  backups: FirmwareBackupInfo[]; totalBytes: number; totalCount: number; offset: number; nextOffset?: number;
  sizeIncomplete?: boolean;
}
export interface FirmwarePlan {
  token: string; action: "backup" | "flash"; port: string; device: FirmwareDevice;
  packageName?: string; board?: string; backupFirst: boolean; eraseAll: boolean;
  backupFolder: string; bytes?: number; sameBoardRestore: boolean;
  bootMode?: "auto" | "manual"; baud?: 115200 | 460800;
}
export interface FirmwareReply {
  workspace?: string; ready?: boolean; pythonAvailable?: boolean;
  ports?: Array<{ path: string; description: string; serial?: string }>;
  packages?: Array<{ path: string; name: string; board: string; backup: boolean }>;
  job?: FirmwareJob; plan?: FirmwarePlan;
  releases?: Array<{ id: string; name: string; board: string; version: string; minFlashBytes: number; eraseAll: boolean; source: string }>;
  stagedPath?: string;
  runtime?: Record<string, unknown>;
  history?: { items: FirmwareHistoryItem[]; totalCount: number; offset: number; nextOffset?: number; skipped: number };
  record?: FirmwareHistoryItem & { firmware?: FirmwareArtifact; logs?: string; logCharacters?: number; logsTruncated?: boolean };
  storage?: FirmwareStorage;
  deletePlan?: { token: string; backup: FirmwareBackupInfo; expiresAt: string };
  deletedBackupId?: string;
}
export interface FirmwareRequest {
  diagramId: string;
  action: "status" | "setup" | "ports" | "packages" | "probe" | "prepare" | "start" | "job" | "catalog" | "stage" | "import" | "runtime" | "history" | "backups" | "prepare-delete-backup" | "delete-backup";
  port?: string; operation?: "backup" | "flash"; packagePath?: string;
  backupFirst?: boolean; eraseAll?: boolean; token?: string; jobId?: string;
  releaseId?: string; filename?: string; fileBase64?: string;
  runtimeKind?: "auto" | "jb-stock" | "micropython" | "serial";
  command?: Record<string, unknown>;
  bootMode?: "auto" | "manual"; baud?: 115200 | 460800;
  historyAction?: "list" | "get"; limit?: number; offset?: number; includeLogs?: boolean; tailCharacters?: number; backupId?: string;
}
