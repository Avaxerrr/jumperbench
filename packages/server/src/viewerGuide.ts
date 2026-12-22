import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { APP_VERSION } from "./version.js";

export const guideRequest = z.object({ acknowledge: z.boolean().optional() }).strict();

// Each feature release can offer new highlights. A rollback must not
// erase acknowledgement of a newer release. Never touch circuit history.
export async function viewerGuide(directory: string, request: z.infer<typeof guideRequest>) {
  const folder = path.join(directory, "viewer-guides");
  const edition = APP_VERSION.split(".").slice(0, 2).join(".");
  if (request.acknowledge) {
    await fs.mkdir(path.join(folder, edition), { recursive: true });
    return { offer: "none" };
  }
  const seen: string[] = await fs.readdir(folder).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  return { offer: seen.includes(edition) ? "none" : seen.length ? "news" : "welcome" };
}
