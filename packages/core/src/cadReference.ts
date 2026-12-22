import { z } from "zod";

/** User-supplied evidence labels. A successful geometry build never upgrades accuracy. */
export const cadAccuracySchema = z.enum(["estimated", "reconstructed", "measured", "manufacturer", "verified"]);
export const cadSourceSchema = z.string().trim().min(1).max(1024);
export const cadCoordinate = z.number().min(-5000).max(5000);
export const cadAngle = z.number().min(-360).max(360);
export const cadPoseShape = { x: cadCoordinate, y: cadCoordinate, z: cadCoordinate, angle: cadAngle };

export type CadAccuracy = z.infer<typeof cadAccuracySchema>;
export function hasCadEvidence(info: { accuracy?: CadAccuracy; source?: string }) {
  return !info.accuracy || info.accuracy === "estimated" || !!info.source?.trim();
}
export const evidenceMessage = "An accuracy other than estimated needs a source.";
export const cadAnchorId = z.string().trim().min(1).max(100);
export const cadAnchorSchema = z.strictObject({
  id: cadAnchorId, ...cadPoseShape,
  accuracy: cadAccuracySchema.optional(), source: cadSourceSchema.optional(),
}).refine(hasCadEvidence, evidenceMessage);
export type CadAnchor = z.infer<typeof cadAnchorSchema>;

const anchors = z.array(cadAnchorSchema).max(256)
  .refine(items => new Set(items.map(p => p.id)).size === items.length, "Anchor IDs must be unique on a body.");
export const cadReferenceShape = {
  accuracy: cadAccuracySchema.optional(), source: cadSourceSchema.optional(), anchors: anchors.optional(),
};
export const cadReferenceSchema = z.object(cadReferenceShape).refine(hasCadEvidence, evidenceMessage);
export type CadReference = z.infer<typeof cadReferenceSchema>;
